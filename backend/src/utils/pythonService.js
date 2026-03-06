import { spawn } from 'child_process';
import { writeFile, unlink, mkdir, readFile, access, copyFile, stat, open as openFile } from 'fs/promises';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const BACKEND_ROOT = join(__dirname, '../..');
const PYTHON_SCRIPT = join(BACKEND_ROOT, 'scripts/parse_csv.py');
const TEMP_DIR = join(BACKEND_ROOT, 'scripts/temp');
const OUTPUT_DIR = join(BACKEND_ROOT, 'scripts/output');
const PYTHON_REQUIREMENTS = join(BACKEND_ROOT, 'scripts/requirements.txt');
const PYTHON_WORKDIR = join(BACKEND_ROOT, 'scripts');
const VENV_DIR = join(BACKEND_ROOT, 'venv');
const VENV_PYTHON = join(VENV_DIR, 'bin', 'python3');
const VENV_PIP = join(VENV_DIR, 'bin', 'pip');

let dependencyInstallPromise = null;

async function ensurePythonDependencies() {
  if (dependencyInstallPromise) {
    return dependencyInstallPromise;
  }

  // Check if virtual environment exists and has dependencies
  let venvExists = false;
  try {
    await access(VENV_PYTHON);
    venvExists = true;
    
    // Check if dependencies are installed in venv
    const checkProcess = spawn(VENV_PYTHON, [
      '-c',
      'import requests; import bs4; import openai; import playwright'
    ], {
      stdio: 'pipe',
      env: { ...process.env },
    });

    const checkPromise = new Promise((resolve) => {
      checkProcess.on('close', (code) => {
        resolve(code === 0);
      });
      checkProcess.on('error', () => {
        resolve(false);
      });
    });

    const areInstalled = await checkPromise;
    if (areInstalled) {
      console.log('Python dependencies already installed in virtual environment');
      return Promise.resolve();
    }
  } catch {
    venvExists = false;
  }

  // Create virtual environment if it doesn't exist
  if (!venvExists) {
    console.log('Creating Python virtual environment...');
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

  // Install dependencies in virtual environment
  dependencyInstallPromise = new Promise((resolve, reject) => {
    console.log('Installing Python dependencies in virtual environment...');
    const installer = spawn(VENV_PIP, [
      'install',
      '-r',
      PYTHON_REQUIREMENTS,
    ], {
      cwd: PYTHON_WORKDIR,
      env: { ...process.env },
    });

    let stderr = '';

    installer.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    installer.on('close', (code) => {
      if (code !== 0) {
        dependencyInstallPromise = null;
        reject(new Error(`Failed to install Python dependencies (exit code ${code}): ${stderr}`));
        return;
      }
      console.log('Python dependencies installed successfully in virtual environment');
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
 * Process CSV content using the Python script
 * @param {string} csvContent - CSV file content
 * @param {Object} options - Processing options
 * @returns {Promise<Object>} Processed results
 */
export async function processCSVWithPython(csvContent, options = {}) {
  const { 
    limit = 3, 
    maxPages = 50, 
    maxDepth = 4, 
    delay = 0.01,
    renderJs = true,
    llmMaxTokens = 800,
    llmContextChars = 12000,
    onResult = null,
  } = options;
  
  // Ensure temp and output directories exist
  await mkdir(TEMP_DIR, { recursive: true });
  await mkdir(OUTPUT_DIR, { recursive: true });

  // Create temporary input CSV file
  const timestamp = Date.now();
  const inputFile = join(TEMP_DIR, `input_${timestamp}.csv`);
  const outputDir = TEMP_DIR;
  const outputJsonl = join(outputDir, `company_info_stream_${timestamp}.jsonl`);
  const outputCsv = join(outputDir, `company_info_stream_${timestamp}.csv`);
  
  try {
    // Write CSV content to temp file
    await writeFile(inputFile, csvContent, 'utf-8');

    // Ensure Python dependencies are installed before running script
    await ensurePythonDependencies();
    
    // Determine which Python executable to use (venv vs system)
    let pythonExecutable = 'python3';
    try {
      await access(VENV_PYTHON);
      pythonExecutable = VENV_PYTHON;
    } catch {
      pythonExecutable = 'python3';
    }

    // Execute Python script
    const results = await new Promise((resolve, reject) => {
      const args = [
        PYTHON_SCRIPT,
        '--limit', limit.toString(),
        '--max-pages', maxPages.toString(),
        '--max-depth', maxDepth.toString(),
        '--delay', delay.toString(),
        '--llm-max-tokens', llmMaxTokens.toString(),
        '--llm-context-chars', llmContextChars.toString(),
        '--input', inputFile,
        '--output-dir', outputDir,
        '--output-jsonl', outputJsonl,
        '--output-csv', outputCsv,
      ];
      
      if (renderJs) {
        args.push('--render-js');
      }

      const pythonProcess = spawn(pythonExecutable, args, {
        cwd: PYTHON_WORKDIR,
        env: { ...process.env },
      });
      
      let stdout = '';
      let stderr = '';

      // Optional: stream JSONL results while the Python process runs.
      let stopStreaming = false;
      let streamPromise = null;
      if (typeof onResult === 'function') {
        streamPromise = (async () => {
          let offset = 0;
          let remainder = '';

          async function sleep(ms) {
            return new Promise((r) => setTimeout(r, ms));
          }

          while (!stopStreaming) {
            try {
              const st = await stat(outputJsonl);
              if (st.size > offset) {
                const handle = await openFile(outputJsonl, 'r');
                try {
                  const length = st.size - offset;
                  const buffer = Buffer.alloc(length);
                  const { bytesRead } = await handle.read(buffer, 0, length, offset);
                  offset += bytesRead;

                  const text = remainder + buffer.slice(0, bytesRead).toString('utf-8');
                  const lines = text.split('\n');
                  remainder = lines.pop() || '';

                  for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed) continue;
                    try {
                      const parsed = JSON.parse(trimmed);
                      await onResult(parsed);
                    } catch (e) {
                      console.warn('Streaming: failed to parse JSONL line:', trimmed.slice(0, 200));
                    }
                  }
                } finally {
                  await handle.close();
                }
              }
            } catch {
              // File may not exist yet; ignore.
            }
            await sleep(1000);
          }

          // Flush any remaining bytes after stop signal
          try {
            const st = await stat(outputJsonl);
            if (st.size > offset) {
              const handle = await openFile(outputJsonl, 'r');
              try {
                const length = st.size - offset;
                const buffer = Buffer.alloc(length);
                const { bytesRead } = await handle.read(buffer, 0, length, offset);
                const text = remainder + buffer.slice(0, bytesRead).toString('utf-8');
                const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
                for (const line of lines) {
                  try {
                    const parsed = JSON.parse(line);
                    await onResult(parsed);
                  } catch {
                    // ignore
                  }
                }
              } finally {
                await handle.close();
              }
            }
          } catch {
            // ignore
          }
        })();
      }
      
      pythonProcess.stdout.on('data', (data) => {
        const text = data.toString();
        stdout += text;
        process.stdout.write(text);
      });
      
      pythonProcess.stderr.on('data', (data) => {
        const text = data.toString();
        stderr += text;
        process.stderr.write(text);
      });
      
      pythonProcess.on('close', async (code) => {
        stopStreaming = true;
        try {
          if (streamPromise) await streamPromise;
        } catch {
          // Ignore streaming errors
        }

        if (code !== 0) {
          await cleanup([inputFile, outputJsonl, outputCsv]);
          reject(new Error(`Python script failed with code ${code}: ${stderr || stdout}`));
          return;
        }
        
        // Find the output files (they have timestamp in name)
        try {
          // We passed explicit output paths; read those.
          const jsonlFile = outputJsonl;
          const csvFile = outputCsv;
          await access(jsonlFile);
          
          // Read results from output files
          const jsonlContent = await readFile(jsonlFile, 'utf-8');
          const csvContent = csvFile ? await readFile(csvFile, 'utf-8') : null;
          
          // Save a copy to scripts/output so results are visible and persistent
          const resultsTimestamp = Date.now();
          const savedJsonl = join(OUTPUT_DIR, `results_${resultsTimestamp}.jsonl`);
          const savedCsv = join(OUTPUT_DIR, `results_${resultsTimestamp}.csv`);
          await copyFile(jsonlFile, savedJsonl).catch((err) => console.warn('Could not save results copy (jsonl):', err.message));
          if (csvFile) {
            await copyFile(csvFile, savedCsv).catch((err) => console.warn('Could not save results copy (csv):', err.message));
          }
          console.log(`Results saved to ${OUTPUT_DIR} (results_${resultsTimestamp}.*)`);
          
          // Parse JSONL
          const results = jsonlContent
            .split('\n')
            .filter(line => line.trim())
            .map(line => {
              try {
                return JSON.parse(line);
              } catch (e) {
                console.warn('Failed to parse JSONL line:', line);
                return null;
              }
            })
            .filter(r => r !== null);
          
          // Cleanup temp files only (keep output copies)
          await cleanup([inputFile, jsonlFile, csvFile].filter(Boolean));
          
          resolve({
            results,
            csvContent,
            stdout,
            savedOutputDir: OUTPUT_DIR,
            savedFiles: { jsonl: savedJsonl, csv: csvFile ? savedCsv : null },
          });
        } catch (readError) {
          await cleanup([inputFile, outputJsonl, outputCsv]);
          reject(new Error(`Failed to read results: ${readError.message}`));
        }
      });
      
      pythonProcess.on('error', async (error) => {
        await cleanup([inputFile, outputJsonl, outputCsv]);
        reject(new Error(`Failed to start Python process: ${error.message}`));
      });
    });
    
    return results;
  } catch (error) {
    // Try to cleanup on error
    try {
      await cleanup([inputFile, outputJsonl, outputCsv]);
    } catch (cleanupError) {
      // Ignore cleanup errors
    }
    throw error;
  }
}

async function cleanup(files) {
  for (const file of files) {
    if (!file) continue;
    try {
      await unlink(file);
    } catch (err) {
      // Ignore cleanup errors
      console.warn(`Failed to cleanup file ${file}:`, err.message);
    }
  }
}


