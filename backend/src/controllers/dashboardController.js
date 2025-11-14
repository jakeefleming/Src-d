import Dashboard from '../models/Dashboard.js';
import Asset from '../models/Asset.js';
import TopTarget from '../models/TopTarget.js';
import PortfolioAsset from '../models/PortfolioAsset.js';
import Deal from '../models/Deal.js';

function assertDBConnected() {
  if (!Dashboard.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

function normalizePipelineStages(stages = []) {
  const DEFAULT_PIPELINE_STAGES = ['outreach', 'engaged', 'diligence', 'ioi', 'loi'];
  const stageMap = new Map();
  for (const item of stages) {
    if (!item || !item.stage) continue;
    const key = item.stage.toLowerCase();
    const count = Number.isFinite(item.count) ? Math.max(0, item.count) : 0;
    stageMap.set(key, (stageMap.get(key) || 0) + count);
  }
  return DEFAULT_PIPELINE_STAGES.map((stage) => ({
    stage,
    count: stageMap.get(stage) || 0,
  }));
}

function deriveStats({ baseline, pipelineStages, override }) {
  const response = { ...baseline };
  const totalPipeline = pipelineStages.reduce((sum, stage) => sum + (stage.count || 0), 0);
  const qualifiedMatches = pipelineStages
    .filter((stage) => ['ioi', 'loi'].includes(stage.stage))
    .reduce((sum, stage) => sum + (stage.count || 0), 0);

  response.activeDeals =
    typeof override?.activeDeals === 'number' ? override.activeDeals : totalPipeline;
  response.companiesReviewed =
    typeof override?.companiesReviewed === 'number'
      ? override.companiesReviewed
      : Math.max(totalPipeline, baseline.companiesReviewed || 0);
  response.matchesFound =
    typeof override?.matchesFound === 'number' ? override.matchesFound : qualifiedMatches;

  response.pipelineStages = pipelineStages;
  return response;
}

export async function getDashboard(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const name = (req.query.name || 'default').trim() || 'default';

    let dashboard = await Dashboard.findOne({ user: userId, name });
    if (!dashboard) {
      dashboard = await Dashboard.create({ user: userId, name });
    }

    const summary = dashboard.toSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

export async function upsertDashboard(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const payload = { ...req.body };
    const name = (payload.name || 'default').trim() || 'default';
    const pipelineStages = normalizePipelineStages(payload.pipelineStages);

    const updateDoc = {
      name,
      thesis: payload.thesis ?? '',
      pipelineStages,
      aiSuggestions: Array.isArray(payload.aiSuggestions) ? payload.aiSuggestions : [],
    };

    const update = {
      activeDeals:
        typeof payload.activeDeals === 'number' ? Math.max(0, payload.activeDeals) : undefined,
      companiesReviewed:
        typeof payload.companiesReviewed === 'number' ? Math.max(0, payload.companiesReviewed) : undefined,
      matchesFound:
        typeof payload.matchesFound === 'number' ? Math.max(0, payload.matchesFound) : undefined,
    };

    if (payload.metadata) {
      updateDoc.metadata = {
        lastSyncedFrom: payload.metadata.lastSyncedFrom || '',
        lastSyncedAt: payload.metadata.lastSyncedAt || new Date(),
      };
    }

    if (updateDoc.metadata?.lastSyncedAt && !(updateDoc.metadata.lastSyncedAt instanceof Date)) {
      updateDoc.metadata.lastSyncedAt = new Date(updateDoc.metadata.lastSyncedAt);
    }

    if (update.activeDeals !== undefined) updateDoc.activeDeals = update.activeDeals;
    if (update.companiesReviewed !== undefined) updateDoc.companiesReviewed = update.companiesReviewed;
    if (update.matchesFound !== undefined) updateDoc.matchesFound = update.matchesFound;

    const dashboard = await Dashboard.findOneAndUpdate(
      { user: userId, name },
      {
        $set: {
          ...updateDoc,
        },
        $setOnInsert: { user: userId },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    const summary = dashboard.toSummary();
    res.json(summary);
  } catch (err) {
    if (err.code === 11000) {
      err.status = 400;
      err.message = 'Dashboard name already exists for this user';
    }
    next(err);
  }
}

function computeFromDeals(deals = []) {
  if (!Array.isArray(deals) || deals.length === 0) {
    return {
      pipelineStages: normalizePipelineStages(),
      activeDeals: 0,
      companiesReviewed: 0,
      matchesFound: 0,
    };
  }

  const normalizedDeals = deals.map((deal) => ({
    stage: (deal.stage || 'outreach').toLowerCase(),
    isMatch: Boolean(deal.isMatch) || ['ioi', 'loi'].includes((deal.stage || '').toLowerCase()),
    isActive: deal.isActive ?? !['closed', 'lost', 'archived'].includes((deal.stage || '').toLowerCase()),
  }));

  const DEFAULT_PIPELINE_STAGES = ['outreach', 'engaged', 'diligence', 'ioi', 'loi'];
  const stageCounts = DEFAULT_PIPELINE_STAGES.reduce((acc, stage) => {
    acc[stage] = 0;
    return acc;
  }, {});

  let activeDeals = 0;
  let matchesFound = 0;

  for (const deal of normalizedDeals) {
    if (stageCounts[deal.stage] === undefined) {
      stageCounts[deal.stage] = 0;
    }
    stageCounts[deal.stage] += 1;
    if (deal.isActive) activeDeals += 1;
    if (deal.isMatch) matchesFound += 1;
  }

  const pipelineStages = Object.entries(stageCounts).map(([stage, count]) => ({
    stage,
    count,
  }));

  return {
    pipelineStages,
    activeDeals,
    companiesReviewed: normalizedDeals.length,
    matchesFound,
  };
}

export async function syncDashboardFromDeals(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const { deals = [], metadata = {} } = req.body || {};
    const name = (req.body?.name || 'default').trim() || 'default';

    const computed = computeFromDeals(deals);

    const dashboard = await Dashboard.findOneAndUpdate(
      { user: userId, name },
      {
        $set: {
          name,
          thesis: req.body?.thesis ?? '',
          pipelineStages: computed.pipelineStages,
          aiSuggestions: Array.isArray(req.body?.aiSuggestions) ? req.body.aiSuggestions : [],
          activeDeals: computed.activeDeals,
          companiesReviewed: computed.companiesReviewed,
          matchesFound: computed.matchesFound,
          metadata: {
            lastSyncedFrom: metadata.lastSyncedFrom || 'deal-tracker',
            lastSyncedAt: metadata.lastSyncedAt ? new Date(metadata.lastSyncedAt) : new Date(),
          },
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    const summary = dashboard.toSummary();
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

export async function deleteDashboard(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const name = (req.query.name || 'default').trim() || 'default';
    const deleted = await Dashboard.findOneAndDelete({ user: userId, name });
    if (!deleted) {
      return res.status(404).json({ message: 'Dashboard not found' });
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function getDashboardSnapshot(req, res, next) {
  try {
    assertDBConnected();
    const userId = req.userId || req.params.userId;
    const name = (req.query.name || 'default').trim() || 'default';

    const dashboard = await Dashboard.findOne({ user: userId, name });
    if (!dashboard) {
      return res.status(404).json({ message: 'Dashboard not found' });
    }

    const summary = dashboard.toSummary();

    const [portfolioCount, topTargetCount, assetCount, deals] = await Promise.all([
      PortfolioAsset.countDocuments({ user: userId }).catch(() => 0),
      TopTarget.countDocuments({ user: userId }),
      Asset.countDocuments({ userId }),
      Deal.find({ user: userId }).catch(() => []),
    ]);

    // Count deals by stage
    const DEFAULT_PIPELINE_STAGES = ['outreach', 'engaged', 'diligence', 'ioi', 'loi'];
    const dealStageCounts = DEFAULT_PIPELINE_STAGES.reduce((acc, stage) => {
      acc[stage] = 0;
      return acc;
    }, {});

    for (const deal of deals) {
      const stage = deal.stage || 'outreach';
      if (dealStageCounts[stage] !== undefined) {
        dealStageCounts[stage] += 1;
      }
    }

    const dealPipelineStages = Object.entries(dealStageCounts).map(([stage, count]) => ({
      stage,
      count,
    }));

    const totalDeals = deals.length;
    // TODO: If we need to distinguish active vs inactive deals later, we can add logic here
    // to filter deals by status (e.g., exclude archived/closed deals) and create activeDealsCount
    // const activeDealsCount = totalDeals; // All deals are considered active
    const matchesFromDeals = dealStageCounts.ioi + dealStageCounts.loi; // IOI and LOI are matches

    // Use DB counts when stored values are 0 or missing (snapshot should reflect current state)
    // Prefer deal counts over other sources since deals are the primary pipeline data
    const computedActiveDeals = (typeof summary.activeDeals === 'number' && summary.activeDeals > 0) 
      ? summary.activeDeals 
      : totalDeals || topTargetCount;
    
    const computedCompaniesReviewed = (typeof summary.companiesReviewed === 'number' && summary.companiesReviewed > 0)
      ? Math.max(summary.companiesReviewed, totalDeals || portfolioCount + topTargetCount)
      : totalDeals || portfolioCount + topTargetCount;
    
    const computedMatchesFound = (typeof summary.matchesFound === 'number' && summary.matchesFound > 0)
      ? Math.max(summary.matchesFound, matchesFromDeals || Math.floor(assetCount / 2))
      : matchesFromDeals || Math.floor(assetCount / 2);

    // Use deal pipeline stages if we have deals, otherwise use stored stages
    const pipelineStagesToUse = totalDeals > 0 ? dealPipelineStages : summary.pipelineStages;

    const enriched = deriveStats({
      baseline: summary,
      pipelineStages: pipelineStagesToUse,
      override: {
        activeDeals: computedActiveDeals,
        companiesReviewed: computedCompaniesReviewed,
        matchesFound: computedMatchesFound,
      },
    });

    const metadata = {
      lastSyncedFrom: 'snapshot',
      lastSyncedAt: new Date(),
    };

    await Dashboard.updateOne(
      { _id: dashboard._id },
      {
        $set: {
          activeDeals: enriched.activeDeals,
          companiesReviewed: enriched.companiesReviewed,
          matchesFound: enriched.matchesFound,
          pipelineStages: enriched.pipelineStages || pipelineStagesToUse,
          metadata,
        },
      }
    );

    enriched.metadata = metadata;

    res.json(enriched);
  } catch (err) {
    next(err);
  }
}

