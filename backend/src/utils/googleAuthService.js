import { google } from 'googleapis';
import crypto from 'crypto';

// Trim whitespace from env vars in case they have extra spaces
// Also check for empty strings after trimming
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID?.trim() || null;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET?.trim() || null;
const GOOGLE_SIGNIN_CALLBACK_URL = process.env.GOOGLE_SIGNIN_CALLBACK_URL?.trim() || 'http://localhost:4000/api/auth/google/callback';
const FRONTEND_URL = process.env.FRONTEND_URL?.trim() || 'http://localhost:5173';

// Store OAuth state temporarily (in production, use Redis or similar)
const oauthStates = new Map();

/**
 * Create OAuth2 client for Google Sign-In
 */
export function createOAuth2Client() {
  // Re-read from process.env at runtime to ensure we have the latest values
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || null;
  
  // Debug logging to help diagnose issues
  if (!clientId || !clientSecret) {
    const rawClientId = process.env.GOOGLE_CLIENT_ID;
    const rawClientSecret = process.env.GOOGLE_CLIENT_SECRET;
    console.error('Google OAuth configuration check:');
    console.error('GOOGLE_CLIENT_ID constant:', GOOGLE_CLIENT_ID ? 'SET' : 'MISSING', `(value: "${GOOGLE_CLIENT_ID}")`);
    console.error('GOOGLE_CLIENT_ID runtime:', clientId ? 'SET' : 'MISSING', `(value: "${clientId}")`);
    console.error('  Raw process.env value:', rawClientId ? `"${rawClientId}" (length: ${rawClientId.length})` : 'undefined');
    console.error('GOOGLE_CLIENT_SECRET constant:', GOOGLE_CLIENT_SECRET ? 'SET' : 'MISSING');
    console.error('GOOGLE_CLIENT_SECRET runtime:', clientSecret ? 'SET' : 'MISSING');
    console.error('  Raw process.env value:', rawClientSecret ? `"${rawClientSecret.substring(0, 10)}..." (length: ${rawClientSecret.length})` : 'undefined');
    console.error('All GOOGLE env vars:', Object.keys(process.env).filter(k => k.includes('GOOGLE')));
    throw new Error('Google OAuth credentials not configured. Please ensure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set in your .env file with non-empty values.');
  }
  
  // Log which client ID is being used (first 20 chars for security)
  console.log(`[Google OAuth] Using Client ID: ${clientId.substring(0, 20)}...`);
  
  // Use the runtime values instead of the module-level constants
  return new google.auth.OAuth2(
    clientId,
    clientSecret,
    GOOGLE_SIGNIN_CALLBACK_URL
  );
}

/**
 * Generate OAuth authorization URL for Google Sign-In
 * @param {string} userId - Optional user ID (for linking existing account)
 * @returns {Object} { url, state }
 */
export function getAuthUrl(userId = null) {
  const oauth2Client = createOAuth2Client();
  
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
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
    'https://www.googleapis.com/auth/gmail.send', // Add Gmail send scope for email functionality
  ];

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline', // Changed to offline to get refresh token for Gmail
    scope: scopes,
    state,
    prompt: 'consent', // Force consent to get refresh token
  });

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
 * @returns {Promise<Object>} User info and tokens from Google
 */
export async function getUserInfoFromCode(code) {
  const oauth2Client = createOAuth2Client();
  
  const { tokens } = await oauth2Client.getToken(code);
  
  // Get user info
  oauth2Client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const { data } = await oauth2.userinfo.get();
  
  return {
    googleId: data.id,
    email: data.email,
    name: data.name,
    picture: data.picture,
    // Include tokens for Gmail functionality
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
  };
}
