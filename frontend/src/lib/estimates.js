import { httpGet } from './http.js';

const DEFAULT_EBITDA_PER_EMPLOYEE = 200000;

/** Client-side cache: key -> value (same tab, same session) */
const cache = new Map();

function cacheKey(industry, description) {
  const ind = (industry || '').trim().toLowerCase().slice(0, 100);
  const desc = (description || '').trim().slice(0, 300);
  return `${ind}|${desc}`;
}

/**
 * Fetch typical EBITDA per employee (USD) for the given industry and optional description.
 * Uses backend OpenAI-based estimate; cached per industry+description.
 * @param {string} [industry]
 * @param {string} [description]
 * @returns {Promise<number>}
 */
export async function apiGetEbitdaPerEmployee(industry, description) {
  const key = cacheKey(industry, description);
  if (cache.has(key)) return cache.get(key);
  const params = new URLSearchParams();
  if (industry) params.set('industry', industry);
  if (description) params.set('description', description);
  const query = params.toString();
  try {
    const data = await httpGet(`/api/estimates/ebitda-per-employee${query ? `?${query}` : ''}`);
    const value = typeof data?.ebitdaPerEmployee === 'number' && data.ebitdaPerEmployee > 0
      ? data.ebitdaPerEmployee
      : DEFAULT_EBITDA_PER_EMPLOYEE;
    cache.set(key, value);
    return value;
  } catch {
    cache.set(key, DEFAULT_EBITDA_PER_EMPLOYEE);
    return DEFAULT_EBITDA_PER_EMPLOYEE;
  }
}
