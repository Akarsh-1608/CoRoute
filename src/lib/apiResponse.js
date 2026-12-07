import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

/**
 * Custom application error carrying HTTP status and safe public error code.
 */
export class AppError extends Error {
  constructor(message, status = 400, code = 'BAD_REQUEST', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function ok(data = null, status = 200, headers = {}) {
  return NextResponse.json({ ok: true, data, error: null }, { status, headers });
}

export function created(data = null) {
  return ok(data, 201);
}

export function fail(message, status = 400, code = 'ERROR', details = undefined, headers = {}) {
  const payload = {
    ok: false,
    data: null,
    error: {
      message,
      code,
      ...(details ? { details } : {}),
    },
  };
  return NextResponse.json(payload, { status, headers });
}

/**
 * Centralized error handler for Next.js Route Handlers.
 * Never leaks database credentials, stack traces, or internal errors in production.
 */
export function handleApiError(err) {
  if (err instanceof AppError) {
    return fail(err.message, err.status, err.code, err.details);
  }

  if (err instanceof ZodError) {
    const fieldErrors = err.flatten().fieldErrors;
    const firstIssue = err.issues?.[0]?.message || 'Validation failed';
    return fail(firstIssue, 400, 'VALIDATION_ERROR', fieldErrors);
  }

  if (err?.code === 11000) {
    return fail('A conflicting record already exists.', 409, 'DUPLICATE_RECORD');
  }

  if (err?.name === 'CastError') {
    return fail('Invalid identifier format.', 400, 'INVALID_ID');
  }

  if (err?.name === 'ValidationError') {
    return fail(err.message || 'Database validation failed.', 400, 'DB_VALIDATION_ERROR');
  }

  if (
    err?.name === 'MongooseServerSelectionError' ||
    err?.name === 'MongoServerSelectionError' ||
    err?.syscall === 'querySrv' ||
    (err?.code === 'ENOTFOUND' && String(err?.hostname || '').includes('mongodb'))
  ) {
    return fail(
      'Database connection unavailable. Verify your MongoDB Atlas cluster is active and your current IP is whitelisted.',
      503,
      'DATABASE_UNAVAILABLE'
    );
  }

  if (process.env.NODE_ENV !== 'production') {
    console.error('[API Error]', err);
  } else {
    console.error('[API Error]', err?.message || 'Unexpected error');
  }

  return fail('An unexpected server error occurred. Please try again.', 500, 'INTERNAL_ERROR');
}
