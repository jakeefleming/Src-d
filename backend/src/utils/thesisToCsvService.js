import { openaiClient } from './openaiClient.js';
import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PROMPT_PATH = join(__dirname, '../../../algorithm/AI_thesis_prompt.txt');

const EXPECTED_COLUMNS = [
  'Industry / Sector',
  'Business Model',
  'Hold Period (Years)',
  'EBITDA ($M)',
  'Revenue ($M)',
  'Ownership type',
  'HQ Country',
  'Revenue Characteristics',
  'Description',
];

/**
 * Convert investment thesis text to CSV format using OpenAI
 * @param {string} thesisText - The raw thesis text from the user
 * @returns {Promise<string>} CSV string with header and one row
 */
export async function thesisToCsv(thesisText) {
  if (!thesisText || !thesisText.trim()) {
    throw new Error('Thesis text is required');
  }

  let promptTemplate = `Extract investment criteria into CSV format with columns: ${EXPECTED_COLUMNS.join(', ')}`;
  try {
    const promptFile = await readFile(PROMPT_PATH, 'utf-8');
    if (promptFile.trim()) {
      promptTemplate = promptFile.trim();
    }
  } catch (err) {
    console.warn('Could not read AI_thesis_prompt.txt, using default prompt');
  }

  const userMessage = `${promptTemplate}\n\nInvestment thesis:\n\n${thesisText.trim()}`;

  const response = await openaiClient.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: `You extract investment criteria into CSV format. Output EXACTLY two lines:
1. Header row with these exact columns: ${EXPECTED_COLUMNS.join(',')}
2. Data row with extracted values (empty string for unspecified fields)

CRITICAL RULES:
- Output ONLY the 2-line CSV, nothing else
- NO markdown, NO explanations, NO extra text
- Use commas to separate columns
- Use semicolons for multiple values WITHIN a cell (e.g., "USA; Canada")
- Leave cells empty (not "N/A" or "Unknown") if not in thesis
- Always fill Description with a brief summary
- For countries: use country names like "Ukraine" not adjectives like "Ukrainian"`,
      },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.2,
    max_tokens: 500,
  });

  let content = response.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('Empty response from AI');
  }

  // Strip markdown code blocks if present
  const codeBlockMatch = content.match(/```(?:csv)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    content = codeBlockMatch[1].trim();
  }

  // Clean up any extra whitespace or quotes
  content = content.trim();

  // Validate we have exactly 2 lines
  const lines = content.split('\n').filter(l => l.trim());
  if (lines.length < 2) {
    throw new Error(`Invalid CSV format: expected 2 lines, got ${lines.length}`);
  }

  // Use only first 2 lines (header + data)
  let csv = lines.slice(0, 2).join('\n');
  
  // Add ID column if not present
  const firstLine = csv.split('\n')[0] || '';
  if (!firstLine.toLowerCase().includes('id,') && !firstLine.toLowerCase().startsWith('id,')) {
    const csvLines = csv.split('\n');
    // Parse header properly
    const headers = parseCSVLine(csvLines[0]);
    const newHeaders = ['ID', ...headers];
    csvLines[0] = newHeaders.join(',');
    
    if (csvLines.length > 1) {
      const dataValues = parseCSVLine(csvLines[1]);
      csvLines[1] = ['0', ...dataValues].join(',');
    }
    csv = csvLines.join('\n');
  }

  // Debug log
  console.log('Thesis CSV extracted:', csv);

  return csv;
}

/**
 * Parse a CSV line handling quoted values
 */
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  
  return result;
}
