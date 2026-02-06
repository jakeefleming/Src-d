import { httpGet } from './http.js';

/**
 * Get Google Sign-In OAuth URL
 */
export async function apiGetGoogleSignInUrl() {
  return httpGet('/api/auth/google/auth-url');
}

/**
 * Get Microsoft Sign-In OAuth URL
 */
export async function apiGetMicrosoftSignInUrl() {
  return httpGet('/api/auth/microsoft/auth-url');
}
