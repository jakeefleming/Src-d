import mongoose from 'mongoose';

const assetSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true },
    industry: { type: String, default: 'Uncategorized', trim: true },
    entryDate: { type: Date, required: true },
    value: { type: Number, default: 0, min: 0 },
    stage: { type: String, default: 'New', trim: true },
  },
  { timestamps: true }
);

export default mongoose.models.Asset || mongoose.model('Asset', assetSchema);

