import { httpGet, httpPost, httpPut, httpDelete } from './http.js';

export async function apiListTargets(userId) {
  return httpGet(`/api/users/${userId}/targets`);
}

export async function apiCreateTarget(userId, payload) {
  return httpPost(`/api/users/${userId}/targets`, payload);
}

export async function apiUpdateTarget(userId, id, payload) {
  return httpPut(`/api/users/${userId}/targets/${id}`, payload);
}

export async function apiDeleteTarget(userId, id) {
  return httpDelete(`/api/users/${userId}/targets/${id}`);
}

