import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import Ride from '@/models/Ride.js';
import RideRequest from '@/models/RideRequest.js';

export async function GET(request) {
  try {
    await requireAdmin(request);
    await connectDB();

    const [recentRides, recentRequests] = await Promise.all([
      Ride.find({})
        .sort({ createdAt: -1 })
        .limit(20)
        .populate('hostId', 'name email isVerified')
        .populate('pickupLandmarkId', 'name')
        .populate('destinationLandmarkId', 'name')
        .lean(),
      RideRequest.find({})
        .sort({ createdAt: -1 })
        .limit(20)
        .populate('passengerId', 'name email isVerified')
        .populate('rideId', 'departureDate departureTime status')
        .lean(),
    ]);

    return ok({
      recentRides: recentRides.map((r) => ({ ...r, id: String(r._id) })),
      recentRequests: recentRequests.map((r) => ({ ...r, id: String(r._id) })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
