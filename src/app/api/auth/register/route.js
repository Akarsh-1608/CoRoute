import { connectDB } from '@/lib/db.js';
import { created, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { isCollegeEmail } from '@/lib/env.js';
import {
  attachSessionCookie,
  createVerificationToken,
  hashPassword,
  signSessionToken,
} from '@/lib/auth.js';
import { sendTransactionalEmail } from '@/lib/email.js';
import { registerSchema } from '@/lib/validators/auth.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'auth_register', limit: 15, windowMs: 60_000 });
    const body = await request.json();
    const input = registerSchema.parse(body);

    if (!isCollegeEmail(input.email)) {
      return fail(
        'Please register using an approved college email domain (e.g. .edu or .ac.in).',
        400,
        'INVALID_COLLEGE_EMAIL'
      );
    }

    await connectDB();

    const existing = await User.findOne({ email: input.email }).lean();
    if (existing) {
      return fail('An account with this college email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await hashPassword(input.password);
    const { token, tokenHash } = createVerificationToken();

    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'student',
      isVerified: false,
      verificationTokenHash: tokenHash,
      verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const verifyUrl = `${appUrl}/verify-email?token=${token}`;
    const emailResult = await sendTransactionalEmail({
      to: user.email,
      subject: 'Verify your CoRoute college email',
      text: `Welcome to CoRoute, ${user.name}! Verify your college email here: ${verifyUrl}`,
    });

    const sessionToken = await signSessionToken(user);
    const responseData = {
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified,
        accountStatus: user.accountStatus,
      },
      ...(!emailResult.delivered && process.env.NODE_ENV !== 'production'
        ? { devVerificationToken: token }
        : {}),
    };

    const response = created(responseData);
    return attachSessionCookie(response, sessionToken);
  } catch (err) {
    return handleApiError(err);
  }
}
