import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import { updateLandmarkSchema } from '@/lib/validators/landmark.js';
import Landmark, { normalizeLandmarkText } from '@/models/Landmark.js';

export async function PATCH(request, context) {
  try {
    const admin = await requireAdmin(request);
    const { id } = await context.params;
    const body = await request.json();
    const input = updateLandmarkSchema.parse(body);

    await connectDB();
    const landmark = await Landmark.findById(id);
    if (!landmark) {
      return fail('Landmark not found.', 404, 'LANDMARK_NOT_FOUND');
    }

    Object.assign(landmark, input);
    if (input.name) landmark.normalizedName = normalizeLandmarkText(input.name);
    if (input.aliases) {
      landmark.normalizedAliases = input.aliases.map(normalizeLandmarkText).filter(Boolean);
    }
    await landmark.save();

    await recordAuditLog({
      actorId: admin._id,
      actorRole: admin.role,
      action: 'LANDMARK_UPDATED',
      entityType: 'Landmark',
      entityId: String(landmark._id),
      metadata: { name: landmark.name, isActive: landmark.isActive },
    });

    return ok({ landmark });
  } catch (err) {
    return handleApiError(err);
  }
}
