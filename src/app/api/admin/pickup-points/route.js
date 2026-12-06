import { connectDB } from '@/lib/db.js';
import { ok, created, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import { createLandmarkSchema } from '@/lib/validators/landmark.js';
import Landmark, { normalizeLandmarkText } from '@/models/Landmark.js';

/**
 * Lists strictly campus pickup points for admin review & management.
 * User-entered or Google Places destinations are excluded from this queue.
 */
export async function GET(request) {
  try {
    await requireAdmin(request);
    await connectDB();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'all';
    const rawQuery = (searchParams.get('q') || '').trim();

    const filter = { isCampusPickup: true };
    if (['pending', 'approved', 'rejected'].includes(status)) {
      filter.approvalStatus = status;
    }

    const pickupPoints = await Landmark.find(filter)
      .sort({ approvalStatus: -1, isActive: -1, name: 1 })
      .lean();

    const qNorm = rawQuery ? normalizeLandmarkText(rawQuery) : '';
    const filtered = qNorm
      ? pickupPoints.filter((lm) => {
          const hay = [lm.name, lm.address, ...(lm.aliases || [])]
            .map(normalizeLandmarkText)
            .join(' ');
          return hay.includes(qNorm);
        })
      : pickupPoints;

    const allCounts = await Landmark.aggregate([
      { $match: { isCampusPickup: true } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ['$approvalStatus', 'pending'] }, 1, 0] } },
          approved: { $sum: { $cond: [{ $eq: ['$approvalStatus', 'approved'] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ['$approvalStatus', 'rejected'] }, 1, 0] } },
          inactive: { $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] } },
        },
      },
    ]);

    return ok({
      pickupPoints: filtered.map((p) => ({ ...p, id: String(p._id) })),
      counts: allCounts[0] || { total: 0, pending: 0, approved: 0, rejected: 0, inactive: 0 },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Creates a new campus pickup point (admin-created pickup points default to approved).
 */
export async function POST(request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const input = createLandmarkSchema.parse({
      ...body,
      isCampusPickup: true,
    });

    await connectDB();
    const pickupPoint = await Landmark.create({
      ...input,
      isCampusPickup: true,
      approvalStatus: input.approvalStatus || 'approved',
      createdBy: admin._id,
    });

    await recordAuditLog({
      actorId: admin._id,
      actorRole: admin.role,
      action: 'CAMPUS_PICKUP_CREATED',
      entityType: 'Landmark',
      entityId: String(pickupPoint._id),
      metadata: {
        name: pickupPoint.name,
        category: pickupPoint.category,
        approvalStatus: pickupPoint.approvalStatus,
      },
    });

    return created({ pickupPoint: { ...pickupPoint.toObject(), id: String(pickupPoint._id) } });
  } catch (err) {
    return handleApiError(err);
  }
}
