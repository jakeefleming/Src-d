import { spawn } from 'child_process';
import { access } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = join(__dirname, '../../..');
const SCORING_SCRIPT = join(REPO_ROOT, 'algorithm/scoring.py');
const ALGO_VENV = join(REPO_ROOT, 'algorithm/venv');
const VENV_PYTHON = join(ALGO_VENV, 'bin', 'python3');

/**
 * Run thesis-company scoring algorithm
 * @param {string} thesisCsv - CSV string (header + one thesis row)
 * @param {Array<Object>} companies - Array of company objects with name, industry, description, etc.
 * @returns {Promise<Object>} { scores: { "CompanyName": 85, ... } }
 */
export async function runScoring(thesisCsv, companies) {
  let pythonExec = 'python3';
  try {
    await access(VENV_PYTHON);
    pythonExec = VENV_PYTHON;
  } catch {
    pythonExec = 'python3';
  }

  const input = JSON.stringify({
    thesis_csv: thesisCsv,
    companies: companies.map((c) => ({
      name: c.name || c.company || c.company_name,
      company: c.company || c.name,
      company_name: c.company_name || c.name,
      industry: c.industry || c.sector || c['Industry / Sector'],
      business_model: c.business_model || c.businessModel || c['Business Model'],
      ebitda: c.ebitda || c['EBITDA ($M)'],
      revenue: c.revenue || c['Revenue ($M)'],
      ownership: c.ownership || c['Ownership type'],
      country: c.country || c.location || c['HQ Country'],
      revenue_characteristics: c.revenue_characteristics || c['Revenue Characteristics'],
      description: c.description || c.summary || c.products,
      summary: c.summary || c.description,
      products: c.products,
      website: c.website || c.url,
      url: c.url || c.website,
      location: c.location || c.city,
      sector: c.sector || c.industry,
    })),
  });

  return new Promise((resolve, reject) => {
    const proc = spawn(pythonExec, [SCORING_SCRIPT], {
      cwd: join(REPO_ROOT, 'algorithm'),
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });

    let stdout = '';
    let stderr = '';

    proc.stdin.write(input);
    proc.stdin.end();

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => { stderr += d.toString(); });

    proc.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Scoring script failed (${code}): ${stderr || stdout}`));
        return;
      }
      try {
        const result = JSON.parse(stdout.trim());
        if (result.error) {
          reject(new Error(result.error));
          return;
        }
        resolve(result.scores || {});
      } catch (e) {
        reject(new Error(`Invalid scoring output: ${stdout}`));
      }
    });

    proc.on('error', (err) => reject(err));
  });
}
