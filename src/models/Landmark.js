import mongoose from 'mongoose';

const { Schema } = mongoose;

export function normalizeLandmarkText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const landmarkSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 140 },
    normalizedName: { type: String, required: true, trim: true, lowercase: true },
    category: {
      type: String,
      enum: [
        'campus_gate',
        'campus_building',
        'hostel',
        'airport',
        'railway_station',
        'bus_terminal',
        'city_hub',
        'other',
      ],
      required: true,
    },
    isCampusPickup: { type: Boolean, default: false },
    approvalStatus: {
      type: String,
      enum: ['approved', 'pending', 'rejected'],
      default: 'approved',
    },
    isDestination: { type: Boolean, default: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    aliases: [{ type: String, trim: true }],
    normalizedAliases: [{ type: String, trim: true, lowercase: true }],
    googlePlaceId: { type: String, trim: true, default: undefined },
    source: {
      type: String,
      enum: ['seeded', 'admin', 'google_places', 'user_destination'],
      default: 'admin',
    },
    address: { type: String, maxlength: 240, default: '' },
    description: { type: String, maxlength: 400, default: '' },
    isActive: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

landmarkSchema.pre('validate', function syncNormalizedAndGeo(next) {
  if (this.name) {
    this.normalizedName = normalizeLandmarkText(this.name);
  }
  if (Array.isArray(this.aliases)) {
    this.normalizedAliases = this.aliases
      .map((a) => normalizeLandmarkText(a))
      .filter(Boolean);
  }
  if (typeof this.longitude === 'number' && typeof this.latitude === 'number') {
    this.location = {
      type: 'Point',
      coordinates: [this.longitude, this.latitude],
    };
  }
  next();
});

landmarkSchema.index({ location: '2dsphere' });
landmarkSchema.index({ normalizedName: 1 });
landmarkSchema.index({ normalizedAliases: 1 });
landmarkSchema.index({ googlePlaceId: 1 }, { unique: true, sparse: true });
landmarkSchema.index({ isCampusPickup: 1, approvalStatus: 1, isActive: 1 });
landmarkSchema.index({ isDestination: 1, isActive: 1 });

export default mongoose.models.Landmark || mongoose.model('Landmark', landmarkSchema);
