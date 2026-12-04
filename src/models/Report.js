import mongoose from 'mongoose';

const { Schema } = mongoose;

const reportSchema = new Schema(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetType: { type: String, enum: ['user', 'ride', 'message'], required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    targetRideId: { type: Schema.Types.ObjectId, ref: 'Ride', default: null },
    reasonCategory: {
      type: String,
      enum: ['safety', 'harassment', 'spam', 'no_show', 'misleading_info', 'other'],
      required: true,
    },
    description: { type: String, required: true, trim: true, maxlength: 800 },
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved', 'dismissed'],
      default: 'open',
    },
    resolutionNotes: { type: String, maxlength: 500, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ reporterId: 1, createdAt: -1 });

export default mongoose.models.Report || mongoose.model('Report', reportSchema);
