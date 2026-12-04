import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import { reviewReportSchema } from '@/lib/validators/booking.js';
import Report from '@/models/Report.js';

export async function PATCH(request, context) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const body = await request.json();
    const input = reviewReportSchema.parse(body);

    await connectDB();
    const report = await Report.findByIdAndUpdate(
      id,
      {
        $set: {
          status: input.status,
          resolutionNotes: input.resolutionNotes,
          reviewedBy: admin._id,
          reviewedAt: new Date(),
        },
      },
      { new: true }
    ).lean();

    if (!report) {
      return fail('Report not found.', 404, 'REPORT_NOT_FOUND');
    }

    await recordAuditLog({
      actorId: admin._id,
      actorRole: admin.role,
      action: 'REPORT_REVIEWED',
      entityType: 'Report',
      entityId: String(report._id),
      metadata: { status: input.status },
    });

    return ok({ report: { ...report, id: String(report._id) } });
  } catch (err) {
    return handleApiError(err);
  }
}
