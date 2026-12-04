import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import {
  attachSessionCookie,
  hashToken,
  signSessionToken,
} from '@/lib/auth.js';
import { verifyEmailSchema } from '@/lib/validators/auth.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'auth_verify', limit: 20, windowMs: 60_000 });
    const body = await request.json();
    const input = verifyEmailSchema.parse(body);

    if (!input.token) {
      return fail('Verification token is required.', 400, 'MISSING_TOKEN');
    }

    await connectDB();
    const tokenHash = hashToken(input.token);

    const user = await User.findOne({
      verificationTokenHash: tokenHash,
      verificationExpiresAt: { $gt: new Date() },
    }).select('+verificationTokenHash');

    if (!user) {
      return fail('Invalid or expired verification link.', 400, 'INVALID_TOKEN');
    }

    user.isVerified = true;
    user.verifiedAt = new Date();
    user.verificationTokenHash = null;
    user.verificationExpiresAt = null;
    await user.save();

    const sessionToken = await signSessionToken(user);
    const response = ok({
      verified: true,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: true,
      },
    });
    return attachSessionCookie(response, sessionToken);
  } catch (err) {
    return handleApiError(err);
  }
}
