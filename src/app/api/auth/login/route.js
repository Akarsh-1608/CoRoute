import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { attachSessionCookie, signSessionToken, verifyPassword } from '@/lib/auth.js';
import { loginSchema } from '@/lib/validators/auth.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'auth_login', limit: 20, windowMs: 60_000 });
    const body = await request.json();
    const input = loginSchema.parse(body);

    await connectDB();
    const user = await User.findOne({ email: input.email }).select('+passwordHash');

    if (!user) {
      return fail('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const passwordOk = await verifyPassword(input.password, user.passwordHash);
    if (!passwordOk) {
      return fail('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (user.accountStatus === 'suspended') {
      return fail('Your account has been suspended. Contact campus support.', 403, 'ACCOUNT_SUSPENDED');
    }

    if (user.accountStatus === 'deactivated') {
      return fail('Your account is deactivated.', 403, 'ACCOUNT_DEACTIVATED');
    }

    const token = await signSessionToken(user);
    const response = ok({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: Boolean(user.isVerified),
        accountStatus: user.accountStatus,
        profilePicture: user.profilePicture || '',
      },
    });
    return attachSessionCookie(response, token);
  } catch (err) {
    return handleApiError(err);
  }
}
