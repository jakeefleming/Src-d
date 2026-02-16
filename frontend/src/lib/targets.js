import { httpGet, httpPost, httpPut, httpDelete } from './http.js';

const API_BASE_URL = import.meta?.env?.VITE_API_URL || 'http://localhost:4000';

function getAuthHeaders() {
  const token = localStorage.getItem('authToken');
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

// Get all targets
export async function apiListTargets() {
  return httpGet('/api/targets');
}

// Get only targets in pipeline (for Deal Tracker)
export async function apiListPipelineTargets() {
  return httpGet('/api/targets/pipeline');
}

// Get only top targets not in pipeline
export async function apiListTopTargets() {
  return httpGet('/api/targets/top');
}

// Re-run thesis-based scoring (202 = accepted, runs in background; use timeout so we don't hang)
const RESCORE_TIMEOUT_MS = 20000;

export async function apiRescoreTargets() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), RESCORE_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE_URL}/api/targets/rescore`, {
      method: 'POST',
      credentials: 'include',
      headers: getAuthHeaders(),
      body: JSON.stringify({}),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const msg = errBody.message || `Re-score failed (${res.status})`;
      throw new Error(msg);
    }
    return res.json();
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      throw new Error('Re-score is taking longer than expected. Scores may still update — refresh the page in a moment.');
    }
    if (err.message?.includes('fetch') || err.message === 'Failed to fetch') {
      throw new Error(`Cannot reach the server. Is the backend running at ${API_BASE_URL}?`);
    }
    throw err;
  }
}

// Create a new target
export async function apiCreateTarget(payload) {
  return httpPost('/api/targets', payload);
}

// Update target
export async function apiUpdateTarget(id, payload) {
  return httpPut(`/api/targets/${id}`, payload);
}

// Move target to pipeline (set stage to 'outreach')
export async function apiMoveTargetToPipeline(id) {
  return httpPost(`/api/targets/${id}/move-to-pipeline`);
}

// Delete target
export async function apiDeleteTarget(id) {
  return httpDelete(`/api/targets/${id}`);
}
