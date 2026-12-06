import mongoose from 'mongoose';

const { Schema } = mongoose;

const rideSchema = new Schema(
  {
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    pickupLandmarkId: { type: Schema.Types.ObjectId, ref: 'Landmark', required: true },
    destinationLandmarkId: { type: Schema.Types.ObjectId, ref: 'Landmark', default: null },
    destinationName: { type: String, trim: true, maxlength: 160, default: '' },
    destinationAddress: { type: String, trim: true, maxlength: 240, default: '' },
    destinationLatitude: { type: Number, min: -90, max: 90, default: null },
    destinationLongitude: { type: Number, min: -180, max: 180, default: null },
    destinationPlaceId: { type: String, trim: true, maxlength: 240, default: null },
    destinationCoordinates: {
      latitude: { type: Number, min: -90, max: 90, default: null },
      longitude: { type: Number, min: -180, max: 180, default: null },
    },
    destinationSource: {
      type: String,
      enum: ['landmark', 'google_places', 'osm_nominatim', 'map_pin', 'geocoded', 'custom'],
      default: 'landmark',
    },
    destinationAliasesSnapshot: [{ type: String }],
    departureDate: { type: String, required: true },
    departureTime: { type: String, required: true },
    departureWindowStart: { type: Date, required: true },
    departureWindowEnd: { type: Date, required: true },
    totalSeats: { type: Number, required: true, min: 1, max: 8 },
    availableSeats: { type: Number, required: true, min: 0, max: 8 },
    totalEstimatedFare: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', maxlength: 8 },
    vehicleInfo: {
      makeModel: { type: String, trim: true, maxlength: 80, default: '' },
      color: { type: String, trim: true, maxlength: 40, default: '' },
      plateMasked: { type: String, trim: true, maxlength: 24, default: '' },
      vehicleType: {
        type: String,
        enum: ['sedan', 'hatchback', 'suv', 'cab', 'auto', 'other'],
        default: 'cab',
      },
    },
    notes: { type: String, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['open', 'full', 'in_progress', 'completed', 'cancelled'],
      default: 'open',
    },
    cancellationReason: { type: String, maxlength: 300, default: '' },
    cancelledAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

rideSchema.index({ status: 1, departureWindowStart: 1 });
rideSchema.index({ destinationLandmarkId: 1, status: 1 });
rideSchema.index({ pickupLandmarkId: 1, status: 1 });
rideSchema.index({ hostId: 1, createdAt: -1 });

export default mongoose.models.Ride || mongoose.model('Ride', rideSchema);
