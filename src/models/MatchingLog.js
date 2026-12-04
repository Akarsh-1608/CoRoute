import mongoose from 'mongoose';

const { Schema } = mongoose;

const matchingLogSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    query: { type: String, required: true, trim: true },
    normalizedQuery: { type: String, required: true, trim: true },
    usedAi: { type: Boolean, default: false },
    needsConfirmation: { type: Boolean, default: false },
    exactCandidates: [{ type: Schema.Types.Mixed }],
    aiCandidates: [{ type: Schema.Types.Mixed }],
    acceptedLandmarkId: { type: Schema.Types.ObjectId, ref: 'Landmark', default: null },
    executionTimeMs: { type: Number, default: 0 },
    topRideScores: [{ type: Schema.Types.Mixed }],
  },
  { timestamps: true }
);

matchingLogSchema.index({ createdAt: -1 });

export default mongoose.models.MatchingLog || mongoose.model('MatchingLog', matchingLogSchema);
