import { httpGet, httpPut } from './http.js';

export async function apiGetCurrentUser() {
  return httpGet('/api/users/me');
}

export async function apiUpdateCurrentUser(payload) {
  return httpPut('/api/users/me', payload);
}


