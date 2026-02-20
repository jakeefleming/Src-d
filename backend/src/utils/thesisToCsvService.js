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

const SCORING_GROUP_KEYS = [
  'industry_text',
  'country',
  'desc_text',
  'model_text',
  'ownership',
  'num',
  'revchar_text',
];

const WEIGHT_KEY_ALIASES = {
  industry: 'industry_text',
  industry_text: 'industry_text',
  'industry / sector': 'industry_text',
  sector: 'industry_text',
  country: 'country',
  'hq country': 'country',
  geography: 'country',
  location: 'country',
  description: 'desc_text',
  desc: 'desc_text',
  desc_text: 'desc_text',
  'business model': 'model_text',
  model: 'model_text',
  model_text: 'model_text',
  ownership: 'ownership',
  'ownership type': 'ownership',
  num: 'num',
  numeric: 'num',
  numerics: 'num',
  financials: 'num',
  ebitda: 'num',
  revenue: 'num',
  revchar: 'revchar_text',
  revchar_text: 'revchar_text',
  'revenue characteristics': 'revchar_text',
};

const COL_INDEX = Object.fromEntries(EXPECTED_COLUMNS.map((c, i) => [c, i]));

const COUNTRY_TOKENS = new Set([
  'us', 'u.s.', 'usa', 'united states', 'united states of america', 'canada', 'mexico',
  'uk', 'u.k.', 'united kingdom', 'england', 'scotland', 'ireland', 'france', 'germany',
  'spain', 'italy', 'netherlands', 'belgium', 'sweden', 'norway', 'denmark', 'finland',
  'switzerland', 'austria', 'poland', 'czech republic', 'portugal', 'greece', 'romania',
  'ukraine', 'turkey', 'india', 'china', 'japan', 'south korea', 'korea', 'singapore',
  'australia', 'new zealand', 'brazil', 'argentina', 'chile', 'colombia', 'peru',
  'uae', 'united arab emirates', 'saudi arabia', 'israel', 'south africa',
]);

function isEmpty(value) {
  return String(value ?? '').trim() === '';
}

function normalizeSpace(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function extractRangeNumbers(value) {
  const s = normalizeSpace(value).toLowerCase();
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)/);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  return [Math.min(lo, hi), Math.max(lo, hi)];
}

function scoreHoldPeriod(value) {
  const s = normalizeSpace(value).toLowerCase();
  if (!s) return 0;
  if (/(year|years|yr|yrs)\b/.test(s)) return 1;
  const range = extractRangeNumbers(s);
  if (range && range[0] >= 1 && range[1] <= 15) return 0.9;
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n >= 1 && n <= 15) return 0.75;
  }
  return 0;
}

function scoreMoneyRange(value) {
  const s = normalizeSpace(value).toLowerCase();
  if (!s) return 0;
  if (/(founder|family|carve|institutional|ownership|private equity|pe)\b/.test(s)) return 0;
  if (/(country|usa|canada|germany|france|uk|india|china|japan)\b/.test(s)) return 0;
  const hasMoneyUnit = /(\$|€|£|\bm\b|\bbn\b|million|billion|thousand|k\b)/.test(s);
  const range = extractRangeNumbers(s);
  if (range) return hasMoneyUnit ? 1 : 0.8;
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return hasMoneyUnit ? 0.9 : 0.65;
  return 0;
}

function scoreOwnership(value) {
  const s = normalizeSpace(value).toLowerCase();
  if (!s) return 0;
  if (/(founder|family|carve[- ]?out|corporate carve|under[- ]institutionalized|sponsor|owner[- ]operated)\b/.test(s)) return 1;
  if (/(private equity|pe[- ]backed|institutional)\b/.test(s)) return 0.8;
  return 0;
}

function scoreCountry(value) {
  const s = normalizeSpace(value).toLowerCase();
  if (!s) return 0;
  const parts = s.split(/[;|/]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return 0;
  let recognized = 0;
  for (const part of parts) {
    if (COUNTRY_TOKENS.has(part)) {
      recognized++;
      continue;
    }
    if (/^[A-Z]{2,3}$/.test(part)) {
      recognized++;
      continue;
    }
    if (/^[a-z]+(?:\s+[a-z]+){0,3}$/.test(part) && /us|usa|canada|germany|france|uk|india|china|japan/.test(part)) {
      recognized++;
    }
  }
  if (recognized === 0) return 0;
  return recognized === parts.length ? 1 : 0.6;
}

function scoreRevenueCharacteristics(value) {
  const s = normalizeSpace(value).toLowerCase();
  if (!s) return 0;
  if (/(recurring|repeatable|durable demand|cash conversion|subscription|contracted|retention|churn|pricing power|visibility|mission[- ]critical)\b/.test(s)) return 1;
  if (/(revenue|margin|gross profit|ltv|cac)\b/.test(s)) return 0.6;
  return 0;
}

function conciseDescriptionFromThesis(thesisText) {
  const text = normalizeSpace(thesisText);
  if (!text) return '';
  return text.length > 280 ? `${text.slice(0, 277).trim()}...` : text;
}

function autoRepairThesisRow(values, thesisText) {
  const repaired = EXPECTED_COLUMNS.map((_, i) => normalizeSpace(values[i] ?? ''));
  const actions = [];

  const rules = [
    { col: 'Hold Period (Years)', score: scoreHoldPeriod, threshold: 0.75 },
    { col: 'EBITDA ($M)', score: scoreMoneyRange, threshold: 0.75 },
    { col: 'Revenue ($M)', score: scoreMoneyRange, threshold: 0.75 },
    { col: 'Ownership type', score: scoreOwnership, threshold: 0.75 },
    { col: 'HQ Country', score: scoreCountry, threshold: 0.75 },
    { col: 'Revenue Characteristics', score: scoreRevenueCharacteristics, threshold: 0.75 },
  ];

  const assignedSource = new Set();

  const sourceScoreForOwnColumn = (sourceIdx, text) => {
    const sourceCol = EXPECTED_COLUMNS[sourceIdx];
    const ownRule = rules.find((r) => r.col === sourceCol);
    if (!ownRule) return 0;
    return ownRule.score(text);
  };

  for (const rule of rules) {
    const targetIdx = COL_INDEX[rule.col];
    const current = repaired[targetIdx];
    if (rule.score(current) >= rule.threshold) continue;

    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < repaired.length; i++) {
      if (i === targetIdx) continue;
      if (assignedSource.has(i)) continue;
      const candidate = repaired[i];
      if (isEmpty(candidate)) continue;
      const s = rule.score(candidate);
      if (s > bestScore) {
        bestScore = s;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0 && bestScore >= rule.threshold) {
      const movedValue = repaired[bestIdx];
      repaired[targetIdx] = movedValue;
      assignedSource.add(bestIdx);
      actions.push(`moved value "${movedValue}" from ${EXPECTED_COLUMNS[bestIdx]} -> ${rule.col}`);

      const ownScore = sourceScoreForOwnColumn(bestIdx, movedValue);
      const shouldClearSource = ownScore < 0.4;
      if (shouldClearSource) {
        repaired[bestIdx] = '';
      }
    }
  }

  // Ensure description is never empty; this helps desc_text group participate consistently.
  const descIdx = COL_INDEX['Description'];
  if (isEmpty(repaired[descIdx])) {
    repaired[descIdx] = conciseDescriptionFromThesis(thesisText);
    if (!isEmpty(repaired[descIdx])) actions.push('filled Description from thesis text fallback');
  }

  return { repaired, actions };
}

function normalizeWeightKey(rawKey) {
  const key = String(rawKey || '').trim().toLowerCase();
  return WEIGHT_KEY_ALIASES[key] || null;
}

function parseWeightsContent(content) {
  if (!content) return {};
  let text = String(content).trim();
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (codeBlockMatch) {
    text = codeBlockMatch[1].trim();
  }

  const firstObj = text.match(/\{[\s\S]*\}/);
  if (firstObj) text = firstObj[0];

  let parsed = {};
  try {
    parsed = JSON.parse(text);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

  const normalized = {};
  for (const [k, v] of Object.entries(parsed)) {
    const mapped = normalizeWeightKey(k);
    if (!mapped) continue;
    const num = Number(v);
    if (!Number.isFinite(num) || num < 0) continue;
    normalized[mapped] = num;
  }

  const sum = Object.values(normalized).reduce((a, b) => a + b, 0);
  if (sum <= 0) return {};
  const out = {};
  for (const [k, v] of Object.entries(normalized)) {
    out[k] = v / sum;
  }
  return out;
}

function normalizeColumnName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\ufeff/g, '');
}

function escapeCsvCell(value) {
  const text = String(value ?? '');
  if (/[",\n\r]/.test(text) || /^\s|\s$/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function serializeCsvRow(values) {
  return values.map((v) => escapeCsvCell(v)).join(',');
}

function parseCSVRows(csvText) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
      continue;
    }

    if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      const hasMeaningful = row.some((v) => String(v || '').trim() !== '');
      if (hasMeaningful) rows.push(row);
      row = [];
      cell = '';
      continue;
    }

    cell += ch;
  }

  row.push(cell.trim());
  if (row.some((v) => String(v || '').trim() !== '')) {
    rows.push(row);
  }

  return rows;
}

function alignToExpectedColumns(headerRow, dataRow) {
  const headerNorm = (headerRow || []).map((c) => normalizeColumnName(c));
  const hasHeaderId = headerNorm[0] === 'id';
  const headerNoId = hasHeaderId ? headerRow.slice(1) : headerRow.slice();
  const dataNoId = hasHeaderId ? dataRow.slice(1) : dataRow.slice();

  const indexByHeader = new Map();
  headerNoId.forEach((name, idx) => {
    const key = normalizeColumnName(name);
    if (key) indexByHeader.set(key, idx);
  });

  const expectedNorm = EXPECTED_COLUMNS.map((c) => normalizeColumnName(c));
  const hasAnyExpectedHeader = expectedNorm.some((k) => indexByHeader.has(k));

  const values = new Array(EXPECTED_COLUMNS.length).fill('');
  if (hasAnyExpectedHeader) {
    EXPECTED_COLUMNS.forEach((col, i) => {
      const idx = indexByHeader.get(normalizeColumnName(col));
      values[i] = idx != null ? (dataNoId[idx] ?? '') : '';
    });
    return values;
  }

  // Fallback positional mapping if header is malformed.
  const positional = dataNoId.slice(0, EXPECTED_COLUMNS.length);
  while (positional.length < EXPECTED_COLUMNS.length) positional.push('');
  if (dataNoId.length > EXPECTED_COLUMNS.length) {
    const overflow = dataNoId.slice(EXPECTED_COLUMNS.length - 1);
    positional[EXPECTED_COLUMNS.length - 1] = overflow.filter(Boolean).join(', ');
  }
  return positional;
}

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

  // Parse as CSV so commas in quoted cells do not shift columns.
  const rows = parseCSVRows(content);
  if (rows.length < 2) {
    throw new Error(`Invalid CSV format: expected header + data row, got ${rows.length} row(s)`);
  }

  // Use first two parsed rows and normalize output to exact schema.
  const headerRow = rows[0];
  const dataRow = rows[1];
  const normalizedData = alignToExpectedColumns(headerRow, dataRow);
  const { repaired: repairedData, actions: repairActions } = autoRepairThesisRow(normalizedData, thesisText);
  const outHeader = ['ID', ...EXPECTED_COLUMNS];
  const outData = ['0', ...repairedData];
  const csv = `${serializeCsvRow(outHeader)}\n${serializeCsvRow(outData)}`;

  // Hard validation: guarantee exact column count to prevent downstream shift.
  const validated = parseCSVRows(csv);
  if (
    validated.length < 2 ||
    validated[0].length !== outHeader.length ||
    validated[1].length !== outHeader.length
  ) {
    throw new Error(
      `Thesis CSV integrity check failed: expected ${outHeader.length} columns, got header=${validated[0]?.length ?? 0}, data=${validated[1]?.length ?? 0}`
    );
  }

  if (repairActions.length > 0) {
    console.log('[thesis-csv] Auto-repair actions:', repairActions);
  }

  // Debug log
  console.log('Thesis CSV extracted:', csv);

  return csv;
}

/**
 * Generate thesis-driven custom feature weights for scoring groups.
 * @param {string} thesisText
 * @returns {Promise<Object>} normalized weights keyed by scoring group
 */
export async function thesisToCustomWeights(thesisText) {
  if (!thesisText || !thesisText.trim()) return {};

  const response = await openaiClient.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: `You assign portfolio-fit scoring weights from a thesis.
Return ONLY valid JSON object (no markdown) where keys are exactly:
${SCORING_GROUP_KEYS.join(', ')}.
Rules:
- values are non-negative numbers
- higher value = higher importance in the thesis
- if a category is not signaled, use 0
- focus on signaling strength in thesis text
- do not include extra keys`,
      },
      {
        role: 'user',
        content: `Thesis:\n${thesisText.trim()}`,
      },
    ],
    temperature: 0.1,
    max_tokens: 220,
  });

  const content = response.choices?.[0]?.message?.content?.trim() || '';
  const weights = parseWeightsContent(content);
  if (Object.keys(weights).length > 0) {
    console.log('[thesis-weights] Custom group weights:', weights);
  } else {
    console.log('[thesis-weights] No valid custom weights parsed; fallback to default base weights');
  }
  return weights;
}

