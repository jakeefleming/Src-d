import mongoose from 'mongoose';

const targetSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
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
  },
  { timestamps: true }
);

// Index for finding targets in pipeline
targetSchema.index({ userId: 1, stage: 1 });
// Index for finding targets not in pipeline (for Top Targets page)
targetSchema.index({ userId: 1, stage: null });

export default mongoose.models.Target || mongoose.model('Target', targetSchema);

