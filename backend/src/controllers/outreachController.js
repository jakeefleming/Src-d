import { openaiClient, ensureOpenAIConfigured, openaiClientError } from '../utils/openaiClient.js';

const DEFAULT_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

function safeString(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function compactArray(value) {
  if (!Array.isArray(value)) return [];
  return value.map((v) => safeString(v).trim()).filter(Boolean);
}

function normalizeProfile(bodyProfile = {}, user = {}) {
  const dealMin = bodyProfile.dealSizeMin || user.dealSizeMin || '';
  const dealMax = bodyProfile.dealSizeMax || user.dealSizeMax || '';
  const range =
    dealMin || dealMax
      ? `${dealMin ? dealMin : 'N/A'} to ${dealMax ? dealMax : 'N/A'}`
      : '';

  return {
    firmName: safeString(bodyProfile.firmName || user.companyName || ''),
    fundName: safeString(bodyProfile.fundName || ''),
    firmDescription: safeString(bodyProfile.firmDescription || ''),
    investmentFocus:
      safeString(
        bodyProfile.investmentFocus ||
          compactArray(bodyProfile.industries || user.industries).join(', '),
      ) || '',
    checkSizeRange: safeString(bodyProfile.checkSizeRange || range),
    geography: safeString(bodyProfile.geography || user.location || ''),
    thesisKeywords: compactArray(
      bodyProfile.thesisKeywords ||
        user.industries ||
        (user.stageOfFocus ? [user.stageOfFocus] : []),
    ),
    website: safeString(bodyProfile.website || user.companyWebsite || ''),
    senderName: safeString(
      bodyProfile.senderName || user.contactName || user.companyName || '',
    ),
    senderTitle: safeString(
      bodyProfile.senderTitle || user.stageOfFocus || 'Investor',
    ),
    senderEmail: safeString(
      bodyProfile.senderEmail || user.contactEmail || user.email || '',
    ),
    tonePreference: safeString(bodyProfile.tonePreference || ''),
  };
}

function normalizeCompany(company = {}) {
  return {
    companyName: safeString(company.companyName || company.name || ''),
    industry: safeString(company.industry || ''),
    location: safeString(company.location || ''),
    size: safeString(company.size || company.headcount || company.revenue || ''),
    summary: safeString(company.summary || company.description || ''),
    keyHighlights: compactArray(company.keyHighlights),
    website: safeString(company.website || ''),
  };
}

function normalizeContact(contact = {}) {
  return {
    contactFirstName: safeString(contact.contactFirstName || contact.firstName || ''),
    contactLastName: safeString(contact.contactLastName || contact.lastName || ''),
    contactTitle: safeString(contact.contactTitle || contact.title || ''),
    contactEmail: safeString(contact.contactEmail || contact.email || ''),
    linkedinUrl: safeString(contact.linkedinUrl || contact.linkedin || ''),
  };
}

function normalizePreferences(preferences = {}) {
  return {
    tone: safeString(preferences.tone || 'professional'),
    length: safeString(preferences.length || 'standard'),
    formality: safeString(preferences.formality || 'semi-formal'),
    customInstructions: safeString(preferences.customInstructions || ''),
    customPrompt: preferences.customPrompt ? safeString(preferences.customPrompt) : null,
  };
}

function normalizeAvailability(availability = {}) {
  const rawSlots = Array.isArray(availability.slots) ? availability.slots : [];
  const slots = rawSlots
    .map((slot) => ({
      date: safeString(slot.date || '').slice(0, 10),
      startTime: safeString(slot.startTime || '').slice(0, 5),
      endTime: safeString(slot.endTime || '').slice(0, 5),
    }))
    .filter((slot) => slot.date && slot.startTime);

  return {
    slots,
    timezone: safeString(availability.timezone || ''),
  };
}

function getToneDescription(tone) {
  const toneMap = {
    professional: 'Professional and business-appropriate',
    friendly: 'Warm and approachable while remaining professional',
    direct: 'Concise and straightforward',
    consultative: 'Advisory and partnership-focused',
  };
  return toneMap[tone] || toneMap.professional;
}

function getLengthRange(length) {
  const lengthMap = {
    concise: '80-120',
    standard: '120-180',
    detailed: '180-250',
  };
  return lengthMap[length] || lengthMap.standard;
}

function getFormalityDescription(formality) {
  const formalityMap = {
    formal: 'formal, traditional business communication',
    'semi-formal': 'professional but conversational',
    casual: 'relaxed and personable',
  };
  return formalityMap[formality] || formalityMap['semi-formal'];
}

function buildUserPrompt({ profile, company, contact, whyInterested, preferences, availability }) {
  const { tone, length, formality, customInstructions, customPrompt } = preferences;
  const normalizedAvailability = availability || { slots: [], timezone: '' };
  const hasSlots =
    Array.isArray(normalizedAvailability.slots) && normalizedAvailability.slots.length > 0;
  
  const payload = {
    firmProfile: profile,
    targetCompany: company,
    targetContact: contact,
    whyInterested: safeString(whyInterested),
    availability: normalizedAvailability,
  };

  // If user provided a custom prompt, use it with the data appended
  if (customPrompt) {
    return [
      customPrompt,
      '',
      '- CRITICAL SIGN-OFF RULE: The email body must end with a blank line, then "Best regards," on its own line, then a line break (\\n), then the firmName on the next line. Both lines must be fully left-aligned with no indentation or extra spaces before the firmName. Do NOT add senderName, senderTitle, or any other text. Do NOT repeat "Best regards" or the firm name anywhere else.',
      '',
      'Return ONLY valid JSON with exactly two keys: subject (string) and body (string). Do not include code fences or extra text.',
      '',
      'Use this structured data:',
      JSON.stringify(payload, null, 2),
    ].join('\n');
  }

  // Build the prompt with user preferences
  const toneDesc = getToneDescription(tone);
  const lengthRange = getLengthRange(length);
  const formalityDesc = getFormalityDescription(formality);

  const availabilityInstruction = hasSlots
    ? '- Clear CTA: propose a short call using ONLY the provided availability.slots time windows from the structured data (do not invent new times). Mention the timezone explicitly.'
    : '- Clear CTA: ask the recipient for their availability for a short call (do not suggest specific times or time windows).';

  const promptLines = [
    `Generate a ${toneDesc.toLowerCase()}, personalized outreach email for a PE firm.`,
    'You must only use provided facts; if a field is empty, keep wording generic.',
    '',
    'Email requirements:',
    '- Subject <= 10 words, no emojis.',
    `- Body ${lengthRange} words, plain text (no markdown).`,
    `- Tone: ${toneDesc}, ${formalityDesc}.`,
    '- Reference 1-2 specific company details from summary/highlights.',
    '- Explain who we are and investment focus in 1-2 sentences.',
    availabilityInstruction,
    '- Avoid salesy language/buzzwords.',
    '- If contactFirstName missing, start with "Hi there,".',
    '- CRITICAL SIGN-OFF RULE: The email body must end with a blank line, then "Best regards," on its own line, then a line break (\\n), then the firmName on the next line. Both lines must be fully left-aligned with no indentation or extra spaces before the firmName. Do NOT add senderName, senderTitle, or any other text. Do NOT repeat "Best regards" or the firm name anywhere else. Example: "...looking forward to connecting.\\n\\nBest regards,\\nAcme Capital" (both lines left-aligned, no spaces before company name).',
  ];

  if (hasSlots) {
    promptLines.push('');
    promptLines.push(
      'The available time windows are provided in availability.slots with date, startTime, endTime, and availability.timezone. Convert them into natural language in the body (e.g., "Tuesday, March 10 between 9:00–9:30am ET") and do NOT add any other times.',
    );
  }

  // Add custom instructions if provided
  if (customInstructions) {
    promptLines.push('');
    promptLines.push(`Additional instructions from sender: ${customInstructions}`);
  }

  promptLines.push('');
  promptLines.push('Return ONLY valid JSON with exactly two keys: subject (string) and body (string). Do not include code fences or extra text.');
  promptLines.push('');
  promptLines.push('Use this structured data:');
  promptLines.push(JSON.stringify(payload, null, 2));

  return promptLines.join('\n');
}

function parseModelResponse(content) {
  try {
    const parsed = JSON.parse(content || '{}');
    const subject = safeString(parsed.subject).trim();
    const body = safeString(parsed.body).trim();
    if (!subject || !body) return null;
    return { subject, body };
  } catch {
    return null;
  }
}

async function fetchCompletion(messages, { enforceJson = false } = {}) {
  const response = await openaiClient.chat.completions.create({
    model: DEFAULT_MODEL,
    messages,
    temperature: 0.4,
    response_format: enforceJson ? { type: 'json_object' } : undefined,
  });

  return response.choices?.[0]?.message?.content || '';
}

export async function generateOutreachEmail(req, res, next) {
  try {
    ensureOpenAIConfigured();

    if (openaiClientError) {
      throw openaiClientError;
    }

    const body = req.body || {};
    const profile = normalizeProfile(body.userProfile, req.user || {});
    const company = normalizeCompany(body.company);
    const contact = normalizeContact(body.contact);
    const whyInterested = body.whyInterested || '';
    const preferences = normalizePreferences(body.preferences);
    const availability = normalizeAvailability(body.availability || {});

    const systemMessage = {
      role: 'system',
      content:
        'You write concise, personalized PE outreach emails. You must only output valid JSON with keys subject and body. The email body must end with a blank line, then "Best regards," on one line, then a newline, then the firmName on the next line. Both lines must be fully left-aligned with no indentation or extra spaces before the firmName. Never include sender name, sender title, or any other information in the sign-off. Never repeat the sign-off, firm name, or closing anywhere else in the email.',
    };

    const userMessage = {
      role: 'user',
      content: buildUserPrompt({ profile, company, contact, whyInterested, preferences, availability }),
    };

    const messages = [systemMessage, userMessage];

    let content = await fetchCompletion(messages, { enforceJson: true });
    let parsed = parseModelResponse(content);

    if (!parsed) {
      const retryMessages = [
        systemMessage,
        {
          role: 'system',
          content:
            'Only respond with a JSON object containing keys subject and body. No markdown, no code fences.',
        },
        userMessage,
      ];
      content = await fetchCompletion(retryMessages, { enforceJson: true });
      parsed = parseModelResponse(content);
    }

    if (!parsed) {
      return res.status(502).json({
        message: 'Failed to generate a valid email. Please try again.',
      });
    }

    return res.json(parsed);
  } catch (err) {
    console.error('Outreach generation failed', err);
    const status = err.status || 500;
    res.status(status).json({ message: err.message || 'Failed to generate outreach email' });
  }
}
