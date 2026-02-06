import { httpGet, httpPost } from './http.js';

/**
 * Get Outlook OAuth authorization URL
 */
export async function apiGetOutlookAuthUrl() {
  return httpGet('/api/auth/outlook/auth-url');
}

/**
 * Get Outlook connection status
 */
export async function apiGetOutlookStatus() {
  return httpGet('/api/auth/outlook/status');
}

/**
 * Disconnect Outlook
 */
export async function apiDisconnectOutlook() {
  return httpPost('/api/auth/outlook/disconnect');
}

/**
 * Send email via Outlook
 */
export async function apiSendEmail(payload) {
  return httpPost('/api/outreach/send-email', payload);
}
