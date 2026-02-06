import crypto from 'crypto';

const MICROSOFT_CLIENT_ID = process.env.MICROSOFT_CLIENT_ID;
const MICROSOFT_CLIENT_SECRET = process.env.MICROSOFT_CLIENT_SECRET;
const MICROSOFT_CALLBACK_URL = process.env.MICROSOFT_CALLBACK_URL || 'http://localhost:4000/api/auth/outlook/callback';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Store OAuth state temporarily (in production, use Redis or similar)
const oauthStates = new Map();

/**
 * Create OAuth2 client for Microsoft Graph
 */
export function createOAuth2Client() {
  // Re-read from process.env at runtime to ensure we have the latest values
  const clientId = process.env.MICROSOFT_CLIENT_ID?.trim() || null;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET?.trim() || null;
  const callbackUrl = process.env.MICROSOFT_CALLBACK_URL?.trim() || MICROSOFT_CALLBACK_URL;
  
  if (!clientId || !clientSecret) {
    throw new Error('Microsoft OAuth credentials not configured');
  }

  // Microsoft Graph uses standard OAuth 2.0 endpoints
  return {
    clientId,
    clientSecret,
    callbackUrl,
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
  };
}

/**
 * Generate OAuth authorization URL
 * @param {string} userId - User ID to associate with the OAuth flow
 * @returns {Object} { url, state }
 */
export function getAuthUrl(userId) {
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
    'https://graph.microsoft.com/Mail.Send',
    'https://graph.microsoft.com/User.Read',
    'offline_access',
  ];

  const params = new URLSearchParams({
    client_id: config.clientId,
    response_type: 'code',
    redirect_uri: config.callbackUrl,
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
 * Exchange authorization code for tokens
 * @param {string} code - Authorization code from OAuth callback
 * @returns {Promise<Object>} Tokens and user info
 */
export async function getTokensFromCode(code) {
  const config = createOAuth2Client();
  
  const tokenResponse = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code,
      redirect_uri: config.callbackUrl,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text();
    throw new Error(`Failed to exchange code for tokens: ${tokenResponse.status} ${errorText}`);
  }

  const tokens = await tokenResponse.json();

  // Get user email from Microsoft Graph
  const userResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
    headers: {
      Authorization: `Bearer ${tokens.access_token}`,
    },
  });

  if (!userResponse.ok) {
    throw new Error('Failed to get user info from Microsoft Graph');
  }

  const userData = await userResponse.json();
  
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null,
    email: userData.mail || userData.userPrincipalName,
  };
}

/**
 * Refresh access token using refresh token
 * @param {string} refreshToken - Refresh token
 * @returns {Promise<Object>} New tokens
 */
export async function refreshAccessToken(refreshToken) {
  const config = createOAuth2Client();
  
  const tokenResponse = await fetch(config.tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!tokenResponse.ok) {
    const errorText = await tokenResponse.text();
    throw new Error(`Failed to refresh token: ${tokenResponse.status} ${errorText}`);
  }

  const tokens = await tokenResponse.json();

  return {
    accessToken: tokens.access_token,
    expiresAt: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null,
  };
}

/**
 * Send email via Microsoft Graph API
 * @param {string} accessToken - Microsoft Graph access token
 * @param {string} to - Recipient email
 * @param {string} subject - Email subject
 * @param {string} body - Email body (plain text)
 * @returns {Promise<Object>} Sent message info
 */
export async function sendEmail(accessToken, to, subject, body) {
  // Get user's email address first
  const userResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!userResponse.ok) {
    throw new Error('Failed to get user info from Microsoft Graph');
  }

  const userData = await userResponse.json();
  const fromEmail = userData.mail || userData.userPrincipalName;

  // Format email message for Microsoft Graph API
  const message = {
    message: {
      subject: subject.replace(/\n/g, ' ').trim(),
      body: {
        contentType: 'Text',
        content: body.replace(/\r\n/g, '\n').replace(/\r/g, '\n'),
      },
      toRecipients: [
        {
          emailAddress: {
            address: to,
          },
        },
      ],
    },
  };

  // Send email via Microsoft Graph API
  const sendResponse = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(message),
  });

  if (!sendResponse.ok) {
    const errorText = await sendResponse.text();
    throw new Error(`Failed to send email: ${sendResponse.status} ${errorText}`);
  }

  return {
    id: `outlook-${Date.now()}`,
    from: fromEmail,
    to,
  };
}
