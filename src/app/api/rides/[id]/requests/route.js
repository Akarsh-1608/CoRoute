import { connectDB } from '@/lib/db.js';
import { ok, created, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { requireAuth, requireVerified, toPublicUser } from '@/lib/auth.js';
import { createRequestSchema } from '@/lib/validators/booking.js';
import { createSeatRequest } from '@/services/bookingService.js';
import Ride from '@/models/Ride.js';
import RideRequest from '@/models/RideRequest.js';

export async function GET(request, context) {
  try {
    const user = await requireAuth(request);
    const { id } = await context.params;
    await connectDB();

    const ride = await Ride.findById(id).select('hostId').lean();
    if (!ride) {
      return fail('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }
    if (String(ride.hostId) !== String(user._id) && user.role !== 'admin') {
      return fail('Only the ride host can view all passenger requests.', 403, 'FORBIDDEN');
    }

    const requests = await RideRequest.find({ rideId: id })
      .sort({ status: 1, waitlistPosition: 1, createdAt: 1 })
      .populate(
        'passengerId',
        'name profilePicture isVerified ratingAverage ratingCount completedRidesCount cancelledRequestsCount travelPreferences'
      )
      .populate('pickupLandmarkId', 'name')
      .lean();

    return ok({
      requests: requests.map((r) => ({
        ...r,
        id: String(r._id),
        passenger: toPublicUser(r.passengerId),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request, context) {
  try {
    enforceRateLimit(request, { key: 'seat_request_create', limit: 30, windowMs: 60_000 });
    const passengerUser = await requireVerified(request);
    const { id } = await context.params;
    const body = await request.json();
    const input = createRequestSchema.parse(body);

    const createdReq = await createSeatRequest({
      passengerUser,
      rideId: id,
      input,
    });

    return created({
      request: { ...createdReq.toObject(), id: String(createdReq._id) },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
