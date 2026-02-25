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

// Start CSV processing for an existing upload on the backend.
// This returns quickly (202) while the heavy work runs in the background.
export async function apiStartUploadProcessing(userId, id, options = {}) {
  return httpPost(`/api/users/${userId}/uploads/${id}/process`, { options });
}

