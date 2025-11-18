import mongoose from 'mongoose';

const uploadSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    originalFileName: { type: String, default: '' },
    fileContent: { type: String, default: '' },
    contentType: { type: String, default: 'text/csv' },
    size: { type: Number, min: 0, default: 0 },
    rowCount: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: ['uploaded', 'processing', 'done'], default: 'uploaded', index: true },
    processingResults: { type: mongoose.Schema.Types.Mixed, default: null }, // Store JSON results
  },
  { timestamps: true }
);

export default mongoose.models.Upload || mongoose.model('Upload', uploadSchema);


