import { connectDB } from './db.js';
import { AppError } from './apiResponse.js';
import RideGroup from '@/models/RideGroup.js';

/**
 * Verifies that `userId` is either the ride host or a confirmed member of `groupId`.
 * Pending applicants and unrelated users are strictly rejected with 403.
 */
export async function requireGroupMember(groupId, userId) {
  await connectDB();
  const group = await RideGroup.findById(groupId);
  if (!group) {
    throw new AppError('Ride group not found.', 404, 'GROUP_NOT_FOUND');
  }

  const uid = String(userId);
  const isHost = String(group.hostId) === uid;
  const isMember = (group.members || []).some((m) => String(m.userId) === uid);

  if (!isHost && !isMember) {
    throw new AppError(
      'Access restricted to confirmed members of this ride group.',
      403,
      'GROUP_ACCESS_DENIED'
    );
  }

  return { group, isHost };
}
