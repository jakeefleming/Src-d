import { openaiClient } from './openaiClient.js';

const DEFAULT_EBITDA_PER_EMPLOYEE = 200000;

/** In-memory cache: key -> { value, timestamp } (entries older than 1 hour are stale) */
const cache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;

function cacheKey(industry, description) {
  const ind = (industry || '').trim().toLowerCase().slice(0, 100);
  const desc = (description || '').trim().slice(0, 300).toLowerCase();
  return `${ind}|${desc}`;
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  cache.set(key, { value, timestamp: Date.now() });
}

/**
 * Get a typical EBITDA per employee (USD) for the given industry and optional company description using OpenAI.
 * Returns a number; uses DEFAULT on API error or missing key.
 * @param {string} industry - e.g. "Defense; Technology", "Healthcare"
 * @param {string} [description] - Optional company description/summary for context
 * @returns {Promise<number>}
 */
export async function getEbitdaPerEmployee(industry, description) {
  const key = cacheKey(industry, description);
  const cached = getCached(key);
  if (cached != null) return cached;

  const industryLabel = (industry || 'Unknown industry').trim();
  const descriptionSnippet = (description || '').trim().slice(0, 500);

  const userContent = descriptionSnippet
    ? `Industry: ${industryLabel}\n\nCompany description:\n${descriptionSnippet}`
    : `Industry: ${industryLabel}`;

  try {
    const response = await openaiClient.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You estimate typical EBITDA per employee in USD for a company based on its industry and optional description.
Output ONLY a single number: the typical EBITDA per employee in US dollars (no currency symbol, no commas, no explanation).
Examples: 150000, 250000, 80000.
Use typical mid-market benchmarks for that industry. If the description suggests a specific business model (e.g. SaaS, services, manufacturing), use that. Otherwise use the industry average.
Output nothing but the number.`,
        },
        { role: 'user', content: userContent },
      ],
      max_tokens: 20,
      temperature: 0.3,
    });

    const text = response?.choices?.[0]?.message?.content?.trim() || '';
    const num = parseInt(String(text).replace(/[^0-9]/g, ''), 10);
    if (Number.isFinite(num) && num > 0 && num < 10_000_000) {
      setCached(key, num);
      return num;
    }
  } catch (err) {
    console.warn('EBITDA per employee API failed, using default:', err?.message || err);
  }

  setCached(key, DEFAULT_EBITDA_PER_EMPLOYEE);
  return DEFAULT_EBITDA_PER_EMPLOYEE;
}
