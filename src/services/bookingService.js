import { runInTransaction } from '@/lib/db.js';
import { AppError } from '@/lib/apiResponse.js';
import { recordAuditLog } from '@/lib/audit.js';
import { isValidCoordinatePair } from '@/lib/geocoding.js';
import { calculateFareSplit } from './fareService.js';
import { notifyMany, notifyUser } from './notificationService.js';
import {
  getNextWaitlistPosition,
  offerSeatToNextWaitlisted,
  recompactWaitlistPositions,
} from './waitlistService.js';
import Landmark, { normalizeLandmarkText } from '@/models/Landmark.js';
import Ride from '@/models/Ride.js';
import RideRequest from '@/models/RideRequest.js';
import RideGroup from '@/models/RideGroup.js';
import GroupMessage from '@/models/GroupMessage.js';
import User from '@/models/User.js';

/**
 * Parses YYYY-MM-DD and HH:mm into a local/ISO Date and departure window bounds.
 */
export function buildDepartureWindow(
  departureDate,
  departureTime,
  minutesBefore = 30,
  minutesAfter = 30
) {
  const center = new Date(`${departureDate}T${departureTime}:00`);
  if (Number.isNaN(center.getTime())) {
    throw new AppError('Invalid departure date or time.', 400, 'INVALID_DATETIME');
  }
  const start = new Date(center.getTime() - minutesBefore * 60_000);
  const end = new Date(center.getTime() + minutesAfter * 60_000);
  return { center, start, end };
}

/**
 * Computes total confirmed riders (host = 1 + approved passenger seats).
 */
export function computeConfirmedRiderCount(members) {
  if (!Array.isArray(members) || members.length === 0) return 1;
  return members.reduce((sum, m) => sum + Math.max(1, Number(m.seats) || 1), 0);
}

/**
 * Validates that a pickup point exists, is active, is a campus pickup point, and is admin-approved.
 */
export async function validateApprovedCampusPickup(pickupLandmarkId, session = null) {
  if (!pickupLandmarkId) {
    throw new AppError(
      'Selected pickup point must be an approved, active campus pickup point.',
      400,
      'INVALID_PICKUP'
    );
  }

  const query = Landmark.findOne({
    _id: pickupLandmarkId,
    isActive: true,
    isCampusPickup: true,
    approvalStatus: 'approved',
  });
  if (session) query.session(session);
  const pickup = await query.lean();

  if (!pickup || !Number.isFinite(pickup.latitude) || !Number.isFinite(pickup.longitude)) {
    throw new AppError(
      'Selected pickup point is not an approved, active campus pickup point.',
      400,
      'INVALID_PICKUP'
    );
  }

  return pickup;
}

/**
 * Resolves a ride destination from either a destination Landmark ID or free-text destination input.
 * Destinations never require admin approval and never write to the pickup approval queue.
 */
export async function resolveRideDestination(input, session = null) {
  if (input.destinationLandmarkId) {
    const query = Landmark.findOne({ _id: input.destinationLandmarkId, isActive: true });
    if (session) query.session(session);
    const destination = await query.lean();

    if (!destination || !isValidCoordinatePair(destination.latitude, destination.longitude)) {
      throw new AppError(
        'Selected destination location was not found or is inactive.',
        400,
        'INVALID_DESTINATION'
      );
    }

    const lat = Number(destination.latitude);
    const lng = Number(destination.longitude);
    return {
      destinationLandmarkId: destination._id,
      destinationName: destination.name,
      destinationAddress: destination.formattedAddress || destination.address || '',
      destinationLatitude: lat,
      destinationLongitude: lng,
      destinationPlaceId: destination.googlePlaceId || null,
      destinationCoordinates: {
        latitude: lat,
        longitude: lng,
      },
      destinationAliasesSnapshot: destination.aliases || [],
      destinationSource: destination.source === 'google_places' ? 'google_places' : 'landmark',
    };
  }

  const cleanName = (input.destinationName || '').trim();
  if (!cleanName) {
    throw new AppError(
      'Please select a destination from search suggestions or the map.',
      400,
      'INVALID_DESTINATION'
    );
  }

  const rawLat = input.destinationLatitude ?? input.destinationCoordinates?.latitude;
  const rawLng = input.destinationLongitude ?? input.destinationCoordinates?.longitude;
  if (!isValidCoordinatePair(rawLat, rawLng)) {
    throw new AppError(
      'Destination must be resolved to valid coordinates (latitude -90..90, longitude -180..180). Plain text without coordinates is not allowed.',
      400,
      'DESTINATION_COORDINATES_REQUIRED'
    );
  }

  const lat = Number(rawLat);
  const lng = Number(rawLng);
  const normalized = normalizeLandmarkText(cleanName);

  // Enrich aliases if an active destination landmark cleanly matches, without creating admin queue items
  let matchedLandmark = null;
  if (normalized) {
    const matchQuery = Landmark.find({
      isActive: true,
      $or: [{ normalizedName: normalized }, { normalizedAliases: normalized }],
    }).limit(2);
    if (session) matchQuery.session(session);
    const exactMatches = await matchQuery.lean();
    if (exactMatches.length === 1) {
      matchedLandmark = exactMatches[0];
    }
  }

  const aliasesSnapshot = Array.from(
    new Set([cleanName, ...(matchedLandmark?.aliases || [])].filter(Boolean))
  );
  const placeId = (input.destinationPlaceId || '').trim() || matchedLandmark?.googlePlaceId || null;
  const allowedSources = ['landmark', 'google_places', 'osm_nominatim', 'map_pin', 'geocoded', 'custom'];
  const inferredSource =
    input.destinationSource && allowedSources.includes(input.destinationSource)
      ? input.destinationSource
      : placeId?.startsWith('osm:')
      ? 'osm_nominatim'
      : 'geocoded';

  return {
    destinationLandmarkId: matchedLandmark?._id || null,
    destinationName: cleanName,
    destinationAddress:
      (input.destinationAddress || '').trim() ||
      matchedLandmark?.formattedAddress ||
      matchedLandmark?.address ||
      '',
    destinationLatitude: lat,
    destinationLongitude: lng,
    destinationPlaceId: placeId,
    destinationCoordinates: {
      latitude: lat,
      longitude: lng,
    },
    destinationAliasesSnapshot: aliasesSnapshot,
    destinationSource: inferredSource,
  };
}

/**
 * Creates a Ride and its confirmed RideGroup atomically.
 */
export async function createRideWithGroup({ hostUser, input }) {
  const { center, start, end } = buildDepartureWindow(
    input.departureDate,
    input.departureTime,
    input.windowMinutesBefore,
    input.windowMinutesAfter
  );

  if (center.getTime() < Date.now() - 5 * 60_000) {
    throw new AppError('Departure date and time cannot be in the past.', 400, 'PAST_DEPARTURE');
  }

  return runInTransaction(async (session) => {
    const [pickup, resolvedDest] = await Promise.all([
      validateApprovedCampusPickup(input.pickupLandmarkId, session),
      resolveRideDestination(input, session),
    ]);

    if (
      (resolvedDest.destinationLandmarkId &&
        String(pickup._id) === String(resolvedDest.destinationLandmarkId)) ||
      (pickup.normalizedName &&
        normalizeLandmarkText(resolvedDest.destinationName) === pickup.normalizedName)
    ) {
      throw new AppError(
        'Pickup point and destination must be different.',
        400,
        'SAME_LANDMARKS'
      );
    }

    const [ride] = await Ride.create(
      [
        {
          hostId: hostUser._id,
          pickupLandmarkId: pickup._id,
          destinationLandmarkId: resolvedDest.destinationLandmarkId,
          destinationName: resolvedDest.destinationName,
          destinationAddress: resolvedDest.destinationAddress,
          destinationLatitude: resolvedDest.destinationLatitude,
          destinationLongitude: resolvedDest.destinationLongitude,
          destinationPlaceId: resolvedDest.destinationPlaceId,
          destinationCoordinates: resolvedDest.destinationCoordinates,
          destinationSource: resolvedDest.destinationSource,
          destinationAliasesSnapshot: resolvedDest.destinationAliasesSnapshot,
          departureDate: input.departureDate,
          departureTime: input.departureTime,
          departureWindowStart: start,
          departureWindowEnd: end,
          totalSeats: input.totalSeats,
          availableSeats: input.totalSeats,
          totalEstimatedFare: input.totalEstimatedFare,
          currency: input.currency || 'INR',
          vehicleInfo: input.vehicleInfo || {},
          notes: input.notes || '',
          status: 'open',
        },
      ],
      { session }
    );

    const fare = calculateFareSplit(input.totalEstimatedFare, 1, input.currency || 'INR');

    const [group] = await RideGroup.create(
      [
        {
          rideId: ride._id,
          hostId: hostUser._id,
          members: [{ userId: hostUser._id, seats: 1, role: 'host', joinedAt: new Date() }],
          confirmedRiderCount: 1,
          totalFare: fare.totalFare,
          perPersonFare: fare.perPersonFare,
          fareExplanation: fare.fareExplanation,
          status: 'active',
        },
      ],
      { session }
    );

    await recordAuditLog(
      {
        actorId: hostUser._id,
        actorRole: hostUser.role,
        action: 'RIDE_CREATED',
        entityType: 'Ride',
        entityId: String(ride._id),
        metadata: {
          pickupLandmark: pickup.name,
          destinationLandmark: resolvedDest.destinationName,
          totalSeats: ride.totalSeats,
          departureDate: ride.departureDate,
          departureTime: ride.departureTime,
        },
      },
      session
    );

    return { ride, group };
  });
}

/**
 * Creates a seat request (or waitlist entry if the ride is full).
 */
export async function createSeatRequest({ passengerUser, rideId, input }) {
  return runInTransaction(async (session) => {
    const ride = await Ride.findById(rideId).session(session);
    if (!ride) {
      throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }

    if (String(ride.hostId) === String(passengerUser._id)) {
      throw new AppError('You cannot request seats on your own ride.', 400, 'SELF_REQUEST_FORBIDDEN');
    }

    if (ride.status === 'cancelled' || ride.status === 'completed') {
      throw new AppError(`Cannot request a seat on a ${ride.status} ride.`, 400, 'RIDE_CLOSED');
    }

    // Check blocking between host and passenger
    const host = await User.findById(ride.hostId).select('blockedUsers name').session(session).lean();
    const passengerBlockedHost = (passengerUser.blockedUsers || []).some(
      (id) => String(id) === String(ride.hostId)
    );
    const hostBlockedPassenger = (host?.blockedUsers || []).some(
      (id) => String(id) === String(passengerUser._id)
    );
    if (passengerBlockedHost || hostBlockedPassenger) {
      throw new AppError('You cannot request a ride with this user.', 403, 'USER_BLOCKED');
    }

    const existingActive = await RideRequest.findOne({
      rideId: ride._id,
      passengerId: passengerUser._id,
      status: { $in: ['pending', 'approved', 'waitlisted'] },
    }).session(session);

    if (existingActive) {
      throw new AppError(
        `You already have an active (${existingActive.status}) request for this ride.`,
        409,
        'DUPLICATE_REQUEST'
      );
    }

    const isFull = ride.status === 'full' || ride.availableSeats < input.seatsRequested;
    if (isFull && !input.joinWaitlistIfFull) {
      throw new AppError('Not enough seats available on this ride.', 409, 'RIDE_FULL');
    }

    const status = isFull ? 'waitlisted' : 'pending';
    const waitlistPosition = isFull ? await getNextWaitlistPosition(ride._id, session) : null;
    const passengerPickup = input.pickupLandmarkId
      ? await validateApprovedCampusPickup(input.pickupLandmarkId, session)
      : null;

    const [createdReq] = await RideRequest.create(
      [
        {
          rideId: ride._id,
          passengerId: passengerUser._id,
          seatsRequested: input.seatsRequested,
          pickupLandmarkId: passengerPickup ? passengerPickup._id : ride.pickupLandmarkId,
          message: input.message || '',
          status,
          waitlistPosition,
          matchSnapshot: input.matchSnapshot || {},
        },
      ],
      { session }
    );

    await notifyUser(
      {
        userId: ride.hostId,
        type: 'ride_request_received',
        title: isFull ? 'New waitlist request' : 'New seat request received',
        body: `${passengerUser.name} requested ${input.seatsRequested} seat(s) for your ${ride.departureDate} ${ride.departureTime} ride${
          isFull ? ` (waitlist #${waitlistPosition})` : ''
        }.`,
        relatedRideId: ride._id,
        relatedRequestId: createdReq._id,
      },
      session
    );

    return createdReq;
  });
}

/**
 * Host approves a pending seat request atomically inside a MongoDB transaction.
 * Guarantees no two concurrent approvals can oversell the last available seat.
 */
export async function approveSeatRequest({ hostUser, requestId }) {
  return runInTransaction(async (session) => {
    const reqDoc = await RideRequest.findById(requestId).session(session);
    if (!reqDoc) {
      throw new AppError('Seat request not found.', 404, 'REQUEST_NOT_FOUND');
    }

    if (reqDoc.status !== 'pending') {
      throw new AppError(
        `Only pending requests can be approved (current status: ${reqDoc.status}).`,
        409,
        'INVALID_REQUEST_STATE'
      );
    }

    // 1 & 3 & 4: Verify host ownership, open ride status, and atomically reserve seats
    const updatedRide = await Ride.findOneAndUpdate(
      {
        _id: reqDoc.rideId,
        hostId: hostUser._id,
        status: 'open',
        availableSeats: { $gte: reqDoc.seatsRequested },
      },
      {
        $inc: { availableSeats: -reqDoc.seatsRequested },
      },
      { new: true, session }
    );

    if (!updatedRide) {
      const rideCheck = await Ride.findById(reqDoc.rideId).session(session).lean();
      if (!rideCheck) {
        throw new AppError('Associated ride not found.', 404, 'RIDE_NOT_FOUND');
      }
      if (String(rideCheck.hostId) !== String(hostUser._id)) {
        throw new AppError('Only the ride host can approve requests.', 403, 'FORBIDDEN');
      }
      if (rideCheck.status !== 'open' || rideCheck.availableSeats < reqDoc.seatsRequested) {
        throw new AppError(
          'No seats remaining to approve this request.',
          409,
          'SEATS_UNAVAILABLE'
        );
      }
      throw new AppError('Unable to reserve seat.', 409, 'RESERVATION_CONFLICT');
    }

    if (updatedRide.availableSeats === 0 && updatedRide.status === 'open') {
      updatedRide.status = 'full';
      await updatedRide.save({ session });
    }

    // 5: Update request status
    reqDoc.status = 'approved';
    reqDoc.reviewedBy = hostUser._id;
    reqDoc.reviewedAt = new Date();
    await reqDoc.save({ session });

    // 6: Create or update RideGroup & recalculate fare split
    let group = await RideGroup.findOne({ rideId: updatedRide._id }).session(session);
    if (!group) {
      group = new RideGroup({
        rideId: updatedRide._id,
        hostId: updatedRide.hostId,
        members: [{ userId: updatedRide.hostId, seats: 1, role: 'host' }],
        totalFare: updatedRide.totalEstimatedFare,
      });
    }

    const existingMember = group.members.find(
      (m) => String(m.userId) === String(reqDoc.passengerId)
    );
    if (!existingMember) {
      group.members.push({
        userId: reqDoc.passengerId,
        seats: reqDoc.seatsRequested,
        role: 'member',
        joinedAt: new Date(),
      });
    } else {
      existingMember.seats = reqDoc.seatsRequested;
    }

    group.confirmedRiderCount = computeConfirmedRiderCount(group.members);
    const fare = calculateFareSplit(
      updatedRide.totalEstimatedFare,
      group.confirmedRiderCount,
      updatedRide.currency
    );
    group.totalFare = fare.totalFare;
    group.perPersonFare = fare.perPersonFare;
    group.fareExplanation = fare.fareExplanation;
    await group.save({ session });

    const passenger = await User.findById(reqDoc.passengerId).select('name').session(session).lean();

    await GroupMessage.create(
      [
        {
          groupId: group._id,
          rideId: updatedRide._id,
          senderId: hostUser._id,
          content: `${passenger?.name || 'A rider'} joined the ride group (${reqDoc.seatsRequested} seat). Updated estimated split: ${fare.formattedPerPerson}/person.`,
          messageType: 'system',
        },
      ],
      { session }
    );

    await notifyUser(
      {
        userId: reqDoc.passengerId,
        type: 'request_approved',
        title: 'Seat request approved!',
        body: `Your seat request for ${updatedRide.departureDate} at ${updatedRide.departureTime} was approved. Estimated fare split: ${fare.formattedPerPerson}/person.`,
        relatedRideId: updatedRide._id,
        relatedGroupId: group._id,
        relatedRequestId: reqDoc._id,
      },
      session
    );

    await recordAuditLog(
      {
        actorId: hostUser._id,
        actorRole: hostUser.role,
        action: 'SEAT_REQUEST_APPROVED',
        entityType: 'RideRequest',
        entityId: String(reqDoc._id),
        metadata: {
          rideId: String(updatedRide._id),
          passengerId: String(reqDoc.passengerId),
          seatsRequested: reqDoc.seatsRequested,
          remainingSeats: updatedRide.availableSeats,
          confirmedRiderCount: group.confirmedRiderCount,
        },
      },
      session
    );

    return { request: reqDoc, ride: updatedRide, group };
  });
}

/**
 * Host declines a pending or waitlisted request.
 */
export async function declineSeatRequest({ hostUser, requestId }) {
  return runInTransaction(async (session) => {
    const reqDoc = await RideRequest.findById(requestId).session(session);
    if (!reqDoc) {
      throw new AppError('Seat request not found.', 404, 'REQUEST_NOT_FOUND');
    }

    const ride = await Ride.findById(reqDoc.rideId).session(session).lean();
    if (!ride || String(ride.hostId) !== String(hostUser._id)) {
      throw new AppError('Only the ride host can decline this request.', 403, 'FORBIDDEN');
    }

    if (!['pending', 'waitlisted'].includes(reqDoc.status)) {
      throw new AppError('Only pending or waitlisted requests can be declined.', 409, 'INVALID_STATE');
    }

    const wasWaitlisted = reqDoc.status === 'waitlisted';
    reqDoc.status = 'declined';
    reqDoc.waitlistPosition = null;
    reqDoc.seatOfferedAt = null;
    reqDoc.seatOfferExpiresAt = null;
    reqDoc.reviewedBy = hostUser._id;
    reqDoc.reviewedAt = new Date();
    await reqDoc.save({ session });

    if (wasWaitlisted) {
      await recompactWaitlistPositions(ride._id, session);
    }

    await notifyUser(
      {
        userId: reqDoc.passengerId,
        type: 'request_declined',
        title: 'Seat request declined',
        body: `Your request for the ${ride.departureDate} ${ride.departureTime} ride was declined by the host.`,
        relatedRideId: ride._id,
        relatedRequestId: reqDoc._id,
      },
      session
    );

    await recordAuditLog(
      {
        actorId: hostUser._id,
        actorRole: hostUser.role,
        action: 'SEAT_REQUEST_DECLINED',
        entityType: 'RideRequest',
        entityId: String(reqDoc._id),
        metadata: { rideId: String(ride._id) },
      },
      session
    );

    return reqDoc;
  });
}

/**
 * Waitlisted student atomically claims a newly released seat.
 */
export async function claimWaitlistedSeat({ passengerUser, requestId }) {
  return runInTransaction(async (session) => {
    const reqDoc = await RideRequest.findById(requestId).session(session);
    if (!reqDoc) {
      throw new AppError('Waitlist request not found.', 404, 'REQUEST_NOT_FOUND');
    }
    if (String(reqDoc.passengerId) !== String(passengerUser._id)) {
      throw new AppError('You can only claim your own waitlist offer.', 403, 'FORBIDDEN');
    }
    if (reqDoc.status !== 'waitlisted') {
      throw new AppError('This request is no longer on the waitlist.', 409, 'INVALID_STATE');
    }

    const now = new Date();
    const hasActiveOffer =
      reqDoc.seatOfferedAt && (!reqDoc.seatOfferExpiresAt || reqDoc.seatOfferExpiresAt > now);
    if (!hasActiveOffer && reqDoc.waitlistPosition !== 1) {
      throw new AppError(
        'A seat has not been offered to your waitlist position yet.',
        409,
        'WAITLIST_NOT_OFFERED'
      );
    }

    const updatedRide = await Ride.findOneAndUpdate(
      {
        _id: reqDoc.rideId,
        status: 'open',
        availableSeats: { $gte: reqDoc.seatsRequested },
      },
      { $inc: { availableSeats: -reqDoc.seatsRequested } },
      { new: true, session }
    );

    if (!updatedRide) {
      throw new AppError(
        'Sorry, that released seat has already been claimed.',
        409,
        'SEATS_UNAVAILABLE'
      );
    }

    if (updatedRide.availableSeats === 0) {
      updatedRide.status = 'full';
      await updatedRide.save({ session });
    }

    reqDoc.status = 'approved';
    reqDoc.waitlistPosition = null;
    reqDoc.seatOfferedAt = null;
    reqDoc.seatOfferExpiresAt = null;
    reqDoc.reviewedAt = now;
    await reqDoc.save({ session });

    const group = await RideGroup.findOne({ rideId: updatedRide._id }).session(session);
    if (group) {
      const exists = group.members.some((m) => String(m.userId) === String(passengerUser._id));
      if (!exists) {
        group.members.push({
          userId: passengerUser._id,
          seats: reqDoc.seatsRequested,
          role: 'member',
          joinedAt: now,
        });
      }
      group.confirmedRiderCount = computeConfirmedRiderCount(group.members);
      const fare = calculateFareSplit(
        updatedRide.totalEstimatedFare,
        group.confirmedRiderCount,
        updatedRide.currency
      );
      group.totalFare = fare.totalFare;
      group.perPersonFare = fare.perPersonFare;
      group.fareExplanation = fare.fareExplanation;
      await group.save({ session });
    }

    await recompactWaitlistPositions(updatedRide._id, session);

    await notifyUser(
      {
        userId: updatedRide.hostId,
        type: 'request_approved',
        title: 'Waitlisted rider claimed released seat',
        body: `${passengerUser.name} claimed the open seat for ${updatedRide.departureDate} at ${updatedRide.departureTime}.`,
        relatedRideId: updatedRide._id,
        relatedGroupId: group?._id || null,
        relatedRequestId: reqDoc._id,
      },
      session
    );

    await recordAuditLog(
      {
        actorId: passengerUser._id,
        actorRole: passengerUser.role,
        action: 'WAITLIST_SEAT_CLAIMED',
        entityType: 'RideRequest',
        entityId: String(reqDoc._id),
        metadata: { rideId: String(updatedRide._id), remainingSeats: updatedRide.availableSeats },
      },
      session
    );

    return { request: reqDoc, ride: updatedRide, group };
  });
}

/**
 * Passenger cancels a pending, waitlisted, or approved request.
 * If approved, safely releases seat(s), updates RideGroup + fare split, and promotes next waitlisted user.
 */
export async function cancelPassengerRequest({ user, requestId }) {
  return runInTransaction(async (session) => {
    const reqDoc = await RideRequest.findById(requestId).session(session);
    if (!reqDoc) {
      throw new AppError('Request not found.', 404, 'REQUEST_NOT_FOUND');
    }

    const ride = await Ride.findById(reqDoc.rideId).session(session);
    if (!ride) {
      throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }

    const isOwner = String(reqDoc.passengerId) === String(user._id);
    const isHost = String(ride.hostId) === String(user._id);
    if (!isOwner && !isHost) {
      throw new AppError('Not authorized to cancel this request.', 403, 'FORBIDDEN');
    }

    if (!['pending', 'waitlisted', 'approved'].includes(reqDoc.status)) {
      throw new AppError(`Request is already ${reqDoc.status}.`, 409, 'INVALID_STATE');
    }

    if (ride.status === 'completed' || ride.status === 'cancelled') {
      throw new AppError(`Cannot modify requests on a ${ride.status} ride.`, 400, 'RIDE_CLOSED');
    }

    const prevStatus = reqDoc.status;
    reqDoc.status = 'cancelled';
    reqDoc.waitlistPosition = null;
    reqDoc.seatOfferedAt = null;
    reqDoc.seatOfferExpiresAt = null;
    reqDoc.cancelledAt = new Date();
    await reqDoc.save({ session });

    if (isOwner) {
      await User.findByIdAndUpdate(
        user._id,
        { $inc: { cancelledRequestsCount: 1 } },
        { session }
      );
    }

    if (prevStatus === 'waitlisted') {
      await recompactWaitlistPositions(ride._id, session);
    }

    if (prevStatus === 'approved') {
      const updatedRide = await Ride.findByIdAndUpdate(
        ride._id,
        {
          $inc: { availableSeats: reqDoc.seatsRequested },
          $set: { status: 'open' },
        },
        { new: true, session }
      );

      const group = await RideGroup.findOne({ rideId: ride._id }).session(session);
      if (group) {
        group.members = group.members.filter(
          (m) => String(m.userId) !== String(reqDoc.passengerId)
        );
        group.confirmedRiderCount = computeConfirmedRiderCount(group.members);
        const fare = calculateFareSplit(
          updatedRide.totalEstimatedFare,
          group.confirmedRiderCount,
          updatedRide.currency
        );
        group.totalFare = fare.totalFare;
        group.perPersonFare = fare.perPersonFare;
        group.fareExplanation = fare.fareExplanation;
        await group.save({ session });

        await GroupMessage.create(
          [
            {
              groupId: group._id,
              rideId: ride._id,
              senderId: user._id,
              content: `A confirmed member left the ride. Updated estimated split: ${fare.formattedPerPerson}/person.`,
              messageType: 'system',
            },
          ],
          { session }
        );
      }

      if (isOwner) {
        await notifyUser(
          {
            userId: ride.hostId,
            type: 'ride_updated',
            title: 'Confirmed passenger cancelled',
            body: `${user.name} cancelled their seat on ${ride.departureDate} at ${ride.departureTime}. ${reqDoc.seatsRequested} seat(s) released.`,
            relatedRideId: ride._id,
            relatedGroupId: group?._id || null,
          },
          session
        );
      }

      await offerSeatToNextWaitlisted(updatedRide, session);
    }

    await recordAuditLog(
      {
        actorId: user._id,
        actorRole: user.role,
        action: prevStatus === 'approved' ? 'CONFIRMED_SEAT_RELEASED' : 'REQUEST_CANCELLED',
        entityType: 'RideRequest',
        entityId: String(reqDoc._id),
        metadata: { rideId: String(ride._id), previousStatus: prevStatus },
      },
      session
    );

    return reqDoc;
  });
}

/**
 * Host cancels a ride, releasing all reservations and notifying affected passengers.
 */
export async function cancelRideByHost({ hostUser, rideId, reason }) {
  return runInTransaction(async (session) => {
    const ride = await Ride.findById(rideId).session(session);
    if (!ride) {
      throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }
    if (String(ride.hostId) !== String(hostUser._id) && hostUser.role !== 'admin') {
      throw new AppError('Only the ride host can cancel this ride.', 403, 'FORBIDDEN');
    }
    if (ride.status === 'cancelled' || ride.status === 'completed') {
      throw new AppError(`Ride is already ${ride.status}.`, 409, 'INVALID_STATE');
    }

    ride.status = 'cancelled';
    ride.cancellationReason = reason;
    ride.cancelledAt = new Date();
    await ride.save({ session });

    const group = await RideGroup.findOneAndUpdate(
      { rideId: ride._id },
      { $set: { status: 'cancelled' } },
      { new: true, session }
    );

    const affectedRequests = await RideRequest.find({
      rideId: ride._id,
      status: { $in: ['pending', 'approved', 'waitlisted'] },
    }).session(session);

    if (affectedRequests.length > 0) {
      await RideRequest.updateMany(
        { _id: { $in: affectedRequests.map((r) => r._id) } },
        {
          $set: {
            status: 'cancelled',
            waitlistPosition: null,
            cancelledAt: new Date(),
          },
        },
        { session }
      );

      await notifyMany(
        affectedRequests.map((r) => ({
          userId: r.passengerId,
          type: 'ride_cancelled',
          title: 'Ride cancelled by host',
          body: `The ride on ${ride.departureDate} at ${ride.departureTime} was cancelled (${reason}). Your seat reservation was released.`,
          relatedRideId: ride._id,
          relatedGroupId: group?._id || null,
          relatedRequestId: r._id,
        })),
        session
      );
    }

    await User.findByIdAndUpdate(ride.hostId, { $inc: { cancelledRidesCount: 1 } }, { session });

    await recordAuditLog(
      {
        actorId: hostUser._id,
        actorRole: hostUser.role,
        action: 'RIDE_CANCELLED',
        entityType: 'Ride',
        entityId: String(ride._id),
        metadata: { reason, affectedCount: affectedRequests.length },
      },
      session
    );

    return { ride, affectedCount: affectedRequests.length };
  });
}

/**
 * Host marks a ride as completed, updating completed counts and unlocking ratings.
 */
export async function completeRideByHost({ hostUser, rideId }) {
  return runInTransaction(async (session) => {
    const ride = await Ride.findById(rideId).session(session);
    if (!ride) {
      throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }
    if (String(ride.hostId) !== String(hostUser._id)) {
      throw new AppError('Only the ride host can mark this ride completed.', 403, 'FORBIDDEN');
    }
    if (ride.status === 'cancelled' || ride.status === 'completed') {
      throw new AppError(`Ride is already ${ride.status}.`, 409, 'INVALID_STATE');
    }

    ride.status = 'completed';
    ride.completedAt = new Date();
    await ride.save({ session });

    const group = await RideGroup.findOneAndUpdate(
      { rideId: ride._id },
      { $set: { status: 'completed' } },
      { new: true, session }
    );

    const memberIds = (group?.members || []).map((m) => m.userId);
    if (memberIds.length > 0) {
      await User.updateMany(
        { _id: { $in: memberIds } },
        { $inc: { completedRidesCount: 1 } },
        { session }
      );
    }

    const passengerIds = memberIds.filter((id) => String(id) !== String(ride.hostId));
    await notifyMany(
      passengerIds.map((uid) => ({
        userId: uid,
        type: 'ride_updated',
        title: 'Ride completed — share your rating',
        body: `Your ride on ${ride.departureDate} is marked completed. You can now rate your host and co-riders.`,
        relatedRideId: ride._id,
        relatedGroupId: group?._id || null,
      })),
      session
    );

    await recordAuditLog(
      {
        actorId: hostUser._id,
        actorRole: hostUser.role,
        action: 'RIDE_COMPLETED',
        entityType: 'Ride',
        entityId: String(ride._id),
        metadata: { memberCount: memberIds.length },
      },
      session
    );

    return { ride, group };
  });
}
