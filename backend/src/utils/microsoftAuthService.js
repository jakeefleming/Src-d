import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

// Trim whitespace from env vars in case they have extra spaces
const MICROSOFT_CLIENT_ID = process.env.MICROSOFT_CLIENT_ID?.trim() || null;
const MICROSOFT_CLIENT_SECRET = process.env.MICROSOFT_CLIENT_SECRET?.trim() || null;
const MICROSOFT_SIGNIN_CALLBACK_URL = process.env.MICROSOFT_SIGNIN_CALLBACK_URL?.trim() || 'http://localhost:4000/api/auth/microsoft/callback';
const FRONTEND_URL = process.env.FRONTEND_URL?.trim() || 'http://localhost:5173';

// Store OAuth state temporarily (in production, use Redis or similar)
const oauthStates = new Map();

/**
 * Create OAuth2 client for Microsoft Sign-In
 */
export function createOAuth2Client() {
  // Re-read from process.env at runtime to ensure we have the latest values
  const clientId = process.env.MICROSOFT_CLIENT_ID?.trim() || null;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim() || null;
  
  // Debug logging to help diagnose issues
  if (!clientId || !clientSecret) {
    const rawClientId = process.env.MICROSOFT_CLIENT_ID;
    const rawClientSecret = process.env.MICROSOFT_CLIENT_SECRET;
    console.error('Microsoft OAuth configuration check:');
    console.error('MICROSOFT_CLIENT_ID constant:', MICROSOFT_CLIENT_ID ? 'SET' : 'MISSING', `(value: "${MICROSOFT_CLIENT_ID}")`);
    console.error('MICROSOFT_CLIENT_ID runtime:', clientId ? 'SET' : 'MISSING', `(value: "${clientId}")`);
    console.error('  Raw process.env value:', rawClientId ? `"${rawClientId}" (length: ${rawClientId.length})` : 'undefined');
    console.error('MICROSOFT_CLIENT_SECRET constant:', MICROSOFT_CLIENT_SECRET ? 'SET' : 'MISSING');
    console.error('MICROSOFT_CLIENT_SECRET runtime:', clientSecret ? 'SET' : 'MISSING');
    console.error('  Raw process.env value:', rawClientSecret ? `"${rawClientSecret.substring(0, 10)}..." (length: ${rawClientSecret.length})` : 'undefined');
    console.error('All MICROSOFT env vars:', Object.keys(process.env).filter(k => k.includes('MICROSOFT')));
    throw new Error('Microsoft OAuth credentials not configured. Please ensure MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET are set in your .env file with non-empty values.');
  }
  
  return {
    clientId,
    clientSecret,
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
  };
}

/**
 * Generate OAuth authorization URL for Microsoft Sign-In
 * @param {string} userId - Optional user ID (for linking existing account)
 * @returns {Object} { url, state }
 */
export function getAuthUrl(userId = null) {
  const config = createOAuth2Client();
  
  // Generate a random state token for CSRF protection
  const state = crypto.randomBytes(32).toString('hex');
  oauthStates.set(state, { userId, timestamp: Date.now() });
  
  // Clean up old states (older than 10 minutes)
  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
  for (const [key, value] of oauthStates.entries()) {
    if (value.timestamp < tenMinutesAgo) {
      oauthStates.delete(key);
    }
  }

  const scopes = [
    'https://graph.microsoft.com/User.Read',
    'https://graph.microsoft.com/User.ReadWrite',
    'https://graph.microsoft.com/Mail.Send', // Add Mail.Send scope for email functionality
    'offline_access',
  ];

  const params = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    redirect_uri: MICROSOFT_SIGNIN_CALLBACK_URL,
    response_mode: 'query',
    scope: scopes.join(' '),
    state,
    prompt: 'consent', // Force consent to get refresh token
  });

  const url = `${config.authUrl}?${params.toString()}`;

  return { url, state };
}

/**
 * Verify and get state data
 * @param {string} state - OAuth state token
 * @returns {Object|null} State data or null if invalid
 */
export function verifyState(state) {
  const stateData = oauthStates.get(state);
  if (!stateData) return null;
  
  // Check if state is expired (10 minutes)
  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
  if (stateData.timestamp < tenMinutesAgo) {
    oauthStates.delete(state);
    return null;
  }
  
  // Delete used state
  oauthStates.delete(state);
  return stateData;
}

/**
 * Exchange authorization code for user info and tokens
 * @param {string} code - Authorization code from OAuth callback
 * @returns {Promise<Object>} User info and tokens from Microsoft
 */
export async function getUserInfoFromCode(code) {
  const config = createOAuth2Client();
  
  // Exchange code for tokens
  const tokenResponse = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: MICROSOFT_SIGNIN_CALLBACK_URL,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text();
    throw new Error(`Failed to exchange code for tokens: ${tokenResponse.status} ${errorText}`);
  }

  const tokens = await tokenResponse.json();

  // Get user info from Microsoft Graph
  const userResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
    headers: {
      Authorization: `Bearer ${tokens.access_token}`,
    },
  });

  if (!userResponse.ok) {
    throw new Error('Failed to get user info from Microsoft Graph');
  }

  const userData = await userResponse.json();
  
  // Store tokens in user's profile if user exists
  const userEmail = userData.mail || userData.userPrincipalName;
  let user = await User.findOne({ $or: [{ microsoftId: userData.id }, { email: userEmail }] });

  if (user && tokens.access_token && tokens.refresh_token && tokens.expires_in) {
    user.outlookAccessToken = tokens.access_token;
    user.outlookRefreshToken = tokens.refresh_token;
    user.outlookTokenExpiresAt = new Date(Date.now() + tokens.expires_in * 1000);
    user.outlookEmail = userEmail;
    await user.save();
  }

  return {
    microsoftId: userData.id,
    email: userEmail,
    name: userData.displayName || userData.givenName || '',
    picture: null, // Microsoft Graph doesn't always provide picture
    // Include tokens for Outlook functionality
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null,
  };
}
