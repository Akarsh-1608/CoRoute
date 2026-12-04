import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { completeRideByHost } from '@/services/bookingService.js';

export async function POST(request, context) {
  try {
    const user = await requireAuth(request);
    const { id } = await context.params;
    const { ride } = await completeRideByHost({ hostUser: user, rideId: id });
    return ok({ completed: true, rideId: String(ride._id) });
  } catch (err) {
    return handleApiError(err);
  }
}
