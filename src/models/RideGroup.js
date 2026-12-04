import mongoose from 'mongoose';

const { Schema } = mongoose;

const memberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    seats: { type: Number, required: true, min: 1, default: 1 },
    role: { type: String, enum: ['host', 'member'], default: 'member' },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const inviteLinkSchema = new Schema(
  {
    tokenHash: { type: String, required: true },
    label: { type: String, trim: true, maxlength: 80, default: 'Group Invite' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    requireApproval: { type: Boolean, default: true },
    maxUses: { type: Number, default: 5, min: 1, max: 20 },
    usesCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

const rideGroupSchema = new Schema(
  {
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true, unique: true },
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: [memberSchema],
    confirmedRiderCount: { type: Number, required: true, default: 1, min: 1 },
    totalFare: { type: Number, required: true, min: 0, default: 0 },
    perPersonFare: { type: Number, required: true, min: 0, default: 0 },
    fareExplanation: { type: String, default: '' },
    coordinationDetails: {
      meetingSpotNotes: { type: String, maxlength: 400, default: '' },
      contactNote: { type: String, maxlength: 200, default: '' },
      departureNotes: { type: String, maxlength: 400, default: '' },
    },
    status: { type: String, enum: ['active', 'completed', 'cancelled'], default: 'active' },
    inviteLinks: [inviteLinkSchema],
  },
  { timestamps: true }
);

rideGroupSchema.index({ 'members.userId': 1 });
rideGroupSchema.index({ 'inviteLinks.tokenHash': 1 });

export default mongoose.models.RideGroup || mongoose.model('RideGroup', rideGroupSchema);
