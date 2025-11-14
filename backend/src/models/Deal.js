import mongoose from 'mongoose';

const dealSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    company: { type: String, required: true, trim: true },
    stage: {
      type: String,
      required: true,
      enum: ['outreach', 'engaged', 'diligence', 'ioi', 'loi'],
      default: 'outreach',
      index: true,
    },
    description: { type: String, default: '', trim: true },
    lastContacted: { type: Date },
  },
  { timestamps: true }
);

export default mongoose.models.Deal || mongoose.model('Deal', dealSchema);

