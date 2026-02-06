import User from '../models/User.js';
import { getAuthUrl, verifyState, getTokensFromCode, refreshAccessToken } from '../utils/outlookService.js';

/**
 * Get Outlook OAuth authorization URL
 */
export async function getOutlookAuthUrl(req, res, next) {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { url, state } = getAuthUrl(userId.toString());
    
    // Store state in session or return it to frontend to verify on callback
    res.json({ authUrl: url, state });
  } catch (error) {
    console.error('Failed to generate Outlook auth URL:', error);
    next(error);
  }
}

/**
 * Handle Outlook OAuth callback
 */
export async function handleOutlookCallback(req, res, next) {
  try {
    const { code, state } = req.query;
    
    if (!code) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?outlook_error=no_code`);
    }

    // Verify state
    const stateData = verifyState(state);
    if (!stateData) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?outlook_error=invalid_state`);
    }

    // Exchange code for tokens
    const { accessToken, refreshToken, expiresAt, email } = await getTokensFromCode(code);
    
    // Save tokens to user
    const user = await User.findById(stateData.userId);
    if (!user) {
      return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?outlook_error=user_not_found`);
    }

    user.outlookAccessToken = accessToken;
    user.outlookRefreshToken = refreshToken;
    user.outlookTokenExpiresAt = expiresAt;
    user.outlookEmail = email;
    await user.save();

    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?outlook_connected=true`);
  } catch (error) {
    console.error('Outlook OAuth callback failed:', error);
    res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:5173'}/investor-profile?outlook_error=connection_failed`);
  }
}

/**
 * Get Outlook connection status
 */
export async function getOutlookStatus(req, res, next) {
  try {
    const user = await User.findById(req.userId).select('outlookEmail outlookTokenExpiresAt');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isConnected = !!(user.outlookEmail && user.outlookTokenExpiresAt);
    const isExpired = isConnected && user.outlookTokenExpiresAt && new Date() >= user.outlookTokenExpiresAt;

    res.json({
      connected: isConnected && !isExpired,
      email: user.outlookEmail || null,
      expiresAt: user.outlookTokenExpiresAt || null,
    });
  } catch (error) {
    console.error('Failed to get Outlook status:', error);
    next(error);
  }
}

/**
 * Disconnect Outlook
 */
export async function disconnectOutlook(req, res, next) {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.outlookAccessToken = null;
    user.outlookRefreshToken = null;
    user.outlookTokenExpiresAt = null;
    user.outlookEmail = null;
    await user.save();

    res.json({ message: 'Outlook disconnected successfully' });
  } catch (error) {
    console.error('Failed to disconnect Outlook:', error);
    next(error);
  }
}

/**
 * Get or refresh Outlook access token for a user
 * @param {string} userId - User ID
 * @returns {Promise<string>} Access token
 */
export async function getUserOutlookToken(userId) {
  const user = await User.findById(userId).select('outlookAccessToken outlookRefreshToken outlookTokenExpiresAt');
  
  if (!user || !user.outlookRefreshToken) {
    throw new Error('Outlook not connected');
  }

  // Check if token is expired or about to expire (within 5 minutes)
  const fiveMinutesFromNow = new Date(Date.now() + 5 * 60 * 1000);
  if (!user.outlookTokenExpiresAt || new Date(user.outlookTokenExpiresAt) < fiveMinutesFromNow) {
    // Refresh token
    const { accessToken, expiresAt } = await refreshAccessToken(user.outlookRefreshToken);
    
    user.outlookAccessToken = accessToken;
    user.outlookTokenExpiresAt = expiresAt;
    await user.save();
    
    return accessToken;
  }

  return user.outlookAccessToken;
}
