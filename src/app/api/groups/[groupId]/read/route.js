import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { requireGroupMember } from '@/lib/groupAccess.js';
import GroupMessage from '@/models/GroupMessage.js';

export async function POST(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    await requireGroupMember(groupId, user._id);

    await GroupMessage.updateMany(
      {
        groupId,
        'readBy.userId': { $ne: user._id },
      },
      {
        $push: { readBy: { userId: user._id, readAt: new Date() } },
      }
    );

    return ok({ markedRead: true });
  } catch (err) {
    return handleApiError(err);
  }
}
