import { connectDB } from '@/lib/db.js';
import { ok, created, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { requireAuth } from '@/lib/auth.js';
import { createReportSchema } from '@/lib/validators/booking.js';
import Report from '@/models/Report.js';

export async function GET(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();

    // Ordinary users can only see their own submitted reports
    const reports = await Report.find({ reporterId: user._id })
      .sort({ createdAt: -1 })
      .select('targetType reasonCategory status createdAt resolutionNotes')
      .lean();

    return ok({ reports: reports.map((r) => ({ ...r, id: String(r._id) })) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'report_create', limit: 10, windowMs: 60_000 });
    const user = await requireAuth(request);
    const body = await request.json();
    const input = createReportSchema.parse(body);

    if (input.targetType === 'user' && !input.targetUserId) {
      return fail('targetUserId is required when reporting a user.', 400, 'MISSING_TARGET');
    }
    if (input.targetType === 'ride' && !input.targetRideId) {
      return fail('targetRideId is required when reporting a ride.', 400, 'MISSING_TARGET');
    }

    await connectDB();
    const report = await Report.create({
      reporterId: user._id,
      targetType: input.targetType,
      targetUserId: input.targetUserId || null,
      targetRideId: input.targetRideId || null,
      reasonCategory: input.reasonCategory,
      description: input.description,
    });

    return created({
      report: {
        id: String(report._id),
        status: report.status,
        createdAt: report.createdAt,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
