import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import { adminPickupActionSchema } from '@/lib/validators/landmark.js';
import Landmark, { normalizeLandmarkText } from '@/models/Landmark.js';

/**
 * Updates, approves, rejects, activates, or deactivates a campus pickup point.
 */
export async function PATCH(request, context) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const body = await request.json();
    const input = adminPickupActionSchema.parse(body);

    await connectDB();
    const pickup = await Landmark.findOne({ _id: id, isCampusPickup: true });
    if (!pickup) {
      return fail('Campus pickup point not found.', 404, 'PICKUP_POINT_NOT_FOUND');
    }

    let auditAction = 'CAMPUS_PICKUP_UPDATED';

    if (input.action === 'approve') {
      pickup.approvalStatus = 'approved';
      pickup.isActive = true;
      auditAction = 'CAMPUS_PICKUP_APPROVED';
    } else if (input.action === 'reject') {
      pickup.approvalStatus = 'rejected';
      pickup.isActive = false;
      auditAction = 'CAMPUS_PICKUP_REJECTED';
    } else if (input.action === 'activate') {
      pickup.isActive = true;
      if (pickup.approvalStatus === 'rejected') {
        pickup.approvalStatus = 'approved';
      }
      auditAction = 'CAMPUS_PICKUP_ACTIVATED';
    } else if (input.action === 'deactivate') {
      pickup.isActive = false;
      auditAction = 'CAMPUS_PICKUP_DEACTIVATED';
    }

    if (input.name !== undefined) {
      pickup.name = input.name;
      pickup.normalizedName = normalizeLandmarkText(input.name);
    }
    if (input.category !== undefined) pickup.category = input.category;
    if (input.latitude !== undefined) pickup.latitude = input.latitude;
    if (input.longitude !== undefined) pickup.longitude = input.longitude;
    if (input.address !== undefined) pickup.address = input.address;
    if (input.description !== undefined) pickup.description = input.description;
    if (input.aliases !== undefined) {
      pickup.aliases = input.aliases;
      pickup.normalizedAliases = input.aliases.map(normalizeLandmarkText).filter(Boolean);
    }

    await pickup.save();

    await recordAuditLog({
      actorId: admin._id,
      actorRole: admin.role,
      action: auditAction,
      entityType: 'Landmark',
      entityId: String(pickup._id),
      metadata: {
        name: pickup.name,
        approvalStatus: pickup.approvalStatus,
        isActive: pickup.isActive,
      },
    });

    return ok({ pickupPoint: { ...pickup.toObject(), id: String(pickup._id) } });
  } catch (err) {
    return handleApiError(err);
  }
}
