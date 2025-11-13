import mongoose from 'mongoose';

const suggestionSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true },
    summary: { type: String, trim: true, default: '' },
    confidence: { type: Number, min: 0, max: 1, default: 0 },
    link: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const pipelineStageSchema = new mongoose.Schema(
  {
    stage: { type: String, required: true, trim: true },
    count: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const dashboardSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, trim: true, default: 'default' },
    thesis: { type: String, trim: true, default: '' },
    activeDeals: { type: Number, min: 0, default: 0 },
    companiesReviewed: { type: Number, min: 0, default: 0 },
    matchesFound: { type: Number, min: 0, default: 0 },
    pipelineStages: {
      type: [pipelineStageSchema],
      default: undefined,
    },
    aiSuggestions: {
      type: [suggestionSchema],
      default: [],
    },
    metadata: {
      lastSyncedFrom: { type: String, trim: true, default: '' },
      lastSyncedAt: { type: Date },
    },
  },
  { timestamps: true }
);

dashboardSchema.index({ user: 1, name: 1 }, { unique: true });

dashboardSchema.methods.ensureDefaults = function() {
  const DEFAULT_PIPELINE_STAGES = ['outreach', 'engaged', 'diligence', 'ioi', 'loi'];
  if (!Array.isArray(this.pipelineStages) || this.pipelineStages.length === 0) {
    this.pipelineStages = DEFAULT_PIPELINE_STAGES.map((stage) => ({ stage, count: 0 }));
  } else {
    const stageMap = new Map(this.pipelineStages.map((item) => [item.stage, item.count ?? 0]));
    this.pipelineStages = DEFAULT_PIPELINE_STAGES.map((stage) => ({
      stage,
      count: Math.max(0, Number(stageMap.get(stage) ?? 0)),
    }));
  }
};

dashboardSchema.methods.toSummary = function() {
  this.ensureDefaults();
  const stageTotals = Array.isArray(this.pipelineStages)
    ? this.pipelineStages.reduce((acc, stage) => acc + (stage.count || 0), 0)
    : 0;
  const matches = Array.isArray(this.pipelineStages)
    ? this.pipelineStages
        .filter((stage) => ['ioi', 'loi'].includes(stage.stage))
        .reduce((acc, stage) => acc + (stage.count || 0), 0)
    : 0;

  return {
    id: this._id,
    user: this.user,
    name: this.name,
    thesis: this.thesis,
    pipelineStages: this.pipelineStages,
    activeDeals: typeof this.activeDeals === 'number' ? this.activeDeals : stageTotals,
    companiesReviewed:
      typeof this.companiesReviewed === 'number'
        ? this.companiesReviewed
        : Math.max(stageTotals, 0),
    matchesFound: typeof this.matchesFound === 'number' ? this.matchesFound : matches,
    aiSuggestions: this.aiSuggestions,
    metadata: this.metadata,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export default mongoose.models.Dashboard || mongoose.model('Dashboard', dashboardSchema);

