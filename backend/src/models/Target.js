import mongoose from 'mongoose';

const targetSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    uploadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Upload', default: null, index: true },
    name: { type: String, required: true, trim: true },
    industry: { type: String, default: '', trim: true },
    location: { type: String, default: '', trim: true },
    headcount: { type: Number, min: 0, default: 0 },
    score: { type: Number, min: 0, max: 100, default: 0 },
    description: { type: String, default: '', trim: true },
    featured: { type: Boolean, default: false },
    // Pipeline stage: null/undefined means not in pipeline (just a target)
    // 'outreach', 'engaged', 'diligence', 'ioi', 'loi' means in pipeline
    stage: {
      type: String,
      enum: ['outreach', 'engaged', 'diligence', 'ioi', 'loi'],
      default: null,
      index: true,
    },
    lastContacted: { type: Date },
    // Scraped/enriched data from web crawling
    website: { type: String, default: '', trim: true },
    revenue: { type: String, default: '', trim: true },
    ebitda: { type: String, default: '', trim: true }, // EBITDA ($M) or estimated EBITDA for thesis comparison
    scrapedData: { type: mongoose.Schema.Types.Mixed, default: null }, // Store full scraped data object
  },
  { timestamps: true }
);

// Index for finding targets in pipeline
targetSchema.index({ userId: 1, stage: 1 });
// Index for finding targets not in pipeline (for Top Targets page)
targetSchema.index({ userId: 1, stage: null });
// Index for finding targets by upload
targetSchema.index({ userId: 1, uploadId: 1 });

export default mongoose.models.Target || mongoose.model('Target', targetSchema);

