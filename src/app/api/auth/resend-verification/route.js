import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { createVerificationToken, requireAuth } from '@/lib/auth.js';
import { sendTransactionalEmail } from '@/lib/email.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'auth_resend_verify', limit: 5, windowMs: 60_000 });
    const authUser = await requireAuth(request);

    if (authUser.isVerified) {
      return fail('Your college email is already verified.', 400, 'ALREADY_VERIFIED');
    }

    await connectDB();
    const { token, tokenHash } = createVerificationToken();
    await User.findByIdAndUpdate(authUser._id, {
      verificationTokenHash: tokenHash,
      verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const emailResult = await sendTransactionalEmail({
      to: authUser.email,
      subject: 'CoRoute College Email Verification',
      text: `Verify your CoRoute account: ${appUrl}/verify-email?token=${token}`,
    });

    return ok({
      sent: true,
      ...(!emailResult.delivered && process.env.NODE_ENV !== 'production'
        ? { devVerificationToken: token }
        : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
