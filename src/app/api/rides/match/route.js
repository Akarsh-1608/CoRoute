import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { enforceRateLimit } from '@/lib/rateLimit.js';
import { getOptionalUser, toPublicUser } from '@/lib/auth.js';
import { matchRidesSchema } from '@/lib/validators/ride.js';
import { rankRideCandidate } from '@/services/matchingEngine.js';
import { calculateFareSplit } from '@/services/fareService.js';
import Landmark, { normalizeLandmarkText } from '@/models/Landmark.js';
import Ride from '@/models/Ride.js';
import RideGroup from '@/models/RideGroup.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    enforceRateLimit(request, { key: 'rides_match', limit: 60, windowMs: 60_000 });
    const body = await request.json();
    const input = matchRidesSchema.parse(body);

    await connectDB();
    const user = await getOptionalUser(request);

    const [explicitDestination, preferredPickup] = await Promise.all([
      input.destinationLandmarkId
        ? Landmark.findOne({ _id: input.destinationLandmarkId, isActive: true }).lean()
        : Promise.resolve(null),
      input.preferredPickupLandmarkId
        ? Landmark.findOne({
            _id: input.preferredPickupLandmarkId,
            isActive: true,
            isCampusPickup: true,
            approvalStatus: 'approved',
          }).lean()
        : Promise.resolve(null),
    ]);

    let targetDestination = explicitDestination;

    if (input.destinationLandmarkId && !targetDestination) {
      return fail('Confirmed destination landmark not found.', 404, 'LANDMARK_NOT_FOUND');
    }

    if (!targetDestination && input.destinationQuery) {
      const cleanQuery = input.destinationQuery.trim();
      const norm = normalizeLandmarkText(cleanQuery);
      let matched = null;
      if (norm) {
        const exactMatches = await Landmark.find({
          isActive: true,
          $or: [{ normalizedName: norm }, { normalizedAliases: norm }],
        })
          .limit(2)
          .lean();
        if (exactMatches.length === 1) {
          matched = exactMatches[0];
        }
      }

      targetDestination = {
        _id: matched?._id || null,
        name: cleanQuery,
        normalizedName: norm,
        aliases: Array.from(new Set([cleanQuery, ...(matched?.aliases || [])].filter(Boolean))),
        normalizedAliases: Array.from(
          new Set([norm, ...(matched?.normalizedAliases || [])].filter(Boolean))
        ),
        latitude:
          input.destinationLatitude ??
          input.destinationCoordinates?.latitude ??
          matched?.latitude ??
          null,
        longitude:
          input.destinationLongitude ??
          input.destinationCoordinates?.longitude ??
          matched?.longitude ??
          null,
        destinationPlaceId: input.destinationPlaceId || matched?.googlePlaceId || null,
        googlePlaceId: matched?.googlePlaceId || undefined,
      };
    }

    if (!targetDestination) {
      return fail('Destination landmark or query is required.', 400, 'INVALID_DESTINATION');
    }

    let reqStart = null;
    let reqEnd = null;
    if (input.departureDate && input.desiredTime) {
      const center = new Date(`${input.departureDate}T${input.desiredTime}:00`);
      if (!Number.isNaN(center.getTime())) {
        reqStart = new Date(center.getTime() - input.windowMinutes * 60_000);
        reqEnd = new Date(center.getTime() + input.windowMinutes * 60_000);
      }
    }

    const filter = { status: { $in: ['open', 'full'] } };
    if (input.departureDate) {
      filter.departureDate = input.departureDate;
    }
    if (user?.blockedUsers?.length) {
      filter.hostId = { $nin: user.blockedUsers };
    }

    const candidateRides = await Ride.find(filter)
      .populate('hostId', 'name profilePicture isVerified role ratingAverage ratingCount completedRidesCount cancelledRidesCount')
      .populate('pickupLandmarkId', 'name category latitude longitude address googlePlaceId isCampusPickup')
      .populate('destinationLandmarkId', 'name category latitude longitude address googlePlaceId aliases')
      .lean();

    const groups = await RideGroup.find({ rideId: { $in: candidateRides.map((r) => r._id) } })
      .select('rideId confirmedRiderCount')
      .lean();
    const groupByRide = new Map(groups.map((g) => [String(g.rideId), g]));

    const ranked = [];
    for (const ride of candidateRides) {
      const match = rankRideCandidate(ride, {
        targetDestination,
        reqStart,
        reqEnd,
        preferredPickup,
      });

      if (!match.compatible) continue;
      if (ride.availableSeats > 0 && ride.availableSeats < input.minSeats) continue;

      const confirmedRiders = groupByRide.get(String(ride._id))?.confirmedRiderCount || 1;
      const estimatedWithYou = calculateFareSplit(
        ride.totalEstimatedFare,
        confirmedRiders + 1,
        ride.currency
      );

      if (
        input.maxFarePerPerson !== undefined &&
        estimatedWithYou.perPersonFare > input.maxFarePerPerson
      ) {
        continue;
      }

      ranked.push({
        ...ride,
        id: String(ride._id),
        destinationDisplayName: ride.destinationName || ride.destinationLandmarkId?.name || 'Destination',
        host: toPublicUser(ride.hostId),
        confirmedRiderCount: confirmedRiders,
        currentFareSplit: calculateFareSplit(ride.totalEstimatedFare, confirmedRiders, ride.currency),
        estimatedFareWithYou: estimatedWithYou,
        match,
      });
    }

    ranked.sort((a, b) => {
      if (input.sortBy === 'departure') {
        return new Date(a.departureWindowStart) - new Date(b.departureWindowStart);
      }
      if (input.sortBy === 'fare') {
        return a.estimatedFareWithYou.perPersonFare - b.estimatedFareWithYou.perPersonFare;
      }
      if (input.sortBy === 'seats') {
        return b.availableSeats - a.availableSeats;
      }
      return b.match.finalScore - a.match.finalScore;
    });

    if (user) {
      await User.findByIdAndUpdate(user._id, {
        $push: {
          searchHistory: {
            $each: [
              {
                query: targetDestination.name,
                landmarkId: targetDestination._id || null,
                searchedAt: new Date(),
              },
            ],
            $position: 0,
            $slice: 10,
          },
        },
      });
    }

    const total = ranked.length;
    const startIdx = (input.page - 1) * input.limit;
    const paginated = ranked.slice(startIdx, startIdx + input.limit);

    return ok({
      destination: targetDestination,
      preferredPickup,
      rides: paginated,
      pagination: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / input.limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
