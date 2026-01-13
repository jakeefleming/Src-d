import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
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
    resetPasswordToken: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
  },
  { timestamps: true }
);

// Hash password before saving
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// Method to compare password
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// Remove password from JSON output
userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

export default mongoose.models.User || mongoose.model('User', userSchema);


