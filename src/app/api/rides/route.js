import { connectDB } from '@/lib/db.js';
import { ok, created, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { getOptionalUser, requireVerified, toPublicUser } from '@/lib/auth.js';
import { createRideSchema } from '@/lib/validators/ride.js';
import { createRideWithGroup } from '@/services/bookingService.js';
import { calculateFareSplit } from '@/services/fareService.js';
import Ride from '@/models/Ride.js';
import RideGroup from '@/models/RideGroup.js';

export async function GET(request) {
  try {
    await connectDB();
    const user = await getOptionalUser(request);
    const { searchParams } = new URL(request.url);

    const destinationId = searchParams.get('destinationId');
    const pickupId = searchParams.get('pickupId');
    const date = searchParams.get('date');
    const minSeats = Math.max(1, parseInt(searchParams.get('minSeats') || '1', 10) || 1);
    const maxFare = searchParams.get('maxFare') ? Number(searchParams.get('maxFare')) : null;
    const statusParam = searchParams.get('status') || 'open,full';
    const sortBy = searchParams.get('sortBy') || 'departure';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '12', 10) || 12));

    const statuses = statusParam.split(',').map((s) => s.trim()).filter(Boolean);
    const filter = { status: { $in: statuses } };

    if (destinationId) filter.destinationLandmarkId = destinationId;
    if (pickupId) filter.pickupLandmarkId = pickupId;
    if (date) filter.departureDate = date;
    if (minSeats > 1) filter.availableSeats = { $gte: minSeats };
    if (maxFare !== null && Number.isFinite(maxFare)) {
      filter.totalEstimatedFare = { $lte: maxFare };
    }
    if (user?.blockedUsers?.length) {
      filter.hostId = { $nin: user.blockedUsers };
    }

    const sortMap = {
      departure: { departureWindowStart: 1 },
      fare: { totalEstimatedFare: 1 },
      seats: { availableSeats: -1 },
      newest: { createdAt: -1 },
    };
    const sort = sortMap[sortBy] || sortMap.departure;

    const [total, rides] = await Promise.all([
      Ride.countDocuments(filter),
      Ride.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('hostId', 'name profilePicture isVerified role ratingAverage ratingCount completedRidesCount cancelledRidesCount')
        .populate('pickupLandmarkId', 'name category latitude longitude address googlePlaceId isCampusPickup')
        .populate('destinationLandmarkId', 'name category latitude longitude address googlePlaceId aliases')
        .lean(),
    ]);

    const rideIds = rides.map((r) => r._id);
    const groups = await RideGroup.find({ rideId: { $in: rideIds } })
      .select('rideId confirmedRiderCount perPersonFare')
      .lean();
    const groupByRide = new Map(groups.map((g) => [String(g.rideId), g]));

    const items = rides.map((ride) => {
      const grp = groupByRide.get(String(ride._id));
      const confirmedRiders = grp?.confirmedRiderCount || 1;
      const farePreview = calculateFareSplit(ride.totalEstimatedFare, confirmedRiders, ride.currency);
      const estimatedWithYou = calculateFareSplit(
        ride.totalEstimatedFare,
        confirmedRiders + 1,
        ride.currency
      );
      return {
        ...ride,
        id: String(ride._id),
        destinationDisplayName: ride.destinationName || ride.destinationLandmarkId?.name || 'Destination',
        host: toPublicUser(ride.hostId),
        confirmedRiderCount: confirmedRiders,
        currentFareSplit: farePreview,
        estimatedFareWithYou: estimatedWithYou,
      };
    });

    return ok({
      rides: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'ride_create', limit: 20, windowMs: 60_000 });
    const hostUser = await requireVerified(request);
    const body = await request.json();
    const input = createRideSchema.parse(body);

    const { ride, group } = await createRideWithGroup({ hostUser, input });
    return created({
      ride: { ...ride.toObject(), id: String(ride._id) },
      groupId: String(group._id),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
