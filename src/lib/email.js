/**
 * Email helper for verification and password-reset flows.
 * Uses SMTP/Resend if configured via environment variables, and falls back
 * to structured non-secret server logging in development/test.
 */
export async function sendTransactionalEmail({ to, subject, text }) {
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.EMAIL_FROM || 'CoRoute <noreply@coroute.local>';

  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: fromEmail, to, subject, text }),
      });
      if (res.ok) {
        return { delivered: true, provider: 'resend' };
      }
    } catch (err) {
      console.warn('[Email] Resend delivery failed:', err?.message);
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[Email Fallback] To: ${to} | Subject: ${subject}`);
  }
  return { delivered: false, provider: 'console_fallback' };
}
