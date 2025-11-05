import mongoose from 'mongoose';

const portfolioAssetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    industry: { type: String, default: '' },
    entryDate: { type: String, default: '' },
    value: { type: Number, min: 0, default: 0 },
    stage: { type: String, default: '' },
  },
  { timestamps: true }
);

export default mongoose.models.PortfolioAsset || mongoose.model('PortfolioAsset', portfolioAssetSchema);


