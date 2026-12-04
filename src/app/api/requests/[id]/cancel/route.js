import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { cancelPassengerRequest } from '@/services/bookingService.js';

export async function POST(request, context) {
  try {
    const user = await requireAuth(request);
    const { id } = await context.params;
    const reqDoc = await cancelPassengerRequest({ user, requestId: id });
    return ok({ cancelled: true, requestId: String(reqDoc._id) });
  } catch (err) {
    return handleApiError(err);
  }
}
