import mongoose from 'mongoose';

const { Schema } = mongoose;

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: [
        'ride_request_received',
        'request_approved',
        'request_declined',
        'ride_updated',
        'ride_cancelled',
        'waitlist_promoted',
        'waitlist_position_changed',
        'new_group_message',
        'ride_reminder',
        'system',
      ],
      required: true,
    },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, required: true, maxlength: 400 },
    relatedRideId: { type: Schema.Types.ObjectId, ref: 'Ride', default: null },
    relatedGroupId: { type: Schema.Types.ObjectId, ref: 'RideGroup', default: null },
    relatedRequestId: { type: Schema.Types.ObjectId, ref: 'RideRequest', default: null },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    dedupeKey: { type: String, default: undefined },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });

export default mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
