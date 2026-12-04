import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { approveSeatRequest } from '@/services/bookingService.js';

export async function POST(request, context) {
  try {
    const hostUser = await requireAuth(request);
    const { id } = await context.params;
    const result = await approveSeatRequest({ hostUser, requestId: id });
    return ok({
      approved: true,
      requestId: String(result.request._id),
      rideId: String(result.ride._id),
      availableSeats: result.ride.availableSeats,
      rideStatus: result.ride.status,
      groupId: String(result.group._id),
      confirmedRiderCount: result.group.confirmedRiderCount,
      perPersonFare: result.group.perPersonFare,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
