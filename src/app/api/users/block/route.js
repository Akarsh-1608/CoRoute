import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { blockUserSchema } from '@/lib/validators/auth.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    const authUser = await requireAuth(request);
    const body = await request.json();
    const input = blockUserSchema.parse(body);

    if (String(authUser._id) === input.targetUserId) {
      return fail('You cannot block yourself.', 400, 'INVALID_TARGET');
    }

    await connectDB();
    const update =
      input.action === 'unblock'
        ? { $pull: { blockedUsers: input.targetUserId } }
        : { $addToSet: { blockedUsers: input.targetUserId } };

    const updated = await User.findByIdAndUpdate(authUser._id, update, { new: true })
      .select('blockedUsers')
      .lean();

    return ok({ blockedUsers: updated?.blockedUsers || [] });
  } catch (err) {
    return handleApiError(err);
  }
}
