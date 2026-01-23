import { httpPost, httpGet } from './http.js';

export async function apiGenerateOutreach(payload) {
  return httpPost('/api/outreach/generate', payload);
}

export async function apiGetCompanyOutreach(companyId) {
  return httpGet(`/api/outreach/company/${companyId}`);
}

export async function apiMarkOutreachSent(payload) {
  return httpPost('/api/outreach/mark-sent', payload);
}
