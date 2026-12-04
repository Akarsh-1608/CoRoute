import mongoose from 'mongoose';

const { Schema } = mongoose;

const ratingSchema = new Schema(
  {
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true },
    raterId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rateeId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    roleRated: { type: String, enum: ['host', 'passenger'], required: true },
    score: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, maxlength: 400, default: '' },
  },
  { timestamps: true }
);

ratingSchema.index({ rideId: 1, raterId: 1, rateeId: 1 }, { unique: true });
ratingSchema.index({ rateeId: 1, createdAt: -1 });

export default mongoose.models.Rating || mongoose.model('Rating', ratingSchema);
