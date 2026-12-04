import { ok, created, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { requireAuth, toPublicUser } from '@/lib/auth.js';
import { requireGroupMember } from '@/lib/groupAccess.js';
import { broadcastGroupMessage } from '@/lib/realtime.js';
import { sendMessageSchema } from '@/lib/validators/booking.js';
import { notifyMany } from '@/services/notificationService.js';
import GroupMessage from '@/models/GroupMessage.js';

export async function GET(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    await requireGroupMember(groupId, user._id);

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '30', 10) || 30));

    const [total, rawMessages, unreadCount] = await Promise.all([
      GroupMessage.countDocuments({ groupId }),
      GroupMessage.find({ groupId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('senderId', 'name profilePicture isVerified role')
        .lean(),
      GroupMessage.countDocuments({
        groupId,
        senderId: { $ne: user._id },
        'readBy.userId': { $ne: user._id },
      }),
    ]);

    const messages = rawMessages.reverse().map((m) => ({
      id: String(m._id),
      groupId: String(m.groupId),
      content: m.content,
      messageType: m.messageType,
      createdAt: m.createdAt,
      sender: toPublicUser(m.senderId),
      isReadByMe: (m.readBy || []).some((r) => String(r.userId) === String(user._id)),
    }));

    return ok({
      messages,
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request, context) {
  try {
    enforceRateLimit(request, { key: 'group_chat_send', limit: 60, windowMs: 60_000 });
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    const { group } = await requireGroupMember(groupId, user._id);

    const body = await request.json();
    const input = sendMessageSchema.parse(body);

    const msg = await GroupMessage.create({
      groupId: group._id,
      rideId: group.rideId,
      senderId: user._id,
      content: input.content,
      messageType: 'text',
      readBy: [{ userId: user._id, readAt: new Date() }],
    });

    const payload = {
      id: String(msg._id),
      groupId: String(group._id),
      content: msg.content,
      messageType: msg.messageType,
      createdAt: msg.createdAt,
      sender: toPublicUser(user),
    };

    broadcastGroupMessage(group._id, payload);

    const recipientIds = (group.members || [])
      .map((m) => m.userId)
      .filter((uid) => String(uid) !== String(user._id));

    await notifyMany(
      recipientIds.map((uid) => ({
        userId: uid,
        type: 'new_group_message',
        title: `New message from ${user.name}`,
        body: input.content.slice(0, 120),
        relatedRideId: group.rideId,
        relatedGroupId: group._id,
      }))
    );

    return created({ message: payload });
  } catch (err) {
    return handleApiError(err);
  }
}
