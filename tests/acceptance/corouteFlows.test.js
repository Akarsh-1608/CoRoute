import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import { POST as resolveLandmarkRoute } from '@/app/api/landmarks/resolve/route.js';
import { POST as matchRidesRoute } from '@/app/api/rides/match/route.js';
import {
  createRideWithGroup,
  createSeatRequest,
  approveSeatRequest,
} from '@/services/bookingService.js';
import Landmark from '@/models/Landmark.js';
import User from '@/models/User.js';
import RideGroup from '@/models/RideGroup.js';

describe('Acceptance: End-to-End CoRoute Differentiating Scenarios', () => {
  let pickup;
  let airport;
  let howrah;
  let sealdah;

  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
    pickup = await Landmark.create({
      name: 'Campus Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      latitude: 22.3149,
      longitude: 87.3105,
    });
    airport = await Landmark.create({
      name: 'Netaji Subhas Chandra Bose International Airport',
      category: 'airport',
      isDestination: true,
      latitude: 22.652,
      longitude: 88.4463,
      aliases: ['CCU', 'Kolkata Airport', 'Dum Dum Airport'],
    });
    howrah = await Landmark.create({
      name: 'Howrah Junction Railway Station',
      category: 'railway_station',
      isDestination: true,
      latitude: 22.5839,
      longitude: 88.3426,
      aliases: ['HWH', 'Howrah Station'],
    });
    sealdah = await Landmark.create({
      name: 'Sealdah Railway Station',
      category: 'railway_station',
      isDestination: true,
      latitude: 22.5674,
      longitude: 88.3712,
      aliases: ['SDAH', 'Sealdah Station'],
    });
  });

  it('Scenario 1 & 2: Ambiguous station requires confirmation; unseen phrasing surfaces fuzzy candidate', async () => {
    const ambRes = await resolveLandmarkRoute(
      new Request('http://localhost/api/landmarks/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Station', useAi: false }),
      })
    );
    const ambJson = await ambRes.json();
    expect(ambRes.status).toBe(200);
    expect(ambJson.data.needsConfirmation).toBe(true);
    expect(ambJson.data.candidates.length).toBeGreaterThanOrEqual(2);

    // Unseen phrasing ("Netaji Subhas Airport") should resolve to Airport with confirmation
    const unseenRes = await resolveLandmarkRoute(
      new Request('http://localhost/api/landmarks/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'Netaji Subhas Airport', useAi: false }),
      })
    );
    const unseenJson = await unseenRes.json();
    expect(unseenRes.status).toBe(200);
    expect(unseenJson.data.candidates[0].landmarkId).toBe(String(airport._id));
  });

  it('Scenario 3 & 6: Excludes incompatible departure time window and recalculates fare split after approval', async () => {
    const [host, p1, p2] = await User.create([
      { name: 'Host', email: 'h@campus.edu', passwordHash: 'h', isVerified: true },
      { name: 'Rider 1', email: 'r1@campus.edu', passwordHash: 'h', isVerified: true },
      { name: 'Rider 2', email: 'r2@campus.edu', passwordHash: 'h', isVerified: true },
    ]);

    const { ride: afternoonRide } = await createRideWithGroup({
      hostUser: host,
      input: {
        pickupLandmarkId: String(pickup._id),
        destinationLandmarkId: String(airport._id),
        departureDate: '2027-07-01',
        departureTime: '14:00',
        windowMinutesBefore: 30,
        windowMinutesAfter: 30,
        totalSeats: 3,
        totalEstimatedFare: 1500,
      },
    });

    await createRideWithGroup({
      hostUser: host,
      input: {
        pickupLandmarkId: String(pickup._id),
        destinationLandmarkId: String(airport._id),
        departureDate: '2027-07-01',
        departureTime: '06:00', // Incompatible with 14:00 search
        windowMinutesBefore: 30,
        windowMinutesAfter: 30,
        totalSeats: 3,
        totalEstimatedFare: 1500,
      },
    });

    const matchRes = await matchRidesRoute(
      new Request('http://localhost/api/rides/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationLandmarkId: String(airport._id),
          departureDate: '2027-07-01',
          desiredTime: '14:15',
          windowMinutes: 60,
          preferredPickupLandmarkId: String(pickup._id),
        }),
      })
    );
    const matchJson = await matchRes.json();
    expect(matchRes.status).toBe(200);
    expect(matchJson.data.rides.length).toBe(1);
    expect(matchJson.data.rides[0].id).toBe(String(afternoonRide._id));

    // Approve 2 passengers -> 1500 / 3 = 500 per person
    const req1 = await createSeatRequest({
      passengerUser: p1,
      rideId: String(afternoonRide._id),
      input: { seatsRequested: 1 },
    });
    const req2 = await createSeatRequest({
      passengerUser: p2,
      rideId: String(afternoonRide._id),
      input: { seatsRequested: 1 },
    });
    await approveSeatRequest({ hostUser: host, requestId: String(req1._id) });
    await approveSeatRequest({ hostUser: host, requestId: String(req2._id) });

    const group = await RideGroup.findOne({ rideId: afternoonRide._id }).lean();
    expect(group.confirmedRiderCount).toBe(3);
    expect(group.perPersonFare).toBe(500);
  });
});
