import mongoose from 'mongoose';

const outreachEventSchema = new mongoose.Schema(
  {
    contactOutreachId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ContactOutreach',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['SENT', 'FOLLOW_UP_DRAFTED', 'FOLLOW_UP_SENT', 'RESPONSE_LOGGED', 'MEETING_SCHEDULED', 'NOTE'],
      required: true,
    },
    timestamp: { type: Date, default: Date.now, required: true },
    subject: { type: String, default: '' },
    body: { type: String, default: '' },
    responseType: {
      type: String,
      enum: ['INTERESTED', 'NOT_NOW', 'NOT_INTERESTED', 'ASKED_FOR_INFO', 'OTHER'],
      default: null,
    },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

outreachEventSchema.index({ contactOutreachId: 1, timestamp: -1 });

export default mongoose.models.OutreachEvent || mongoose.model('OutreachEvent', outreachEventSchema);
