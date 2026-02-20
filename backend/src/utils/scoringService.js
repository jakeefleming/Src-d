import { spawn } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { access } from 'fs/promises';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const BACKEND_ROOT = join(__dirname, '../..');
const REPO_ROOT = join(BACKEND_ROOT, '..');
const SCORING_SCRIPT = join(REPO_ROOT, 'algorithm/scoring.py');
const SCORING_REQUIREMENTS = join(REPO_ROOT, 'algorithm/requirements.txt');

// Use the same venv as pythonService.js (backend/venv)
const VENV_DIR = join(BACKEND_ROOT, 'venv');
const VENV_PYTHON = join(VENV_DIR, 'bin', 'python3');
const VENV_PIP = join(VENV_DIR, 'bin', 'pip');

let dependencyInstallPromise = null;

/**
 * Ensure venv exists and scoring dependencies are installed.
 * Exported so server can pre-warm at startup and avoid pip install during first rescore.
 */
export async function ensureScoringDependencies() {
  if (dependencyInstallPromise) {
    return dependencyInstallPromise;
  }

  // Check if venv python exists
  let venvExists = false;
  try {
    await access(VENV_PYTHON);
    venvExists = true;

    // Check if scoring dependencies are installed
    const checkProcess = spawn(VENV_PYTHON, [
      '-c',
      'import pandas; import numpy; import sklearn'
    ], {
      stdio: 'pipe',
      env: { ...process.env },
    });

    const checkPromise = new Promise((resolve) => {
      checkProcess.on('close', (code) => resolve(code === 0));
      checkProcess.on('error', () => resolve(false));
    });

    const areInstalled = await checkPromise;
    if (areInstalled) {
      console.log('Scoring dependencies already installed in virtual environment');
      return Promise.resolve();
    }
  } catch {
    venvExists = false;
  }

  // Create venv if it doesn't exist
  if (!venvExists) {
    console.log('Creating Python virtual environment for scoring...');
    const venvProcess = spawn('python3', ['-m', 'venv', VENV_DIR], {
      cwd: BACKEND_ROOT,
      env: { ...process.env },
    });

    await new Promise((resolve, reject) => {
      venvProcess.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(`Failed to create virtual environment (exit code ${code})`));
          return;
        }
        resolve();
      });
      venvProcess.on('error', (error) => {
        reject(new Error(`Failed to start venv creation: ${error.message}`));
      });
    });
  }

  // Install scoring dependencies
  dependencyInstallPromise = new Promise((resolve, reject) => {
    console.log('Installing scoring dependencies (pandas, numpy, scikit-learn)...');
    const installer = spawn(VENV_PIP, [
      'install',
      '-r',
      SCORING_REQUIREMENTS,
    ], {
      cwd: join(REPO_ROOT, 'algorithm'),
      env: { ...process.env },
    });

    let stderr = '';

    installer.stdout.on('data', (data) => {
      process.stdout.write(data.toString());
    });

    installer.stderr.on('data', (data) => {
      stderr += data.toString();
      process.stderr.write(data.toString());
    });

    installer.on('close', (code) => {
      if (code !== 0) {
        dependencyInstallPromise = null;
        reject(new Error(`Failed to install scoring dependencies (exit code ${code}): ${stderr}`));
        return;
      }
      console.log('Scoring dependencies installed successfully');
      resolve();
    });

    installer.on('error', (error) => {
      dependencyInstallPromise = null;
      reject(new Error(`Failed to start pip process: ${error.message}`));
    });
  });

  return dependencyInstallPromise;
}

/**
 * Run thesis-company scoring algorithm
 * Automatically sets up venv and installs dependencies if needed.
 * @param {string} thesisCsv - CSV string (header + one thesis row)
 * @param {Array<Object>} companies - Array of company objects with name, industry, description, etc.
 * @param {Object} [options]
 * @param {Object} [options.customWeights] - Optional thesis-derived base weights by scoring group
 * @returns {Promise<Object>} { scores: { "CompanyName": 85, ... } }
 */
export async function runScoring(thesisCsv, companies, options = {}) {
  // Ensure dependencies are installed before running
  await ensureScoringDependencies();

  const input = JSON.stringify({
    thesis_csv: thesisCsv,
    custom_weights: options.customWeights || {},
    companies: companies.map((c) => ({
      name: c.name || c.company || c.company_name,
      company: c.company || c.name,
      company_name: c.company_name || c.name,
      industry: c.industry || c.sector || c['Industry / Sector'],
      business_model: c.business_model || c.businessModel || c['Business Model'],
      ebitda: String(c.ebitda ?? c['EBITDA ($M)'] ?? c.estimated_ebitda ?? ''),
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
    const proc = spawn(VENV_PYTHON, [SCORING_SCRIPT], {
      cwd: join(REPO_ROOT, 'algorithm'),
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });

    let stdout = '';
    let stderr = '';
    let rejected = false;

    const doReject = (err) => {
      if (rejected) return;
      rejected = true;
      reject(err);
    };

    // Handle stdin errors (EPIPE if Python crashes before reading)
    proc.stdin.on('error', (err) => {
      if (err.code === 'EPIPE') {
        // Python process died before reading stdin - wait for 'close' to get the real error
        return;
      }
      doReject(new Error(`Failed to write to scoring process: ${err.message}`));
    });

    proc.stdin.write(input);
    proc.stdin.end();

    proc.stdout.on('data', (d) => { stdout += d.toString(); });
    proc.stderr.on('data', (d) => {
      const text = d.toString();
      stderr += text;
      // Print Python debug output to Node console
      process.stderr.write(text);
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        const hint = stderr.includes('ModuleNotFoundError') || stderr.includes('No module named')
          ? '\n\nTry deleting backend/venv and retrying to reinstall dependencies.'
          : '';
        doReject(new Error(`Scoring script failed (${code}): ${stderr || stdout}${hint}`));
        return;
      }
      try {
        const result = JSON.parse(stdout.trim());
        if (result.error) {
          doReject(new Error(result.error));
          return;
        }
        resolve(result.scores || {});
      } catch (e) {
        doReject(new Error(`Invalid scoring output: ${stdout}`));
      }
    });

    proc.on('error', (err) => doReject(new Error(`Failed to start Python: ${err.message}`)));
  });
}
