import User from '../models/User.js';
import { getAuthUrl, verifyState, getTokensFromCode, refreshAccessToken } from '../utils/gmailService.js';

/**
 * Get Gmail OAuth authorization URL
 */
export async function getGmailAuthUrl(req, res, next) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { url, state } = getAuthUrl(userId.toString());
    
    // Store state in session or return it to frontend to verify on callback
    res.json({ authUrl: url, state });
  } catch (error) {
    console.error('Failed to generate Gmail auth URL:', error);
    next(error);
  }
}

/**
 * Handle Gmail OAuth callback
 */
export async function handleGmailCallback(req, res, next) {
  try {
    const { code, state } = req.query;
    
    if (!code) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?gmail_error=no_code`);
    }

    // Verify state
    const stateData = verifyState(state);
    if (!stateData) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?gmail_error=invalid_state`);
    }

    // Exchange code for tokens
    const { accessToken, refreshToken, expiresAt, email } = await getTokensFromCode(code);
    
    // Save tokens to user
    const user = await User.findById(stateData.userId);
    if (!user) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?gmail_error=user_not_found`);
    }

    user.gmailAccessToken = accessToken;
    user.gmailRefreshToken = refreshToken;
    user.gmailTokenExpiresAt = expiresAt;
    user.gmailEmail = email;
    await user.save();

    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?gmail_connected=true`);
  } catch (error) {
    console.error('Gmail OAuth callback failed:', error);
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?gmail_error=connection_failed`);
  }
}

/**
 * Get Gmail connection status
 */
export async function getGmailStatus(req, res, next) {
  try {
    const user = await User.findById(req.userId).select('gmailEmail gmailTokenExpiresAt');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isConnected = !!(user.gmailEmail && user.gmailTokenExpiresAt);
    const isExpired = isConnected && user.gmailTokenExpiresAt && new Date() >= user.gmailTokenExpiresAt;

    res.json({
      connected: isConnected && !isExpired,
      email: user.gmailEmail || null,
      expiresAt: user.gmailTokenExpiresAt || null,
    });
  } catch (error) {
    console.error('Failed to get Gmail status:', error);
    next(error);
  }
}

/**
 * Disconnect Gmail
 */
export async function disconnectGmail(req, res, next) {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.gmailAccessToken = null;
    user.gmailRefreshToken = null;
    user.gmailTokenExpiresAt = null;
    user.gmailEmail = null;
    await user.save();

    res.json({ message: 'Gmail disconnected successfully' });
  } catch (error) {
    console.error('Failed to disconnect Gmail:', error);
    next(error);
  }
}

/**
 * Get or refresh Gmail access token for a user
 * @param {string} userId - User ID
 * @returns {Promise<string>} Access token
 */
export async function getUserGmailToken(userId) {
  const user = await User.findById(userId).select('gmailAccessToken gmailRefreshToken gmailTokenExpiresAt');
  
  if (!user || !user.gmailRefreshToken) {
    throw new Error('Gmail not connected');
  }

  // Check if token is expired or about to expire (within 5 minutes)
  const fiveMinutesFromNow = new Date(Date.now() + 5 * 60 * 1000);
  if (!user.gmailTokenExpiresAt || new Date(user.gmailTokenExpiresAt) < fiveMinutesFromNow) {
    // Refresh token
    const { accessToken, expiresAt } = await refreshAccessToken(user.gmailRefreshToken);
    
    user.gmailAccessToken = accessToken;
    user.gmailTokenExpiresAt = expiresAt;
    await user.save();
    
    return accessToken;
  }

  return user.gmailAccessToken;
}
