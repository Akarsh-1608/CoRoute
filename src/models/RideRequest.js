import mongoose from 'mongoose';

const { Schema } = mongoose;

const rideRequestSchema = new Schema(
  {
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true },
    passengerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    seatsRequested: { type: Number, required: true, default: 1, min: 1, max: 6 },
    pickupLandmarkId: { type: Schema.Types.ObjectId, ref: 'Landmark', default: null },
    message: { type: String, maxlength: 300, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'declined', 'cancelled', 'waitlisted'],
      default: 'pending',
    },
    waitlistPosition: { type: Number, default: null },
    seatOfferedAt: { type: Date, default: null },
    seatOfferExpiresAt: { type: Date, default: null },
    matchSnapshot: {
      destinationScore: { type: Number, default: null },
      timeScore: { type: Number, default: null },
      pickupScore: { type: Number, default: null },
      finalScore: { type: Number, default: null },
      explanation: { type: String, default: '' },
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Prevent duplicate active requests (pending, approved, or waitlisted) per ride/passenger
rideRequestSchema.index(
  { rideId: 1, passengerId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ['pending', 'approved', 'waitlisted'] },
    },
  }
);
rideRequestSchema.index({ rideId: 1, status: 1, waitlistPosition: 1 });
rideRequestSchema.index({ passengerId: 1, createdAt: -1 });

export default mongoose.models.RideRequest || mongoose.model('RideRequest', rideRequestSchema);
