/**
 * Lightweight client fetch wrapper aligned with CoRoute API envelope { ok, data, error }.
 */
export async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const payload = await res.json().catch(() => ({
    ok: false,
    data: null,
    error: { message: 'Invalid server response' },
  }));

  if (!res.ok || !payload.ok) {
    const err = new Error(payload?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = payload?.error?.code;
    err.details = payload?.error?.details;
    throw err;
  }

  return payload.data;
}
