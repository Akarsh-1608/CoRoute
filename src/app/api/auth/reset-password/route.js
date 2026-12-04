import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { hashPassword, hashToken } from '@/lib/auth.js';
import { resetPasswordSchema } from '@/lib/validators/auth.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'auth_reset', limit: 10, windowMs: 60_000 });
    const body = await request.json();
    const input = resetPasswordSchema.parse(body);

    await connectDB();
    const tokenHash = hashToken(input.token);

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    }).select('+passwordResetTokenHash');

    if (!user) {
      return fail('Invalid or expired password reset token.', 400, 'INVALID_RESET_TOKEN');
    }

    user.passwordHash = await hashPassword(input.password);
    user.passwordResetTokenHash = null;
    user.passwordResetExpiresAt = null;
    await user.save();

    return ok({ reset: true });
  } catch (err) {
    return handleApiError(err);
  }
}
