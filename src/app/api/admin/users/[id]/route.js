import mongoose from 'mongoose';
import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import { adminUserActionSchema } from '@/lib/validators/booking.js';
import User from '@/models/User.js';

export async function PATCH(request, context) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail('Invalid user ID.', 400, 'INVALID_ID');
    }

    const body = await request.json();
    const input = adminUserActionSchema.parse(body);

    if (String(admin._id) === id && input.action === 'suspend') {
      return fail('You cannot suspend your own administrator account.', 400, 'CANNOT_SUSPEND_SELF');
    }
    if (String(admin._id) === id && input.action === 'unverify') {
      return fail(
        'You cannot revoke email verification on your own administrator account.',
        400,
        'CANNOT_UNVERIFY_SELF'
      );
    }

    await connectDB();
    const existing = await User.findById(id).select('isVerified verifiedAt accountStatus role').lean();
    if (!existing) {
      return fail('User not found.', 404, 'USER_NOT_FOUND');
    }

    const update = {};
    if (input.action === 'suspend') update.accountStatus = 'suspended';
    if (input.action === 'activate') update.accountStatus = 'active';
    if (input.action === 'verify') {
      update.isVerified = true;
      update.verifiedAt = new Date();
      update.verificationTokenHash = null;
      update.verificationExpiresAt = null;
    }
    if (input.action === 'unverify') {
      update.isVerified = false;
      update.verifiedAt = null;
      update.verificationTokenHash = null;
      update.verificationExpiresAt = null;
    }

    const updated = await User.findByIdAndUpdate(id, { $set: update }, { new: true })
      .select(
        'name email role accountStatus isVerified verifiedAt ratingAverage ratingCount completedRidesCount cancelledRidesCount createdAt'
      )
      .lean();

    if (!updated) {
      return fail('User not found.', 404, 'USER_NOT_FOUND');
    }

    await recordAuditLog({
      actorId: admin._id,
      actorRole: admin.role,
      action: `ADMIN_USER_${input.action.toUpperCase()}`,
      entityType: 'User',
      entityId: String(updated._id),
      metadata: {
        reason: input.reason || '',
        previousIsVerified: Boolean(existing.isVerified),
        isVerified: Boolean(updated.isVerified),
      },
    });

    return ok({ user: { ...updated, id: String(updated._id) } });
  } catch (err) {
    return handleApiError(err);
  }
}
