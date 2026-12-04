import Notification from '@/models/Notification.js';

/**
 * Creates a single persistent notification, optionally inside a Mongoose transaction session.
 */
export async function notifyUser(
  {
    userId,
    type,
    title,
    body,
    relatedRideId = null,
    relatedGroupId = null,
    relatedRequestId = null,
    dedupeKey = undefined,
  },
  session = null
) {
  const doc = {
    userId,
    type,
    title: String(title).slice(0, 140),
    body: String(body).slice(0, 400),
    relatedRideId,
    relatedGroupId,
    relatedRequestId,
    ...(dedupeKey ? { dedupeKey } : {}),
  };

  if (dedupeKey) {
    try {
      if (session) {
        await Notification.create([doc], { session });
      } else {
        await Notification.create(doc);
      }
      return true;
    } catch (err) {
      if (err?.code === 11000) return false;
      throw err;
    }
  }

  if (session) {
    await Notification.create([doc], { session });
  } else {
    await Notification.create(doc);
  }
  return true;
}

/**
 * Bulk-creates notifications inside an optional transaction session.
 */
export async function notifyMany(items, session = null) {
  if (!Array.isArray(items) || items.length === 0) return;
  const docs = items.map((item) => ({
    userId: item.userId,
    type: item.type,
    title: String(item.title).slice(0, 140),
    body: String(item.body).slice(0, 400),
    relatedRideId: item.relatedRideId || null,
    relatedGroupId: item.relatedGroupId || null,
    relatedRequestId: item.relatedRequestId || null,
  }));

  if (session) {
    await Notification.insertMany(docs, { session });
  } else {
    await Notification.insertMany(docs);
  }
}
