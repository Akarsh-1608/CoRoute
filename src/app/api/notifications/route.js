import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { dispatchUpcomingRideReminders } from '@/services/reminderService.js';
import Notification from '@/models/Notification.js';

export async function GET(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();

    // Piggyback an idempotent reminder check for imminent departures (next 120 min)
    await dispatchUpcomingRideReminders(120).catch(() => null);

    const { searchParams } = new URL(request.url);
    const unreadOnly = searchParams.get('unreadOnly') === 'true';
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '25', 10) || 25));

    const filter = { userId: user._id };
    if (unreadOnly) filter.isRead = false;

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({ userId: user._id, isRead: false }),
    ]);

    return ok({
      notifications: notifications.map((n) => ({ ...n, id: String(n._id) })),
      unreadCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request) {
  try {
    const user = await requireAuth(request);
    const body = await request.json().catch(() => ({}));
    await connectDB();

    const now = new Date();
    if (body?.notificationId) {
      await Notification.updateOne(
        { _id: body.notificationId, userId: user._id },
        { $set: { isRead: true, readAt: now } }
      );
    } else {
      await Notification.updateMany(
        { userId: user._id, isRead: false },
        { $set: { isRead: true, readAt: now } }
      );
    }

    const unreadCount = await Notification.countDocuments({ userId: user._id, isRead: false });
    return ok({ unreadCount });
  } catch (err) {
    return handleApiError(err);
  }
}
