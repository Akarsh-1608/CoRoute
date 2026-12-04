import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { getJwtSecretBytes } from './env.js';
import { connectDB } from './db.js';
import { AppError } from './apiResponse.js';
import User from '@/models/User.js';

export const SESSION_COOKIE_NAME = 'coroute_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

/**
 * Hashes a plaintext password using bcrypt (cost 12 in prod/dev, 8 in test for speed).
 */
export async function hashPassword(password) {
  const rounds = process.env.NODE_ENV === 'test' ? 8 : 12;
  return bcrypt.hash(password, rounds);
}

/**
 * Compares a plaintext password against a stored bcrypt hash.
 */
export async function verifyPassword(password, passwordHash) {
  if (!password || !passwordHash) return false;
  return bcrypt.compare(password, passwordHash);
}

/**
 * Generates a cryptographically secure random token and its SHA-256 hash.
 */
export function createVerificationToken(bytes = 32) {
  const token = crypto.randomBytes(bytes).toString('hex');
  const tokenHash = hashToken(token);
  return { token, tokenHash };
}

/**
 * Hashes an opaque token using SHA-256 before database storage.
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Signs an HMAC-SHA256 JWT session token.
 */
export async function signSessionToken(user) {
  const secret = getJwtSecretBytes();
  return new SignJWT({
    sub: String(user._id),
    role: user.role,
    isVerified: Boolean(user.isVerified),
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret);
}

/**
 * Verifies a JWT session token and returns its payload or null.
 */
export async function verifySessionToken(token) {
  try {
    if (!token) return null;
    const secret = getJwtSecretBytes();
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    return payload;
  } catch {
    return null;
  }
}

/**
 * Attaches the HTTP-only session cookie to a NextResponse.
 */
export function attachSessionCookie(response, token) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

/**
 * Clears the HTTP-only session cookie on a NextResponse.
 */
export function clearSessionCookie(response) {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

/**
 * Extracts raw session token from either a Request header/cookies or Next.js cookies() store.
 */
export async function extractSessionToken(request) {
  if (request?.cookies?.get) {
    const c = request.cookies.get(SESSION_COOKIE_NAME);
    if (c?.value) return c.value;
  }

  const cookieHeader = request?.headers?.get?.('cookie') || '';
  if (cookieHeader) {
    const match = cookieHeader
      .split(';')
      .map((p) => p.trim())
      .find((p) => p.startsWith(`${SESSION_COOKIE_NAME}=`));
    if (match) {
      return decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
    }
  }

  try {
    const store = await cookies();
    return store.get(SESSION_COOKIE_NAME)?.value || null;
  } catch {
    return null;
  }
}

/**
 * Resolves the current authenticated active user from the database, or returns null.
 */
export async function getOptionalUser(request) {
  const token = await extractSessionToken(request);
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload?.sub) return null;

  await connectDB();
  const user = await User.findById(payload.sub)
    .select('-passwordHash -verificationTokenHash -passwordResetTokenHash')
    .lean();

  if (!user || user.accountStatus !== 'active') {
    return null;
  }
  return user;
}

/**
 * Requires an authenticated active user; throws 401/403 otherwise.
 */
export async function requireAuth(request) {
  const token = await extractSessionToken(request);
  if (!token) {
    throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
  }

  const payload = await verifySessionToken(token);
  if (!payload?.sub) {
    throw new AppError('Invalid or expired session.', 401, 'INVALID_SESSION');
  }

  await connectDB();
  const user = await User.findById(payload.sub)
    .select('-passwordHash -verificationTokenHash -passwordResetTokenHash')
    .lean();

  if (!user) {
    throw new AppError('Account not found.', 401, 'UNAUTHORIZED');
  }

  if (user.accountStatus === 'suspended') {
    throw new AppError('Your account has been suspended by an administrator.', 403, 'ACCOUNT_SUSPENDED');
  }

  if (user.accountStatus === 'deactivated') {
    throw new AppError('Your account has been deactivated.', 403, 'ACCOUNT_DEACTIVATED');
  }

  return user;
}

/**
 * Requires an authenticated AND college-email-verified user.
 */
export async function requireVerified(request) {
  const user = await requireAuth(request);
  if (!user.isVerified) {
    throw new AppError(
      'College email verification is required for this action.',
      403,
      'VERIFICATION_REQUIRED'
    );
  }
  return user;
}

/**
 * Requires an authenticated administrator.
 */
export async function requireAdmin(request) {
  const user = await requireAuth(request);
  if (user.role !== 'admin') {
    throw new AppError('Administrator permissions are required.', 403, 'FORBIDDEN');
  }
  return user;
}

/**
 * Strips private user fields for safe public/ride/group serialization.
 */
export function toPublicUser(user) {
  if (!user) return null;
  return {
    id: String(user._id || user.id),
    name: user.name,
    profilePicture: user.profilePicture || '',
    isVerified: Boolean(user.isVerified),
    role: user.role,
    ratingAverage: Number(user.ratingAverage || 0),
    ratingCount: Number(user.ratingCount || 0),
    completedRidesCount: Number(user.completedRidesCount || 0),
    cancelledRidesCount: Number(user.cancelledRidesCount || 0),
    cancelledRequestsCount: Number(user.cancelledRequestsCount || 0),
    travelPreferences: user.travelPreferences || {},
  };
}
