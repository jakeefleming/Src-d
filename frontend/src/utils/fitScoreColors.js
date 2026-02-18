/**
 * Maps a fit score (0-100) to muted Tailwind-style colors for the Fit pill.
 * Returns { textColor, borderColor, bgColor } as Tailwind class fragments.
 * UI-only helper — does not calculate or validate score values.
 *
 * Buckets:
 * 0-19   = muted red
 * 20-39  = muted orange
 * 40-59  = muted amber
 * 60-74  = muted blue
 * 75-89  = muted green
 * 90-100 = stronger muted green
 * null/undefined = neutral gray
 */

const BUCKETS = [
  [0, 19, { text: 'text-red-800', border: 'border-red-400', bg: 'bg-red-50' }],
  [20, 39, { text: 'text-orange-800', border: 'border-orange-400', bg: 'bg-orange-50' }],
  [40, 59, { text: 'text-amber-800', border: 'border-amber-400', bg: 'bg-amber-50' }],
  [60, 74, { text: 'text-blue-800', border: 'border-blue-400', bg: 'bg-blue-50' }],
  [75, 89, { text: 'text-green-800', border: 'border-green-400', bg: 'bg-green-50' }],
  [90, 100, { text: 'text-emerald-800', border: 'border-emerald-400', bg: 'bg-emerald-50' }],
];

const NEUTRAL = { text: 'text-slate-700', border: 'border-slate-300', bg: 'bg-slate-100' };

/**
 * Clamp score to [0, 100]. Returns null for invalid input.
 */
function clampScore(score) {
  if (score == null || score === '') return null;
  const num = typeof score === 'number' ? score : Number(score);
  if (!Number.isFinite(num)) return null;
  const scaled = num <= 1 && num >= 0 ? num * 100 : num;
  return Math.round(Math.max(0, Math.min(100, scaled)));
}

/**
 * Maps score (0-100) to { textColor, borderColor, bgColor }.
 * @returns {{ textColor: string, borderColor: string, bgColor: string }}
 */
export function getFitScoreColors(score) {
  const c = clampScore(score);
  if (c === null) return NEUTRAL;
  for (const [min, max, colors] of BUCKETS) {
    if (c >= min && c <= max) return colors;
  }
  return BUCKETS[BUCKETS.length - 1][2];
}

/**
 * Display string for Fit badge: "XX%" or "—" when score is null/undefined.
 */
export function getFitScoreDisplay(score) {
  const c = clampScore(score);
  return c !== null ? `${c}%` : '—';
}
