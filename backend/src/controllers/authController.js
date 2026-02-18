import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { sendPasswordResetEmail } from '../utils/emailService.js';
import { getAuthUrl, verifyState, getUserInfoFromCode } from '../utils/googleAuthService.js';
import { getAuthUrl as getMicrosoftAuthUrl, verifyState as verifyMicrosoftState, getUserInfoFromCode as getMicrosoftUserInfoFromCode } from '../utils/microsoftAuthService.js';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

function generateToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function createResetToken() {
  const token = crypto.randomBytes(32).toString('hex');
  const hashed = crypto.createHash('sha256').update(token).digest('hex');
  const expires = new Date(Date.now() + 1000 * 60 * 60); // 1 hour
  return { token, hashed, expires };
}

export async function signup(req, res, next) {
  try {
    const { email, password, ...profileData } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User with this email already exists' });
    }

    // Create user with profile data
    const user = await User.create({
      email,
      password,
      ...profileData,
    });

    const token = generateToken(user._id);

    res.status(201).json({
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    // Find user and include password for comparison
    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = generateToken(user._id);

    res.json({
      token,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const { email } = req.body || {};
    if (!email) {
      return res.status(400).json({ message: 'Email is required' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
      return res.json({ message: 'If an account exists, password reset instructions have been sent' });
    }

    const { token, hashed, expires } = createResetToken();
    user.resetPasswordToken = hashed;
    user.resetPasswordExpires = expires;
    await user.save({ validateBeforeSave: false });

    // Send password reset email
    const emailResult = await sendPasswordResetEmail(email, token);
    
    // In development, include token in response if email wasn't sent
    const response = {
      message: 'If an account exists, password reset instructions have been sent',
    };
    
    if (!emailResult.sent && process.env.NODE_ENV !== 'production') {
      response.resetToken = token;
      response.emailNote = emailResult.message;
    }

    return res.json(response);
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { token, password } = req.body || {};
    if (!token || !password) {
      return res.status(400).json({ message: 'Token and new password are required' });
    }

    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      resetPasswordToken: hashed,
      resetPasswordExpires: { $gt: new Date() },
    }).select('+password');

    if (!user) {
      return res.status(400).json({ message: 'Reset link is invalid or has expired' });
    }

    user.password = password;
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;

    await user.save();

    const newToken = generateToken(user._id);
    res.json({
      message: 'Password updated',
      token: newToken,
      user: user.toJSON(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get Google Sign-In OAuth URL
 */
export async function getGoogleSignInUrl(req, res, next) {
  try {
    const { url, state } = getAuthUrl();
    res.json({ authUrl: url, state });
  } catch (error) {
    console.error('Failed to generate Google Sign-In URL:', error);
    // Return a proper error response instead of passing to error handler
    res.status(500).json({ 
      message: error.message || 'Failed to generate Google Sign-In URL',
      error: 'Google OAuth credentials not configured. Please check your .env file.'
    });
  }
}

/**
 * Handle Google Sign-In OAuth callback
 */
export async function handleGoogleSignInCallback(req, res, next) {
  try {
    const { code, state } = req.query;
    
    if (!code) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/login?error=no_code`);
    }

    // Verify state
    const stateData = verifyState(state);
    if (!stateData) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/login?error=invalid_state`);
    }

    // Get user info from Google (includes tokens for Gmail)
    const googleUser = await getUserInfoFromCode(code);
    
    // Find or create user
    let user = await User.findOne({ 
      $or: [
        { googleId: googleUser.googleId },
        { email: googleUser.email }
      ]
    });

    if (user) {
      // User exists - update Google ID and Gmail tokens if not set
      if (!user.googleId) {
        user.googleId = googleUser.googleId;
      }
      // Update Gmail tokens if we got them from sign-in
      if (googleUser.accessToken && googleUser.refreshToken) {
        user.gmailAccessToken = googleUser.accessToken;
        user.gmailRefreshToken = googleUser.refreshToken;
        user.gmailTokenExpiresAt = googleUser.expiresAt;
        user.gmailEmail = googleUser.email;
      }
      await user.save();
    } else {
      // Create new user with Google account and Gmail tokens
      user = await User.create({
        email: googleUser.email,
        googleId: googleUser.googleId,
        companyName: googleUser.name || '',
        // Store Gmail tokens if we got them
        gmailAccessToken: googleUser.accessToken || null,
        gmailRefreshToken: googleUser.refreshToken || null,
        gmailTokenExpiresAt: googleUser.expiresAt || null,
        gmailEmail: googleUser.email || null,
        // Password not required for Google-authenticated users
      });
    }

    // Generate JWT token
    const token = generateToken(user._id);
    
    // Redirect to frontend with token
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, ''); // Remove trailing slash
    console.log(`[Google OAuth] Redirecting to: ${frontendUrl}/auth/callback`);
    res.redirect(`${frontendUrl}/auth/callback?token=${token}&user=${encodeURIComponent(JSON.stringify(user.toJSON()))}`);
  } catch (error) {
    console.error('Google Sign-In callback failed:', error);
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/login?error=signin_failed`);
  }
}

/**
 * Get Microsoft Sign-In OAuth URL
 */
export async function getMicrosoftSignInUrl(req, res, next) {
  try {
    const { url, state } = getMicrosoftAuthUrl();
    res.json({ authUrl: url, state });
  } catch (error) {
    console.error('Failed to generate Microsoft Sign-In URL:', error);
    res.status(500).json({ 
      message: error.message || 'Failed to generate Microsoft Sign-In URL',
      error: 'Microsoft OAuth credentials not configured. Please check your .env file.'
    });
  }
}

/**
 * Handle Microsoft Sign-In OAuth callback
 */
export async function handleMicrosoftSignInCallback(req, res, next) {
  try {
    const { code, state } = req.query;
    
    if (!code) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/login?error=no_code`);
    }

    // Verify state
    const stateData = verifyMicrosoftState(state);
    if (!stateData) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/login?error=invalid_state`);
    }

    // Get user info from Microsoft (includes tokens for Outlook)
    const microsoftUser = await getMicrosoftUserInfoFromCode(code);
    
    // Find or create user
    let user = await User.findOne({ 
      $or: [
        { microsoftId: microsoftUser.microsoftId },
        { email: microsoftUser.email }
      ]
    });

    if (user) {
      // User exists - update Microsoft ID and Outlook tokens if not set
      if (!user.microsoftId) {
        user.microsoftId = microsoftUser.microsoftId;
      }
      // Update Outlook tokens if we got them from sign-in
      if (microsoftUser.accessToken && microsoftUser.refreshToken) {
        user.outlookAccessToken = microsoftUser.accessToken;
        user.outlookRefreshToken = microsoftUser.refreshToken;
        user.outlookTokenExpiresAt = microsoftUser.expiresAt;
        user.outlookEmail = microsoftUser.email;
      }
      await user.save();
    } else {
      // Create new user with Microsoft account and Outlook tokens
      user = await User.create({
        email: microsoftUser.email,
        microsoftId: microsoftUser.microsoftId,
        companyName: microsoftUser.name || '',
        // Store Outlook tokens if we got them
        outlookAccessToken: microsoftUser.accessToken || null,
        outlookRefreshToken: microsoftUser.refreshToken || null,
        outlookTokenExpiresAt: microsoftUser.expiresAt || null,
        outlookEmail: microsoftUser.email || null,
        // Password not required for Microsoft-authenticated users
      });
    }

    // Generate JWT token
    const token = generateToken(user._id);
    
    // Redirect to frontend with token
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, ''); // Remove trailing slash
    console.log(`[Microsoft OAuth] Redirecting to: ${frontendUrl}/auth/callback`);
    res.redirect(`${frontendUrl}/auth/callback?token=${token}&user=${encodeURIComponent(JSON.stringify(user.toJSON()))}`);
  } catch (error) {
    console.error('Microsoft Sign-In callback failed:', error);
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/login?error=signin_failed`);
  }
}
