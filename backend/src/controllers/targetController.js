import Target from '../models/Target.js';
import User from '../models/User.js';
import Dashboard from '../models/Dashboard.js';
import { thesisToCsv, thesisToCustomWeights } from '../utils/thesisToCsvService.js';
import { runScoring } from '../utils/scoringService.js';

const DEFAULT_EBITDA_PER_EMPLOYEE = Number(process.env.EBITDA_PER_EMPLOYEE || 200000);

function assertDBConnected() {
  if (!User.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

// Get all targets (both in pipeline and not)
export async function listTargets(req, res, next) {
  try {
    assertDBConnected();
    const targets = await Target.find({ userId: req.userId }).sort({ createdAt: -1 });
    res.json(targets);
  } catch (err) {
    next(err);
  }
}

// Get only targets in pipeline (for Deal Tracker)
export async function listPipelineTargets(req, res, next) {
  try {
    assertDBConnected();
    const targets = await Target.find({ 
      userId: req.userId,
      stage: { $ne: null }
    }).sort({ createdAt: -1 });
    res.json(targets);
  } catch (err) {
    next(err);
  }
}

// Get only targets not in pipeline (for Top Targets page)
export async function listTopTargets(req, res, next) {
  try {
    assertDBConnected();
    const targets = await Target.find({ 
      userId: req.userId,
      stage: null
    }).sort({ score: -1, createdAt: -1 }).lean();

    const normalize = (t) => {
      const raw = t.score ?? t.scrapedData?.score ?? t.scrapedData?.fit_score;
      const num = typeof raw === 'number' ? raw : Number(raw);
      return Number.isFinite(num) ? Math.round(Math.max(0, Math.min(100, num))) : 0;
    };
    res.json(targets.map((t) => ({ ...t, score: normalize(t) })));
  } catch (err) {
    next(err);
  }
}

function normalizeName(name) {
  return (name || '').toLowerCase().trim().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ');
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return '';
}

function toNumber(value) {
  if (value == null) return NaN;
  if (typeof value === 'number') return value;
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function estimateEbitdaFromHeadcount(headcountValue) {
  const headcount = toNumber(headcountValue);
  if (!Number.isFinite(headcount) || headcount <= 0) return '';
  if (!Number.isFinite(DEFAULT_EBITDA_PER_EMPLOYEE) || DEFAULT_EBITDA_PER_EMPLOYEE <= 0) return '';
  const ebitdaMillions = (headcount * DEFAULT_EBITDA_PER_EMPLOYEE) / 1_000_000;
  return ebitdaMillions.toFixed(2).replace(/\.?0+$/, '');
}

function getContactsCount(scraped) {
  if (!scraped) return 0;
  const raw = scraped.Apollo_Contacts;
  if (!raw) return 0;
  try {
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(arr) ? arr.length : 0;
  } catch {
    return 0;
  }
}

function resolveCompanyEbitda(target, scraped = {}) {
  const explicit = firstNonEmpty(
    target?.ebitda,
    scraped?.ebitda,
    scraped?.estimated_ebitda,
    target?.['EBITDA ($M)']
  );
  if (explicit) return explicit;
  const estimatedEmployees = toNumber(
    target?.headcount ?? scraped?.headcount ?? scraped?.employees ?? scraped?.estimated_num_employees
  );
  const contactsCount = getContactsCount(scraped);
  const effectiveHeadcount = Math.max(
    Number.isFinite(estimatedEmployees) ? estimatedEmployees : 0,
    contactsCount || 0
  );
  return estimateEbitdaFromHeadcount(effectiveHeadcount);
}

function resolveCompanyCountry(target, scraped = {}) {
  const explicit = firstNonEmpty(
    scraped?.country,
    scraped?.hq_country,
    scraped?.hqCountry,
    scraped?.headquarters_country,
    target?.country,
    target?.location,
    scraped?.location,
    scraped?.city
  );
  if (!explicit) return 'Unknown';
  if (!explicit.includes(',')) return explicit;
  const parts = explicit.split(',').map((p) => p.trim()).filter(Boolean);
  return parts[parts.length - 1] || explicit;
}

// Run thesis scoring in the background (avoids request timeout and server restart during pip/scoring)
async function runRescoreInBackground(userId) {
  const dashboard = await Dashboard.findOne({ user: userId, name: 'default' });
  const thesisText = dashboard?.thesis?.trim();
  if (!thesisText) return;
  const targets = await Target.find({ userId, stage: null }).lean();
  if (targets.length === 0) return;
  let thesisCsv;
  let customWeights = {};
  try {
    thesisCsv = await thesisToCsv(thesisText);
    try {
      customWeights = await thesisToCustomWeights(thesisText);
    } catch (weightErr) {
      console.warn('Re-score (background) custom weights skipped:', weightErr?.message || weightErr);
      customWeights = {};
    }
  } catch (err) {
    console.error('Re-score (background) thesisToCsv error:', err);
    return;
  }
  const companies = targets.map((t) => ({
    name: t.name,
    industry: t.industry,
    description: t.description,
    website: t.website,
    revenue: t.revenue,
    location: t.location,
    headcount: t.headcount,
    ...(t.scrapedData || {}),
    country: resolveCompanyCountry(t, t.scrapedData || {}),
    // Keep this after scrapedData spread so fallback is not overwritten by empty scraped values.
    ebitda: resolveCompanyEbitda(t, t.scrapedData || {}),
  }));
  let scores;
  try {
    scores = await runScoring(thesisCsv, companies, { customWeights });
  } catch (err) {
    console.error('Re-score (background) runScoring error:', err);
    return;
  }
  const scoresByNorm = {};
  for (const [k, v] of Object.entries(scores)) {
    const n = normalizeName(k);
    if (n) scoresByNorm[n] = v;
  }
  let updated = 0;
  for (const t of targets) {
    const score = scores[t.name] ?? scoresByNorm[normalizeName(t.name)];
    if (score != null) {
      await Target.updateOne(
        { _id: t._id, userId },
        { score: Math.round(Math.max(0, Math.min(100, score))) }
      );
      updated++;
    }
  }
  console.log(`Re-score (background) updated ${updated} of ${targets.length} targets for user ${userId}`);
}

// Re-run thesis-based scoring for all top targets (returns 202 and runs in background)
export async function rescoreTargets(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId;
    console.log('Re-score requested for user', userId);
    const dashboard = await Dashboard.findOne({ user: userId, name: 'default' });
    const thesisText = dashboard?.thesis?.trim();
    if (!thesisText) {
      return res.status(400).json({ message: 'Add a thesis in your Dashboard first, then re-score.' });
    }

    const targets = await Target.find({ userId, stage: null }).lean();
    if (targets.length === 0) {
      return res.json({ updated: 0, message: 'No targets to score.' });
    }

    let thesisCsv;
    let customWeights = {};
    try {
      thesisCsv = await thesisToCsv(thesisText);
      try {
        customWeights = await thesisToCustomWeights(thesisText);
      } catch (weightErr) {
        console.warn('Re-score custom weights skipped:', weightErr?.message || weightErr);
        customWeights = {};
      }
    } catch (err) {
      console.error('Re-score thesisToCsv error:', err);
      const msg = err.message || 'Thesis-to-CSV failed';
      return res.status(502).json({ message: msg.includes('API key') ? 'OpenAI API key not configured. Add OPENAI_API_KEY to backend/.env' : msg });
    }

    const companies = targets.map((t) => {
      const scraped = t.scrapedData || {};
      return {
        name: t.name,
        industry: t.industry,
        description: t.description,
        website: t.website,
        revenue: t.revenue,
        location: t.location,
        headcount: t.headcount,
        ...scraped,
        country: resolveCompanyCountry(t, scraped),
        // Keep this after scrapedData spread so fallback is not overwritten by empty scraped values.
        ebitda: resolveCompanyEbitda(t, scraped),
      };
    });

    let scores;
    try {
      scores = await runScoring(thesisCsv, companies, { customWeights });
    } catch (err) {
      console.error('Re-score runScoring error:', err);
      const msg = err.message || 'Scoring failed';
      const hint = msg.includes('pandas') || msg.includes('ModuleNotFoundError')
        ? ' Run: pip install -r algorithm/requirements.txt'
        : '';
      return res.status(502).json({ message: `Scoring failed: ${msg}${hint}` });
    }

    const scoresByNorm = {};
    for (const [k, v] of Object.entries(scores)) {
      const n = normalizeName(k);
      if (n) scoresByNorm[n] = v;
    }

    let updated = 0;
    for (const t of targets) {
      const score = scores[t.name] ?? scoresByNorm[normalizeName(t.name)];
      if (score != null) {
        await Target.updateOne(
          { _id: t._id, userId },
          { score: Math.round(Math.max(0, Math.min(100, score))) }
        );
        updated++;
      }
    }

    // Send 202 immediately so client never times out; scoring runs in background
    res.status(202).json({
      accepted: true,
      message: 'Re-scoring started. Scores will update in a moment.',
      total: targets.length,
    });
    console.log('Re-score 202 sent; background job queued for', targets.length, 'targets');

    setImmediate(() => {
      runRescoreInBackground(userId).catch((err) => {
        console.warn('Re-score (background) failed:', err?.message || err);
      });
    });
  } catch (err) {
    next(err);
  }
}

export async function createTarget(req, res, next) {
  try {
    assertDBConnected();
    const payload = { ...req.body, userId: req.userId };
    const created = await Target.create(payload);
    res.status(201).json(created);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
}

export async function updateTarget(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const updates = req.body || {};
    const updated = await Target.findOneAndUpdate(
      { _id: id, userId: req.userId },
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Target not found' });
    res.json(updated);
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  }
}

// Move target to pipeline (set stage to 'outreach')
export async function moveToPipeline(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const updated = await Target.findOneAndUpdate(
      { _id: id, userId: req.userId },
      { stage: 'outreach', lastContacted: new Date() },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Target not found' });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteTarget(req, res, next) {
  try {
    assertDBConnected();
    const { id } = req.params;
    const deleted = await Target.findOneAndDelete({ _id: id, userId: req.userId });
    if (!deleted) return res.status(404).json({ message: 'Target not found' });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

