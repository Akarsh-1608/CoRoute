import RideRequest from '@/models/RideRequest.js';
import { notifyUser } from './notificationService.js';

/**
 * Returns the next 1-based waitlist queue position for a ride.
 */
export async function getNextWaitlistPosition(rideId, session = null) {
  const query = RideRequest.findOne({ rideId, status: 'waitlisted' })
    .sort({ waitlistPosition: -1 })
    .select('waitlistPosition');
  if (session) query.session(session);
  const last = await query.lean();
  return (last?.waitlistPosition || 0) + 1;
}

/**
 * Re-indexes remaining waitlisted requests sequentially starting from 1.
 */
export async function recompactWaitlistPositions(rideId, session = null) {
  const query = RideRequest.find({ rideId, status: 'waitlisted' }).sort({
    waitlistPosition: 1,
    createdAt: 1,
  });
  if (session) query.session(session);
  const list = await query;

  for (let i = 0; i < list.length; i += 1) {
    const newPos = i + 1;
    if (list[i].waitlistPosition !== newPos) {
      list[i].waitlistPosition = newPos;
      await list[i].save({ session });
      await notifyUser(
        {
          userId: list[i].passengerId,
          type: 'waitlist_position_changed',
          title: 'Waitlist position updated',
          body: `You are now #${newPos} on the waitlist for this ride.`,
          relatedRideId: rideId,
          relatedRequestId: list[i]._id,
        },
        session
      );
    }
  }
}

/**
 * When a seat opens on a ride, offers the released seat to the earliest eligible
 * waitlisted student (who can then claim it atomically).
 */
export async function offerSeatToNextWaitlisted(ride, session = null) {
  if (!ride || ride.status !== 'open' || ride.availableSeats <= 0) {
    return null;
  }

  const now = new Date();
  const query = RideRequest.findOne({
    rideId: ride._id,
    status: 'waitlisted',
    seatsRequested: { $lte: ride.availableSeats },
    $or: [{ seatOfferExpiresAt: null }, { seatOfferExpiresAt: { $lte: now } }],
  }).sort({ waitlistPosition: 1, createdAt: 1 });

  if (session) query.session(session);
  const nextReq = await query;
  if (!nextReq) return null;

  nextReq.seatOfferedAt = now;
  nextReq.seatOfferExpiresAt = new Date(now.getTime() + 30 * 60 * 1000);
  await nextReq.save({ session });

  await notifyUser(
    {
      userId: nextReq.passengerId,
      type: 'waitlist_promoted',
      title: 'A seat just opened up!',
      body: `A seat is available on your waitlisted ride for ${ride.departureDate} at ${ride.departureTime}. Claim it within 30 minutes before it passes to the next rider.`,
      relatedRideId: ride._id,
      relatedRequestId: nextReq._id,
    },
    session
  );

  return nextReq;
}
