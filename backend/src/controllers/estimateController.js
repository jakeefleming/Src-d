import { getEbitdaPerEmployee } from '../utils/ebitdaPerEmployeeService.js';

/**
 * GET /api/estimates/ebitda-per-employee?industry=...&description=...
 * Returns { ebitdaPerEmployee: number } (typical USD per employee for that industry/description).
 */
export async function getEbitdaPerEmployeeEstimate(req, res, next) {
  try {
    const industry = typeof req.query.industry === 'string' ? req.query.industry.trim() : '';
    const description = typeof req.query.description === 'string' ? req.query.description.trim() : '';
    const value = await getEbitdaPerEmployee(industry || undefined, description || undefined);
    res.json({ ebitdaPerEmployee: value });
  } catch (err) {
    next(err);
  }
}
