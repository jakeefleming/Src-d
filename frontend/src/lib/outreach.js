import { httpPost } from './http.js';

export async function apiGenerateOutreach(payload) {
  return httpPost('/api/outreach/generate', payload);
}
