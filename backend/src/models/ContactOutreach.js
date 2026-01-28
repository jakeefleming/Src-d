import mongoose from 'mongoose';

const contactOutreachSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Target', required: true, index: true },
    contactId: { type: String, required: true },
    status: {
      type: String,
      enum: ['NO_CONTACT', 'DRAFTED', 'SENT', 'FOLLOW_UP_DUE', 'RESPONDED', 'MEETING_SCHEDULED', 'NOT_INTERESTED'],
      default: 'NO_CONTACT',
      index: true,
    },
    lastOutreachAt: { type: Date, default: null },
    nextFollowUpAt: { type: Date, default: null, index: true },
    lastResponseAt: { type: Date, default: null },
    // Draft fields
    draftSubject: { type: String, default: null },
    draftBody: { type: String, default: null },
    draftTone: { type: String, default: null },
    draftLength: { type: String, default: null },
    draftFormality: { type: String, default: null },
    draftCustomInstructions: { type: String, default: null },
    draftUpdatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

contactOutreachSchema.index({ userId: 1, companyId: 1, contactId: 1 }, { unique: true });

export default mongoose.models.ContactOutreach || mongoose.model('ContactOutreach', contactOutreachSchema);
