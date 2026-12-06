import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import { isCollegeEmail } from '@/lib/env.js';
import { POST as registerRoute } from '@/app/api/auth/register/route.js';
import { POST as verifyEmailRoute } from '@/app/api/auth/verify-email/route.js';
import { POST as loginRoute } from '@/app/api/auth/login/route.js';

function jsonReq(url, body) {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Auth: ALLOWED_COLLEGE_DOMAINS & Email Validation', () => {
  const originalDomains = process.env.ALLOWED_COLLEGE_DOMAINS;

  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
  });

  afterEach(() => {
    if (originalDomains === undefined) {
      delete process.env.ALLOWED_COLLEGE_DOMAINS;
    } else {
      process.env.ALLOWED_COLLEGE_DOMAINS = originalDomains;
    }
  });

  it('allows any syntactically valid email domain when ALLOWED_COLLEGE_DOMAINS is empty or undefined', () => {
    process.env.ALLOWED_COLLEGE_DOMAINS = '';
    expect(isCollegeEmail('alex@gmail.com')).toBe(true);
    expect(isCollegeEmail('user@outlook.com')).toBe(true);
    expect(isCollegeEmail('student@mit.edu')).toBe(true);
    expect(isCollegeEmail('bad-email')).toBe(false);
    expect(isCollegeEmail('user@localhost')).toBe(false);

    delete process.env.ALLOWED_COLLEGE_DOMAINS;
    expect(isCollegeEmail('priya@yahoo.co.in')).toBe(true);
    expect(isCollegeEmail('invalid@.com')).toBe(false);
  });

  it('enforces comma-separated domains cleanly when ALLOWED_COLLEGE_DOMAINS is set', () => {
    process.env.ALLOWED_COLLEGE_DOMAINS = '.edu, .ac.in';
    expect(isCollegeEmail('a@stanford.edu')).toBe(true);
    expect(isCollegeEmail('b@iitkgp.ac.in')).toBe(true);
    expect(isCollegeEmail('c@gmail.com')).toBe(false);

    process.env.ALLOWED_COLLEGE_DOMAINS = 'campus.edu, gmail.com';
    expect(isCollegeEmail('a@campus.edu')).toBe(true);
    expect(isCollegeEmail('b@cs.campus.edu')).toBe(true);
    expect(isCollegeEmail('c@gmail.com')).toBe(true);
    expect(isCollegeEmail('d@notcampus.edu')).toBe(false);
  });

  it('registers, verifies, and logs in with gmail.com when ALLOWED_COLLEGE_DOMAINS is empty, while rejecting invalid emails', async () => {
    process.env.ALLOWED_COLLEGE_DOMAINS = '';

    // Invalid email syntax rejected
    const badRes = await registerRoute(
      jsonReq('http://localhost/api/auth/register', {
        name: 'Bad Email',
        email: 'not-an-email',
        password: 'StrongPassword123',
      })
    );
    expect(badRes.status).toBe(400);

    // Valid gmail.com signup succeeds
    const regRes = await registerRoute(
      jsonReq('http://localhost/api/auth/register', {
        name: 'Gmail User',
        email: 'coroute.user@gmail.com',
        password: 'StrongPassword123',
      })
    );
    expect(regRes.status).toBe(201);
    const regJson = await regRes.json();
    expect(regJson.data.user.email).toBe('coroute.user@gmail.com');

    const verRes = await verifyEmailRoute(
      jsonReq('http://localhost/api/auth/verify-email', {
        token: regJson.data.devVerificationToken,
      })
    );
    expect(verRes.status).toBe(200);

    const loginRes = await loginRoute(
      jsonReq('http://localhost/api/auth/login', {
        email: 'coroute.user@gmail.com',
        password: 'StrongPassword123',
      })
    );
    expect(loginRes.status).toBe(200);

    // Now restrict domains and verify non-matching domain is rejected
    process.env.ALLOWED_COLLEGE_DOMAINS = '.edu,.ac.in';
    const blockedRes = await registerRoute(
      jsonReq('http://localhost/api/auth/register', {
        name: 'Blocked Gmail',
        email: 'another@gmail.com',
        password: 'StrongPassword123',
      })
    );
    expect(blockedRes.status).toBe(400);
  });
});
