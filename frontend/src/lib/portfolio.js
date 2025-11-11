import { httpGet, httpPost, httpPut, httpDelete } from './http.js';

export async function apiListAssets() {
  return httpGet('/api/portfolio');
}

export async function apiCreateAsset(payload) {
  return httpPost('/api/portfolio', payload);
}

export async function apiUpdateAsset(id, payload) {
  return httpPut(`/api/portfolio/${id}`, payload);
}

export async function apiDeleteAsset(id) {
  return httpDelete(`/api/portfolio/${id}`);
}


