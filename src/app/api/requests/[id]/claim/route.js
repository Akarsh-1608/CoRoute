import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireVerified } from '@/lib/auth.js';
import { claimWaitlistedSeat } from '@/services/bookingService.js';

export async function POST(request, context) {
  try {
    const passengerUser = await requireVerified(request);
    const { id } = await context.params;
    const result = await claimWaitlistedSeat({ passengerUser, requestId: id });
    return ok({
      claimed: true,
      requestId: String(result.request._id),
      rideId: String(result.ride._id),
      groupId: result.group ? String(result.group._id) : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
