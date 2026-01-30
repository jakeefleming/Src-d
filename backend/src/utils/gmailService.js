import { google } from 'googleapis';
import crypto from 'crypto';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const GOOGLE_CALLBACK_URL = process.env.GOOGLE_CALLBACK_URL || 'http://localhost:4000/api/auth/gmail/callback';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Store OAuth state temporarily (in production, use Redis or similar)
const oauthStates = new Map();

/**
 * Create OAuth2 client
 */
export function createOAuth2Client() {
  // Re-read from process.env at runtime to ensure we have the latest values
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || null;
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL?.trim() || GOOGLE_CALLBACK_URL;
  
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth credentials not configured');
  }

  return new google.auth.OAuth2(
    clientId,
    clientSecret,
    callbackUrl
  );
}

/**
 * Generate OAuth authorization URL
 * @param {string} userId - User ID to associate with the OAuth flow
 * @returns {Object} { url, state }
 */
export function getAuthUrl(userId) {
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
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/userinfo.email',
  ];

  const url = oauth2Client.generateAuthUrl({
    access_type: 'offline',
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
 * Exchange authorization code for tokens
 * @param {string} code - Authorization code from OAuth callback
 * @returns {Promise<Object>} Tokens and user info
 */
export async function getTokensFromCode(code) {
  const oauth2Client = createOAuth2Client();
  
  const { tokens } = await oauth2Client.getToken(code);
  
  // Get user email
  oauth2Client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const { data } = await oauth2.userinfo.get();
  
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    email: data.email,
  };
}

/**
 * Refresh access token using refresh token
 * @param {string} refreshToken - Refresh token
 * @returns {Promise<Object>} New tokens
 */
export async function refreshAccessToken(refreshToken) {
  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  
  const { credentials } = await oauth2Client.refreshAccessToken();
  
  return {
    accessToken: credentials.access_token,
    expiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : null,
  };
}

/**
 * Send email via Gmail API
 * @param {string} accessToken - Gmail access token
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} body - Email body (plain text)
 * @returns {Promise<Object>} Sent message info
 */
export async function sendEmail(accessToken, to, subject, body) {
  const oauth2Client = createOAuth2Client();
  oauth2Client.setCredentials({ access_token: accessToken });
  
  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  
  // Format email message (RFC 5322 format)
  // Ensure subject is properly encoded if it contains special characters
  const encodedSubject = subject.replace(/\n/g, ' ').trim();
  
  const message = [
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 7bit',
    '',
    body.replace(/\r\n/g, '\n').replace(/\r/g, '\n'), // Normalize line endings
  ].join('\r\n');
  
  // Encode message in base64url format (Gmail API requires base64url encoding)
  const encoded = Buffer.from(message, 'utf-8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  
  const response = await gmail.users.messages.send({
    userId: 'me',
    requestBody: {
      raw: encoded,
    },
  });
  
  return response.data;
}
