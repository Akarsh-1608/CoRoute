import mongoose from 'mongoose';

const { Schema } = mongoose;

const groupMessageSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'RideGroup', required: true },
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    content: { type: String, required: true, trim: true, maxlength: 1000 },
    messageType: { type: String, enum: ['text', 'system'], default: 'text' },
    readBy: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User' },
        readAt: { type: Date, default: Date.now },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

groupMessageSchema.index({ groupId: 1, createdAt: -1 });

export default mongoose.models.GroupMessage || mongoose.model('GroupMessage', groupMessageSchema);
