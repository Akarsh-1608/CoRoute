import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { sendTransactionalEmail } from '@/lib/email.js';

describe('Unit: sendTransactionalEmail Resend error logging & fallback', () => {
  const origKey = process.env.RESEND_API_KEY;
  const origFrom = process.env.EMAIL_FROM;

  beforeEach(() => {
    process.env.RESEND_API_KEY = 're_test_secret_1234567890';
    process.env.EMAIL_FROM = 'CoRoute <onboarding@resend.dev>';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (origKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = origKey;

    if (origFrom === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = origFrom;
  });

  it('logs HTTP status and safe message when Resend rejects delivery, keeping fallback', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 403,
      statusText: 'Forbidden',
      text: async () =>
        JSON.stringify({
          statusCode: 403,
          name: 'validation_error',
          message: 'The coroute.local domain is not verified.',
        }),
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});

    const result = await sendTransactionalEmail({
      to: 'student@example.com',
      subject: 'Verify your CoRoute email',
      text: 'Secret body https://localhost:3000/verify-email?token=verify_secret_tok',
    });

    expect(result).toEqual({ delivered: false, provider: 'console_fallback' });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = String(warnSpy.mock.calls[0][0]);
    expect(logged).toContain('HTTP 403');
    expect(logged).toContain('The coroute.local domain is not verified.');
    expect(logged).not.toContain('re_test_secret_1234567890');
    expect(logged).not.toContain('verify_secret_tok');
    expect(logged).not.toContain('Secret body');
    expect(infoSpy).toHaveBeenCalledTimes(1);
  });

  it('logs name, message, and cause diagnostics while redacting keys and tokens', async () => {
    const causeErr = new Error('connect ETIMEDOUT for ?token=cause_secret_777');
    causeErr.name = 'SocketTimeoutError';
    causeErr.code = 'ETIMEDOUT';

    const fetchErr = new TypeError('fetch failed Bearer re_test_secret_1234567890 for ?token=reset_secret_999', {
      cause: causeErr,
    });

    vi.spyOn(globalThis, 'fetch').mockRejectedValue(fetchErr);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});

    const result = await sendTransactionalEmail({
      to: 'student@example.com',
      subject: 'CoRoute Password Reset',
      text: 'Reset body',
    });

    expect(result).toEqual({ delivered: false, provider: 'console_fallback' });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    const logged = String(warnSpy.mock.calls[0][0]);
    expect(logged).toContain('Resend request threw an error');
    expect(logged).toContain('TypeError:');
    expect(logged).toContain('fetch failed');
    expect(logged).toContain('causeName=SocketTimeoutError');
    expect(logged).toContain('causeCode=ETIMEDOUT');
    expect(logged).toContain('causeMessage=connect ETIMEDOUT');
    expect(logged).not.toContain('re_test_secret_1234567890');
    expect(logged).not.toContain('reset_secret_999');
    expect(logged).not.toContain('cause_secret_777');
    expect(logged).not.toContain('Reset body');
  });

  it('returns delivered=true when Resend succeeds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, status: 200 });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = await sendTransactionalEmail({
      to: 'student@example.com',
      subject: 'Verify your CoRoute email',
      text: 'Verify link',
    });

    expect(result).toEqual({ delivered: true, provider: 'resend' });
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
