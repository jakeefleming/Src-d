import { httpGet, httpPost } from './http.js';

export async function apiListAssets(userId) {
  return httpGet(`/api/users/${userId}/portfolio`);
}

export async function apiCreateAsset(userId, payload) {
  return httpPost(`/api/users/${userId}/portfolio`, payload);
}


