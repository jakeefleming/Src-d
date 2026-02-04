import { httpGet, httpPost, httpPut, httpDelete } from './http.js';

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

// Re-run thesis-based scoring for top targets
export async function apiRescoreTargets() {
  return httpPost('/api/targets/rescore');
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
