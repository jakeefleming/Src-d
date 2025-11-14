import { httpGet, httpPost, httpPut } from './http.js';

export async function apiGetDashboard(name = 'default') {
  const query = name ? `?name=${encodeURIComponent(name)}` : '';
  return httpGet(`/api/dashboard${query}`);
}

export async function apiSaveDashboard(payload) {
  return httpPut('/api/dashboard', payload);
}

export async function apiSyncDashboard(targetsPayload) {
  return httpPost('/api/dashboard/sync', targetsPayload);
}

export async function apiGetDashboardSnapshot(name = 'default') {
  const query = name ? `?name=${encodeURIComponent(name)}` : '';
  return httpGet(`/api/dashboard/snapshot${query}`);
}

