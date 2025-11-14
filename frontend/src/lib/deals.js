import { httpGet, httpPost, httpPut, httpDelete } from './http.js';
import { useAuthStore } from '../stores/authStore.js';

function getUserId() {
  const { user } = useAuthStore.getState();
  return user?._id || user?.id;
}

export async function apiListDeals() {
  const userId = getUserId();
  if (!userId) throw new Error('Not authenticated');
  return httpGet(`/api/users/${userId}/deals`);
}

export async function apiCreateDeal(payload) {
  const userId = getUserId();
  if (!userId) throw new Error('Not authenticated');
  return httpPost(`/api/users/${userId}/deals`, payload);
}

export async function apiUpdateDeal(id, payload) {
  const userId = getUserId();
  if (!userId) throw new Error('Not authenticated');
  return httpPut(`/api/users/${userId}/deals/${id}`, payload);
}

export async function apiDeleteDeal(id) {
  const userId = getUserId();
  if (!userId) throw new Error('Not authenticated');
  return httpDelete(`/api/users/${userId}/deals/${id}`);
}

