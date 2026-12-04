import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { clearSessionCookie, requireAuth } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    const authUser = await requireAuth(request);
    await connectDB();

    await User.findByIdAndUpdate(authUser._id, {
      $set: { accountStatus: 'deactivated' },
    });

    await recordAuditLog({
      actorId: authUser._id,
      actorRole: authUser.role,
      action: 'USER_DEACTIVATED',
      entityType: 'User',
      entityId: String(authUser._id),
      metadata: { selfService: true },
    });

    const response = ok({ deactivated: true });
    return clearSessionCookie(response);
  } catch (err) {
    return handleApiError(err);
  }
}
