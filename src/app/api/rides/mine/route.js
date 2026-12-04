import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { calculateFareSplit } from '@/services/fareService.js';
import Ride from '@/models/Ride.js';
import RideGroup from '@/models/RideGroup.js';
import RideRequest from '@/models/RideRequest.js';

export async function GET(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();

    const rides = await Ride.find({ hostId: user._id })
      .sort({ createdAt: -1 })
      .populate('pickupLandmarkId', 'name category')
      .populate('destinationLandmarkId', 'name category')
      .lean();

    const rideIds = rides.map((r) => r._id);
    const [groups, requestCounts] = await Promise.all([
      RideGroup.find({ rideId: { $in: rideIds } }).select('rideId confirmedRiderCount perPersonFare').lean(),
      RideRequest.aggregate([
        { $match: { rideId: { $in: rideIds }, status: { $in: ['pending', 'waitlisted', 'approved'] } } },
        { $group: { _id: { rideId: '$rideId', status: '$status' }, count: { $sum: 1 } } },
      ]),
    ]);

    const groupMap = new Map(groups.map((g) => [String(g.rideId), g]));
    const countMap = new Map();
    for (const row of requestCounts) {
      const rid = String(row._id.rideId);
      const current = countMap.get(rid) || { pending: 0, waitlisted: 0, approved: 0 };
      current[row._id.status] = row.count;
      countMap.set(rid, current);
    }

    const enriched = rides.map((r) => {
      const rid = String(r._id);
      const grp = groupMap.get(rid);
      const counts = countMap.get(rid) || { pending: 0, waitlisted: 0, approved: 0 };
      return {
        ...r,
        id: rid,
        groupId: grp ? String(grp._id) : null,
        confirmedRiderCount: grp?.confirmedRiderCount || 1,
        fareSplit: calculateFareSplit(r.totalEstimatedFare, grp?.confirmedRiderCount || 1, r.currency),
        requestCounts: counts,
      };
    });

    return ok({ rides: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}
