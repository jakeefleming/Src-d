import { httpGet, httpPost, httpPut } from './http.js';

export async function apiCreateUser(payload) {
  return httpPost('/api/users', payload);
}

export async function apiGetUser(id) {
  return httpGet(`/api/users/${id}`);
}

export async function apiUpdateUser(id, payload) {
  return httpPut(`/api/users/${id}`, payload);
}


