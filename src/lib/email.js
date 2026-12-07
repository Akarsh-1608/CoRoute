function sanitizeEmailError(value) {
  const cleaned = String(value || '')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/\bre_[A-Za-z0-9_]{8,}\b/g, '[REDACTED_KEY]')
    .replace(/([?&]token=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Unexpected email provider error.';
  return cleaned.length > 240 ? `${cleaned.slice(0, 237)}...` : cleaned;
}

async function extractSafeResendError(res) {
  try {
    if (typeof res.text === 'function') {
      const rawText = await res.text();
      if (rawText) {
        try {
          const parsed = JSON.parse(rawText);
          const rawMsg = parsed?.message || parsed?.error || parsed?.name;
          if (rawMsg) return sanitizeEmailError(rawMsg);
        } catch {
          return sanitizeEmailError(rawText);
        }
      }
    } else if (typeof res.json === 'function') {
      const parsed = await res.json();
      const rawMsg = parsed?.message || parsed?.error || parsed?.name;
      if (rawMsg) return sanitizeEmailError(rawMsg);
    }
  } catch {
    // Ignore body read errors and fall back to statusText
  }

  return sanitizeEmailError(res.statusText || 'Resend rejected the request.');
}

/**
 * Email helper for verification and password-reset flows.
 * Uses Resend if configured via environment variables, and falls back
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

      const safeError = await extractSafeResendError(res);
      console.warn(`[Email] Resend delivery failed (HTTP ${res.status}): ${safeError}`);
    } catch (err) {
      const safeName = err?.name ? sanitizeEmailError(err.name) : 'Error';
      const safeMessage = sanitizeEmailError(err?.message || 'Network or fetch error');
      const causeParts = [];
      if (err?.cause?.name) {
        causeParts.push(`causeName=${sanitizeEmailError(err.cause.name)}`);
      }
      const rawCauseCode =
        err?.cause?.code ||
        (Array.isArray(err?.cause?.errors)
          ? err.cause.errors.find((inner) => inner?.code)?.code
          : undefined);
      if (rawCauseCode) {
        causeParts.push(`causeCode=${sanitizeEmailError(rawCauseCode)}`);
      }
      const rawCauseMessage =
        err?.cause?.message ||
        (Array.isArray(err?.cause?.errors)
          ? err.cause.errors.find((inner) => inner?.message)?.message
          : undefined);
      if (rawCauseMessage) {
        causeParts.push(`causeMessage=${sanitizeEmailError(rawCauseMessage)}`);
      }
      const causeSuffix = causeParts.length > 0 ? ` | ${causeParts.join(' | ')}` : '';
      console.warn(`[Email] Resend request threw an error: ${safeName}: ${safeMessage}${causeSuffix}`);
    }
  }

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[Email Fallback] To: ${to} | Subject: ${subject}`);
  }
  return { delivered: false, provider: 'console_fallback' };
}
