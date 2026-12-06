import Ride from '@/models/Ride.js';
import RideGroup from '@/models/RideGroup.js';
import { notifyUser } from './notificationService.js';

/**
 * Finds rides departing within the next `horizonMinutes` (default 120 min)
 * and sends idempotent upcoming departure reminders to all confirmed members.
 */
export async function dispatchUpcomingRideReminders(horizonMinutes = 120) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + horizonMinutes * 60_000);

  const upcomingRides = await Ride.find({
    status: { $in: ['open', 'full'] },
    departureWindowStart: { $gte: now, $lte: cutoff },
  })
    .populate('pickupLandmarkId', 'name')
    .populate('destinationLandmarkId', 'name')
    .lean();

  let sentCount = 0;

  for (const ride of upcomingRides) {
    const group = await RideGroup.findOne({ rideId: ride._id, status: 'active' }).lean();
    if (!group) continue;

    for (const member of group.members || []) {
      const dedupeKey = `reminder:${ride._id}:${member.userId}:${horizonMinutes}`;
      const created = await notifyUser({
        userId: member.userId,
        type: 'ride_reminder',
        title: `Upcoming ride at ${ride.departureTime}`,
        body: `Reminder: Your ride from ${ride.pickupLandmarkId?.name || 'campus'} to ${
          ride.destinationLandmarkId?.name || ride.destinationName || 'destination'
        } departs around ${ride.departureTime} on ${ride.departureDate}.`,
        relatedRideId: ride._id,
        relatedGroupId: group._id,
        dedupeKey,
      });
      if (created) sentCount += 1;
    }
  }

  return { scannedRides: upcomingRides.length, sentCount };
}
