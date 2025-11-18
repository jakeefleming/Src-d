import { spawn } from 'child_process';
import { writeFile, unlink, mkdir, readFile } from 'fs/promises';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = join(__dirname, '../../..');
const PYTHON_SCRIPT = join(REPO_ROOT, 'in_progress/parse_csv.py');
const TEMP_DIR = join(REPO_ROOT, 'in_progress/temp');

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
    renderJs = true 
  } = options;
  
  // Ensure temp directory exists
  await mkdir(TEMP_DIR, { recursive: true });
  
  // Create temporary input CSV file
  const timestamp = Date.now();
  const inputFile = join(TEMP_DIR, `input_${timestamp}.csv`);
  const outputDir = TEMP_DIR;
  
  try {
    // Write CSV content to temp file
    await writeFile(inputFile, csvContent, 'utf-8');
    
    // Execute Python script
    const results = await new Promise((resolve, reject) => {
      const args = [
        PYTHON_SCRIPT,
        '--limit', limit.toString(),
        '--max-pages', maxPages.toString(),
        '--max-depth', maxDepth.toString(),
        '--delay', delay.toString(),
        '--input', inputFile,
        '--output-dir', outputDir,
      ];
      
      if (renderJs) {
        args.push('--render-js');
      }
      
      const pythonProcess = spawn('python3', args, {
        cwd: join(REPO_ROOT, 'in_progress'),
        env: { ...process.env },
      });
      
      let stdout = '';
      let stderr = '';
      
      pythonProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });
      
      pythonProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });
      
      pythonProcess.on('close', async (code) => {
        if (code !== 0) {
          await cleanup([inputFile]);
          reject(new Error(`Python script failed with code ${code}: ${stderr || stdout}`));
          return;
        }
        
        // Find the output files (they have timestamp in name)
        try {
          const fs = await import('fs/promises');
          const files = await fs.readdir(outputDir);
          
          // Find the most recent output files matching our pattern
          const jsonlFiles = files
            .filter(f => f.startsWith('company_info_') && f.endsWith('.jsonl'))
            .sort()
            .reverse();
          const csvFiles = files
            .filter(f => f.startsWith('company_info_') && f.endsWith('.csv'))
            .sort()
            .reverse();
          
          if (jsonlFiles.length === 0) {
            await cleanup([inputFile]);
            reject(new Error('No output JSONL file found'));
            return;
          }
          
          const jsonlFile = join(outputDir, jsonlFiles[0]);
          const csvFile = csvFiles.length > 0 ? join(outputDir, csvFiles[0]) : null;
          
          // Read results from output files
          const jsonlContent = await readFile(jsonlFile, 'utf-8');
          const csvContent = csvFile ? await readFile(csvFile, 'utf-8') : null;
          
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
          
          // Cleanup temp files
          await cleanup([inputFile, jsonlFile, csvFile].filter(Boolean));
          
          resolve({
            results,
            csvContent,
            stdout,
          });
        } catch (readError) {
          await cleanup([inputFile]);
          reject(new Error(`Failed to read results: ${readError.message}`));
        }
      });
      
      pythonProcess.on('error', async (error) => {
        await cleanup([inputFile]);
        reject(new Error(`Failed to start Python process: ${error.message}`));
      });
    });
    
    return results;
  } catch (error) {
    // Try to cleanup on error
    try {
      await cleanup([inputFile]);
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


