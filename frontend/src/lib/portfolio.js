import { httpGet, httpPost, httpPut, httpDelete } from './http.js';

export async function apiListAssets(userId) {
  return httpGet(`/api/users/${userId}/portfolio`);
}

export async function apiCreateAsset(userId, payload) {
  return httpPost(`/api/users/${userId}/portfolio`, payload);
}

export async function apiUpdateAsset(userId, id, payload) {
  return httpPut(`/api/users/${userId}/portfolio/${id}`, payload);
}

export async function apiDeleteAsset(userId, id) {
  return httpDelete(`/api/users/${userId}/portfolio/${id}`);
}


