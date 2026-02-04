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

  let promptTemplate = `Convert the investment thesis below into a CSV file with the columns: ${EXPECTED_COLUMNS.join(', ')}`;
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
        content: 'You are a precise data extraction assistant. Output ONLY valid CSV with the exact column headers requested. Use semicolons to separate multiple values within a single cell (e.g. "USA; Canada" for HQ Country). Use ranges like "5-25" for EBITDA and Revenue when appropriate. IMPORTANT: Leave any column empty if the thesis does not provide enough information for it—do not guess or use placeholders like "N/A" or "Unknown".',
      },
      { role: 'user', content: userMessage },
    ],
    temperature: 0.3,
    max_tokens: 1500,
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

  let csv = content;
  const firstLine = csv.split('\n')[0] || '';
  if (!firstLine.toLowerCase().includes('id')) {
    const headers = firstLine.split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    const newHeaders = ['ID', ...headers];
    const lines = csv.split('\n');
    lines[0] = newHeaders.join(',');
    if (lines.length > 1) {
      const dataParts = lines[1].split(',');
      lines[1] = ['0', ...dataParts].join(',');
    }
    csv = lines.join('\n');
  }

  return csv;
}
