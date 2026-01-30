import { httpGet, httpPost } from './http.js';

/**
 * Get Gmail OAuth authorization URL
 */
export async function apiGetGmailAuthUrl() {
  return httpGet('/api/auth/gmail/auth-url');
}

/**
 * Get Gmail connection status
 */
export async function apiGetGmailStatus() {
  return httpGet('/api/auth/gmail/status');
}

/**
 * Disconnect Gmail
 */
export async function apiDisconnectGmail() {
  return httpPost('/api/auth/gmail/disconnect');
}

/**
 * Send email via Gmail
 */
export async function apiSendEmail(payload) {
  return httpPost('/api/outreach/send-email', payload);
}
