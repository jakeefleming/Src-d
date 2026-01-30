import { httpGet } from './http.js';

/**
 * Get Google Sign-In OAuth URL
 */
export async function apiGetGoogleSignInUrl() {
  return httpGet('/api/auth/google/auth-url');
}
