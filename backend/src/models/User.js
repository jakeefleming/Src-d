import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    companyName: { type: String, default: '' },
    companyHeadcount: { type: Number, min: 0 },
    totalCapital: { type: String, default: '' }, // store as string with M suffix for now
    location: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    companyWebsite: { type: String, default: '' },
    dealSizeMin: { type: String, default: '' },
    dealSizeMax: { type: String, default: '' },
    stageOfFocus: { type: String, default: '' },
    holdingPeriod: { type: String, default: '' },
    industries: [{ type: String }],
    currentAssets: [{ type: String }],
    recentExits: [{ type: String }],
  },
  { timestamps: true }
);

export default mongoose.models.User || mongoose.model('User', userSchema);


