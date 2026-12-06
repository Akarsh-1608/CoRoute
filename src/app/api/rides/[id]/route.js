import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { getOptionalUser, requireVerified, toPublicUser } from '@/lib/auth.js';
import { recordAuditLog } from '@/lib/audit.js';
import { updateRideSchema } from '@/lib/validators/ride.js';
import {
  buildDepartureWindow,
  computeConfirmedRiderCount,
  resolveRideDestination,
  validateApprovedCampusPickup,
} from '@/services/bookingService.js';
import { calculateFareSplit } from '@/services/fareService.js';
import { notifyMany } from '@/services/notificationService.js';
import { normalizeLandmarkText } from '@/models/Landmark.js';
import Ride from '@/models/Ride.js';
import RideGroup from '@/models/RideGroup.js';
import RideRequest from '@/models/RideRequest.js';
import User from '@/models/User.js';

export async function GET(request, context) {
  try {
    await connectDB();
    const { id } = await context.params;
    const user = await getOptionalUser(request);

    const ride = await Ride.findById(id)
      .populate('hostId', 'name profilePicture isVerified role ratingAverage ratingCount completedRidesCount cancelledRidesCount travelPreferences')
      .populate('pickupLandmarkId', 'name category latitude longitude address description googlePlaceId isCampusPickup')
      .populate('destinationLandmarkId', 'name category latitude longitude address description googlePlaceId aliases')
      .lean();

    if (!ride) {
      return fail('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }

    const group = await RideGroup.findOne({ rideId: ride._id })
      .select('members confirmedRiderCount totalFare perPersonFare fareExplanation status')
      .lean();

    const confirmedRiders = group?.confirmedRiderCount || 1;
    const currentFareSplit = calculateFareSplit(ride.totalEstimatedFare, confirmedRiders, ride.currency);
    const estimatedWithYou = calculateFareSplit(
      ride.totalEstimatedFare,
      confirmedRiders + 1,
      ride.currency
    );

    let myRequest = null;
    let isConfirmedMember = false;
    if (user) {
      myRequest = await RideRequest.findOne({
        rideId: ride._id,
        passengerId: user._id,
        status: { $in: ['pending', 'approved', 'waitlisted'] },
      }).lean();

      isConfirmedMember =
        String(ride.hostId?._id || ride.hostId) === String(user._id) ||
        Boolean(group?.members?.some((m) => String(m.userId) === String(user._id)));

      await User.findByIdAndUpdate(user._id, {
        $pull: { recentRideIds: ride._id },
      });
      await User.findByIdAndUpdate(user._id, {
        $push: {
          recentRideIds: { $each: [ride._id], $position: 0, $slice: 8 },
        },
      });
    }

    const waitlistCount = await RideRequest.countDocuments({
      rideId: ride._id,
      status: 'waitlisted',
    });

    return ok({
      ride: {
        ...ride,
        id: String(ride._id),
        destinationDisplayName: ride.destinationName || ride.destinationLandmarkId?.name || 'Destination',
        host: toPublicUser(ride.hostId),
        confirmedRiderCount: confirmedRiders,
        currentFareSplit,
        estimatedFareWithYou: estimatedWithYou,
        waitlistCount,
        groupId: isConfirmedMember && group ? String(group._id) : null,
        myRequest: myRequest ? { ...myRequest, id: String(myRequest._id) } : null,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request, context) {
  try {
    const user = await requireVerified(request);
    const { id } = await context.params;
    const body = await request.json();
    const input = updateRideSchema.parse(body);

    await connectDB();
    const ride = await Ride.findById(id);
    if (!ride) {
      return fail('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }
    if (String(ride.hostId) !== String(user._id)) {
      return fail('Only the ride host can edit this ride.', 403, 'FORBIDDEN');
    }
    if (['cancelled', 'completed'].includes(ride.status)) {
      return fail(`Cannot edit a ${ride.status} ride.`, 400, 'RIDE_CLOSED');
    }

    let nextPickup = null;
    if (input.pickupLandmarkId) {
      nextPickup = await validateApprovedCampusPickup(input.pickupLandmarkId);
      ride.pickupLandmarkId = nextPickup._id;
    }

    if (input.destinationLandmarkId || input.destinationName) {
      const resolvedDest = await resolveRideDestination(input);
      ride.destinationLandmarkId = resolvedDest.destinationLandmarkId;
      ride.destinationName = resolvedDest.destinationName;
      ride.destinationAddress = resolvedDest.destinationAddress;
      ride.destinationLatitude = resolvedDest.destinationLatitude;
      ride.destinationLongitude = resolvedDest.destinationLongitude;
      ride.destinationPlaceId = resolvedDest.destinationPlaceId;
      ride.destinationCoordinates = resolvedDest.destinationCoordinates;
      ride.destinationSource = resolvedDest.destinationSource;
      ride.destinationAliasesSnapshot = resolvedDest.destinationAliasesSnapshot;
    }

    const effectivePickupName = nextPickup?.normalizedName;
    if (
      (ride.destinationLandmarkId &&
        String(ride.pickupLandmarkId) === String(ride.destinationLandmarkId)) ||
      (effectivePickupName &&
        ride.destinationName &&
        normalizeLandmarkText(ride.destinationName) === effectivePickupName)
    ) {
      return fail('Pickup and destination must be different.', 400, 'SAME_LANDMARKS');
    }

    const nextDate = input.departureDate || ride.departureDate;
    const nextTime = input.departureTime || ride.departureTime;
    if (input.departureDate || input.departureTime || input.windowMinutesBefore !== undefined || input.windowMinutesAfter !== undefined) {
      const { center, start, end } = buildDepartureWindow(
        nextDate,
        nextTime,
        input.windowMinutesBefore ?? 30,
        input.windowMinutesAfter ?? 30
      );
      if (center.getTime() < Date.now() - 5 * 60_000) {
        return fail('Departure time cannot be in the past.', 400, 'PAST_DEPARTURE');
      }
      ride.departureDate = nextDate;
      ride.departureTime = nextTime;
      ride.departureWindowStart = start;
      ride.departureWindowEnd = end;
    }

    const bookedSeats = ride.totalSeats - ride.availableSeats;
    if (input.totalSeats !== undefined) {
      if (input.totalSeats < bookedSeats) {
        return fail(
          `Cannot reduce total seats below currently booked seats (${bookedSeats}).`,
          400,
          'SEATS_BELOW_BOOKED'
        );
      }
      ride.totalSeats = input.totalSeats;
      ride.availableSeats = input.totalSeats - bookedSeats;
      ride.status = ride.availableSeats === 0 ? 'full' : 'open';
    }

    if (input.totalEstimatedFare !== undefined) {
      ride.totalEstimatedFare = input.totalEstimatedFare;
    }
    if (input.vehicleInfo) {
      ride.vehicleInfo = { ...(ride.vehicleInfo?.toObject?.() || ride.vehicleInfo || {}), ...input.vehicleInfo };
    }
    if (input.notes !== undefined) {
      ride.notes = input.notes;
    }

    await ride.save();

    const group = await RideGroup.findOne({ rideId: ride._id });
    if (group) {
      const count = computeConfirmedRiderCount(group.members);
      const fare = calculateFareSplit(ride.totalEstimatedFare, count, ride.currency);
      group.confirmedRiderCount = count;
      group.totalFare = fare.totalFare;
      group.perPersonFare = fare.perPersonFare;
      group.fareExplanation = fare.fareExplanation;
      await group.save();

      const passengerIds = group.members
        .filter((m) => String(m.userId) !== String(user._id))
        .map((m) => m.userId);

      await notifyMany(
        passengerIds.map((uid) => ({
          userId: uid,
          type: 'ride_updated',
          title: 'Host updated ride details',
          body: `Your ride for ${ride.departureDate} at ${ride.departureTime} was updated. Estimated fare split: ${fare.formattedPerPerson}/person.`,
          relatedRideId: ride._id,
          relatedGroupId: group._id,
        }))
      );
    }

    await recordAuditLog({
      actorId: user._id,
      actorRole: user.role,
      action: 'RIDE_UPDATED',
      entityType: 'Ride',
      entityId: String(ride._id),
      metadata: { updatedFields: Object.keys(input) },
    });

    return ok({ ride: { ...ride.toObject(), id: String(ride._id) } });
  } catch (err) {
    return handleApiError(err);
  }
}
