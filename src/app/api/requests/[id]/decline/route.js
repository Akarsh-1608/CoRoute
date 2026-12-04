import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { declineSeatRequest } from '@/services/bookingService.js';

export async function POST(request, context) {
  try {
    const hostUser = await requireAuth(request);
    const { id } = await context.params;
    const reqDoc = await declineSeatRequest({ hostUser, requestId: id });
    return ok({ declined: true, requestId: String(reqDoc._id) });
  } catch (err) {
    return handleApiError(err);
  }
}
