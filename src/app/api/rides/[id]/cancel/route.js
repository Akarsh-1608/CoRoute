import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { cancelRideSchema } from '@/lib/validators/ride.js';
import { cancelRideByHost } from '@/services/bookingService.js';

export async function POST(request, context) {
  try {
    const user = await requireAuth(request);
    const { id } = await context.params;
    const body = await request.json();
    const input = cancelRideSchema.parse(body);

    const result = await cancelRideByHost({
      hostUser: user,
      rideId: id,
      reason: input.reason,
    });

    return ok({
      cancelled: true,
      rideId: String(result.ride._id),
      affectedPassengers: result.affectedCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
