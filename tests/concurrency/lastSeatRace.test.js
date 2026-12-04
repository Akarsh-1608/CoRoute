import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import {
  createRideWithGroup,
  createSeatRequest,
  approveSeatRequest,
  cancelPassengerRequest,
  claimWaitlistedSeat,
} from '@/services/bookingService.js';
import User from '@/models/User.js';
import Landmark from '@/models/Landmark.js';
import Ride from '@/models/Ride.js';
import RideRequest from '@/models/RideRequest.js';
import RideGroup from '@/models/RideGroup.js';

describe('Concurrency: Last-Seat Race Condition Protection', () => {
  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
  });

  it('allows exactly ONE approval when multiple requests compete concurrently for the final seat', async () => {
    const [host, p1, p2, p3, p4] = await User.create([
      { name: 'Host', email: 'host@campus.edu', passwordHash: 'hash', isVerified: true },
      { name: 'Passenger 1', email: 'p1@campus.edu', passwordHash: 'hash', isVerified: true },
      { name: 'Passenger 2', email: 'p2@campus.edu', passwordHash: 'hash', isVerified: true },
      { name: 'Passenger 3', email: 'p3@campus.edu', passwordHash: 'hash', isVerified: true },
      { name: 'Passenger 4', email: 'p4@campus.edu', passwordHash: 'hash', isVerified: true },
    ]);

    const pickup = await Landmark.create({
      name: 'Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      latitude: 22.3149,
      longitude: 87.3105,
    });
    const dest = await Landmark.create({
      name: 'Kolkata Airport',
      category: 'airport',
      isDestination: true,
      latitude: 22.652,
      longitude: 88.4463,
    });

    const { ride, group } = await createRideWithGroup({
      hostUser: host,
      input: {
        pickupLandmarkId: String(pickup._id),
        destinationLandmarkId: String(dest._id),
        departureDate: '2027-06-15',
        departureTime: '15:00',
        windowMinutesBefore: 30,
        windowMinutesAfter: 30,
        totalSeats: 1, // Only ONE seat available!
        totalEstimatedFare: 1000,
        currency: 'INR',
      },
    });

    const [r1, r2, r3, r4] = await Promise.all(
      [p1, p2, p3, p4].map((passenger) =>
        createSeatRequest({
          passengerUser: passenger,
          rideId: String(ride._id),
          input: { seatsRequested: 1, joinWaitlistIfFull: true },
        })
      )
    );

    // Concurrent race: host attempts to approve all 4 pending requests simultaneously
    const results = await Promise.allSettled([
      approveSeatRequest({ hostUser: host, requestId: String(r1._id) }),
      approveSeatRequest({ hostUser: host, requestId: String(r2._id) }),
      approveSeatRequest({ hostUser: host, requestId: String(r3._id) }),
      approveSeatRequest({ hostUser: host, requestId: String(r4._id) }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(3);

    const updatedRide = await Ride.findById(ride._id).lean();
    expect(updatedRide.availableSeats).toBe(0);
    expect(updatedRide.status).toBe('full');

    const updatedGroup = await RideGroup.findById(group._id).lean();
    expect(updatedGroup.members.length).toBe(2); // Host + exactly 1 passenger
    expect(updatedGroup.confirmedRiderCount).toBe(2);
    expect(updatedGroup.perPersonFare).toBe(500);

    const approvedCount = await RideRequest.countDocuments({
      rideId: ride._id,
      status: 'approved',
    });
    expect(approvedCount).toBe(1);
  });

  it('prevents multiple waitlisted students from claiming the same released seat', async () => {
    const [host, p1, w1, w2] = await User.create([
      { name: 'Host', email: 'host2@campus.edu', passwordHash: 'hash', isVerified: true },
      { name: 'Confirmed', email: 'c@campus.edu', passwordHash: 'hash', isVerified: true },
      { name: 'Waitlist 1', email: 'w1@campus.edu', passwordHash: 'hash', isVerified: true },
      { name: 'Waitlist 2', email: 'w2@campus.edu', passwordHash: 'hash', isVerified: true },
    ]);

    const pickup = await Landmark.create({
      name: 'Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      latitude: 22.3149,
      longitude: 87.3105,
    });
    const dest = await Landmark.create({
      name: 'Howrah Station',
      category: 'railway_station',
      isDestination: true,
      latitude: 22.5839,
      longitude: 88.3426,
    });

    const { ride } = await createRideWithGroup({
      hostUser: host,
      input: {
        pickupLandmarkId: String(pickup._id),
        destinationLandmarkId: String(dest._id),
        departureDate: '2027-06-20',
        departureTime: '18:00',
        windowMinutesBefore: 30,
        windowMinutesAfter: 30,
        totalSeats: 1,
        totalEstimatedFare: 800,
        currency: 'INR',
      },
    });

    const reqP1 = await createSeatRequest({
      passengerUser: p1,
      rideId: String(ride._id),
      input: { seatsRequested: 1, joinWaitlistIfFull: true },
    });
    await approveSeatRequest({ hostUser: host, requestId: String(reqP1._id) });

    // Ride is now full -> w1 and w2 join waitlist
    const reqW1 = await createSeatRequest({
      passengerUser: w1,
      rideId: String(ride._id),
      input: { seatsRequested: 1, joinWaitlistIfFull: true },
    });
    const reqW2 = await createSeatRequest({
      passengerUser: w2,
      rideId: String(ride._id),
      input: { seatsRequested: 1, joinWaitlistIfFull: true },
    });
    expect(reqW1.status).toBe('waitlisted');
    expect(reqW2.status).toBe('waitlisted');

    // p1 cancels -> seat released & offered to w1
    await cancelPassengerRequest({ user: p1, requestId: String(reqP1._id) });

    // Even if both w1 and w2 race to claim simultaneously, at most w1 succeeds and w2 is rejected
    const claimResults = await Promise.allSettled([
      claimWaitlistedSeat({ passengerUser: w1, requestId: String(reqW1._id) }),
      claimWaitlistedSeat({ passengerUser: w2, requestId: String(reqW2._id) }),
    ]);

    const succeeded = claimResults.filter((r) => r.status === 'fulfilled');
    expect(succeeded.length).toBe(1);

    const finalRide = await Ride.findById(ride._id).lean();
    expect(finalRide.availableSeats).toBe(0);
    expect(finalRide.status).toBe('full');
  });
});
