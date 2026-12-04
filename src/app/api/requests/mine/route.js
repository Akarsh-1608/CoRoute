import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth, toPublicUser } from '@/lib/auth.js';
import { calculateFareSplit } from '@/services/fareService.js';
import RideRequest from '@/models/RideRequest.js';
import RideGroup from '@/models/RideGroup.js';

export async function GET(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();

    const requests = await RideRequest.find({ passengerId: user._id })
      .sort({ createdAt: -1 })
      .populate({
        path: 'rideId',
        populate: [
          {
            path: 'hostId',
            select: 'name profilePicture isVerified ratingAverage ratingCount completedRidesCount',
          },
          { path: 'pickupLandmarkId', select: 'name category' },
          { path: 'destinationLandmarkId', select: 'name category' },
        ],
      })
      .lean();

    const approvedRideIds = requests
      .filter((r) => r.status === 'approved' && r.rideId)
      .map((r) => r.rideId._id);

    const groups = await RideGroup.find({ rideId: { $in: approvedRideIds } })
      .select('rideId confirmedRiderCount perPersonFare totalFare status')
      .lean();
    const groupMap = new Map(groups.map((g) => [String(g.rideId), g]));

    const items = requests.map((r) => {
      const ride = r.rideId;
      const grp = ride ? groupMap.get(String(ride._id)) : null;
      return {
        ...r,
        id: String(r._id),
        ride: ride
          ? {
              ...ride,
              id: String(ride._id),
              host: toPublicUser(ride.hostId),
              fareSplit: calculateFareSplit(
                ride.totalEstimatedFare,
                grp?.confirmedRiderCount || 1,
                ride.currency
              ),
            }
          : null,
        groupId: r.status === 'approved' && grp ? String(grp._id) : null,
      };
    });

    return ok({ requests: items });
  } catch (err) {
    return handleApiError(err);
  }
}
