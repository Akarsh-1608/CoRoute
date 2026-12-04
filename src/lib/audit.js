import AuditLog from '@/models/AuditLog.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'verificationtoken',
  'passwordresettoken',
  'secret',
  'jwt',
  'cookie',
  'content',
  'messagecontent',
]);

/**
 * Strips sensitive fields recursively before persisting audit metadata.
 */
export function sanitizeAuditMetadata(input) {
  if (!input || typeof input !== 'object') return input;
  if (Array.isArray(input)) return input.map(sanitizeAuditMetadata);

  const output = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(k.toLowerCase())) {
      continue;
    }
    output[k] = typeof v === 'object' && v !== null ? sanitizeAuditMetadata(v) : v;
  }
  return output;
}

/**
 * Records an immutable audit event. Safe to pass an optional Mongoose session.
 */
export async function recordAuditLog(
  { actorId, actorRole = 'student', action, entityType, entityId, metadata = {} },
  session = null
) {
  const doc = {
    actorId,
    actorRole,
    action,
    entityType,
    entityId: entityId ? String(entityId) : undefined,
    metadata: sanitizeAuditMetadata(metadata),
  };

  if (session) {
    await AuditLog.create([doc], { session });
  } else {
    await AuditLog.create(doc);
  }
}
