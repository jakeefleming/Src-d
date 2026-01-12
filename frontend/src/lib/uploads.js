import { httpGet, httpPost, httpPut, httpDelete } from './http.js';

export async function apiListUploads(userId) {
  return httpGet(`/api/users/${userId}/uploads`);
}

export async function apiCreateUpload(userId, payload) {
  return httpPost(`/api/users/${userId}/uploads`, payload);
}

export async function apiUpdateUpload(userId, id, payload) {
  return httpPut(`/api/users/${userId}/uploads/${id}`, payload);
}

export async function apiDeleteUpload(userId, id) {
  return httpDelete(`/api/users/${userId}/uploads/${id}`);
}

export async function apiProcessCSV(csvContent, options = {}) {
  return httpPost('/api/process-csv', { csvContent, options });
}


