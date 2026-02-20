/**
 * Returns Tailwind class string for Fit score pill styling (presentation only).
 * Does not modify or recalculate score; only maps value to color classes.
 * 85-100: Green | 70-84: Light Green | 50-69: Yellow | 30-49: Orange | 0-29: Red | null: Gray
 */
export function getScoreColor(score) {
  if (score == null || score === undefined) return 'bg-slate-100 text-slate-700 border-slate-300';
  const n = Number(score);
  if (!Number.isFinite(n)) return 'bg-slate-100 text-slate-700 border-slate-300';
  if (n >= 85) return 'bg-green-50 text-green-800 border-green-400';
  if (n >= 70) return 'bg-emerald-50 text-emerald-800 border-emerald-400';
  if (n >= 50) return 'bg-amber-50 text-amber-800 border-amber-400';
  if (n >= 30) return 'bg-orange-50 text-orange-800 border-orange-400';
  return 'bg-red-50 text-red-800 border-red-400';
}
