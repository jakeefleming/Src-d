import mongoose from 'mongoose';

const topTargetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    industry: { type: String, default: '' },
    location: { type: String, default: '' },
    headcount: { type: Number, min: 0, default: 0 },
    score: { type: Number, min: 0, max: 100, default: 0 },
    description: { type: String, default: '' },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.models.TopTarget || mongoose.model('TopTarget', topTargetSchema);

