import mongoose from 'mongoose';

const { Schema } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['student', 'admin'], default: 'student' },
    accountStatus: {
      type: String,
      enum: ['active', 'suspended', 'deactivated'],
      default: 'active',
    },
    isVerified: { type: Boolean, default: false },
    verifiedAt: { type: Date, default: null },
    verificationTokenHash: { type: String, select: false, default: null },
    verificationExpiresAt: { type: Date, default: null },
    passwordResetTokenHash: { type: String, select: false, default: null },
    passwordResetExpiresAt: { type: Date, default: null },
    profilePicture: { type: String, default: '' },
    preferredPickups: [{ type: Schema.Types.ObjectId, ref: 'Landmark' }],
    preferredDestinations: [{ type: Schema.Types.ObjectId, ref: 'Landmark' }],
    travelPreferences: {
      quietRide: { type: Boolean, default: false },
      luggageFlexible: { type: Boolean, default: true },
      genderPreference: { type: String, enum: ['any', 'same_gender'], default: 'any' },
      notes: { type: String, maxlength: 250, default: '' },
    },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    completedRidesCount: { type: Number, default: 0, min: 0 },
    cancelledRidesCount: { type: Number, default: 0, min: 0 },
    cancelledRequestsCount: { type: Number, default: 0, min: 0 },
    blockedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    recentRideIds: [{ type: Schema.Types.ObjectId, ref: 'Ride' }],
    searchHistory: [
      {
        query: { type: String, trim: true },
        landmarkId: { type: Schema.Types.ObjectId, ref: 'Landmark', default: null },
        searchedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

userSchema.index({ role: 1, accountStatus: 1 });

export default mongoose.models.User || mongoose.model('User', userSchema);
