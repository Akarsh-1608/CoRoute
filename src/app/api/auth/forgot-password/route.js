import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { createVerificationToken } from '@/lib/auth.js';
import { sendTransactionalEmail } from '@/lib/email.js';
import { forgotPasswordSchema } from '@/lib/validators/auth.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'auth_forgot', limit: 5, windowMs: 60_000 });
    const body = await request.json();
    const input = forgotPasswordSchema.parse(body);

    await connectDB();
    const user = await User.findOne({ email: input.email, accountStatus: 'active' });

    let devResetToken;
    if (user) {
      const { token, tokenHash } = createVerificationToken();
      user.passwordResetTokenHash = tokenHash;
      user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      const emailResult = await sendTransactionalEmail({
        to: user.email,
        subject: 'CoRoute Password Reset',
        text: `Reset your CoRoute password: ${appUrl}/forgot-password?token=${token}`,
      });
      if (!emailResult.delivered && process.env.NODE_ENV !== 'production') {
        devResetToken = token;
      }
    }

    return ok({
      message: 'If an active account exists for that email, a reset link has been sent.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
