import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import { GET as listLandmarksRoute } from '@/app/api/landmarks/route.js';
import { POST as resolveLandmarkRoute } from '@/app/api/landmarks/resolve/route.js';
import { POST as registerRoute } from '@/app/api/auth/register/route.js';
import { POST as verifyEmailRoute } from '@/app/api/auth/verify-email/route.js';
import { GET as getRidesRoute, POST as createRideRoute } from '@/app/api/rides/route.js';
import { POST as matchRidesRoute } from '@/app/api/rides/match/route.js';
import Landmark from '@/models/Landmark.js';

function jsonReq(url, body, cookie = '') {
  return new Request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

function getReq(url, cookie = '') {
  return new Request(url, {
    method: 'GET',
    headers: cookie ? { cookie } : {},
  });
}

function extractCookie(response) {
  const raw = response.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

describe('Integration: Location Autocomplete, Two-Stage Resolution, Ride Creation & Search', () => {
  let mainGate;
  let hostelGate;
  let airport;
  let howrahStation;
  let sealdahStation;

  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
    [mainGate, hostelGate, airport, howrahStation, sealdahStation] = await Landmark.create([
      {
        name: 'Campus Main Gate',
        category: 'campus_gate',
        isCampusPickup: true,
        isDestination: false,
        latitude: 22.3149,
        longitude: 87.3105,
        aliases: ['Main Gate', 'Gate 1'],
        address: 'Main Campus Entrance Rd, Security Gate 1',
        description: 'Primary campus security gate pickup bay.',
      },
      {
        name: 'Hostel Gate (LBS Hall)',
        category: 'hostel',
        isCampusPickup: true,
        isDestination: false,
        latitude: 22.3212,
        longitude: 87.3041,
        aliases: ['Hostel Gate', 'LBS Gate'],
        address: 'North Residential Zone, LBS Hall Entrance',
        description: 'North residential hostel pickup point.',
      },
      {
        name: 'Netaji Subhas Chandra Bose International Airport',
        category: 'airport',
        isCampusPickup: false,
        isDestination: true,
        latitude: 22.652,
        longitude: 88.4463,
        aliases: ['CCU', 'Kolkata Airport', 'Dum Dum Airport'],
        address: 'Airport Service Rd, Dum Dum, Kolkata 700052',
        description: 'Kolkata International Airport Terminal 2 departures.',
      },
      {
        name: 'Howrah Junction Railway Station',
        category: 'railway_station',
        isCampusPickup: false,
        isDestination: true,
        latitude: 22.5839,
        longitude: 88.3426,
        aliases: ['HWH', 'Howrah Station'],
        address: 'Station Rd, Howrah, West Bengal 711101',
        description: 'Main Howrah rail terminal concourse.',
      },
      {
        name: 'Sealdah Railway Station',
        category: 'railway_station',
        isCampusPickup: false,
        isDestination: true,
        latitude: 22.5674,
        longitude: 88.3712,
        aliases: ['SDAH', 'Sealdah Station'],
        address: 'Beliaghata Main Rd, Sealdah, Kolkata 700014',
        description: 'Central Kolkata railway terminal.',
      },
    ]);
  });

  async function createVerifiedStudent(name, email) {
    const regRes = await registerRoute(
      jsonReq('http://localhost/api/auth/register', {
        name,
        email,
        password: 'StrongPassword123',
      })
    );
    const regJson = await regRes.json();
    const verRes = await verifyEmailRoute(
      jsonReq('http://localhost/api/auth/verify-email', {
        token: regJson.data.devVerificationToken,
      })
    );
    return extractCookie(verRes);
  }

  it('1 & 2. Typing and selecting approved campus pickup suggestions returns name, address, and coordinates', async () => {
    const res = await listLandmarksRoute(
      getReq('http://localhost/api/landmarks?campusPickup=true&q=LBS')
    );
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.data.landmarks.length).toBe(1);
    expect(json.data.landmarks[0].name).toBe('Hostel Gate (LBS Hall)');
    expect(json.data.landmarks[0].address).toContain('North Residential Zone');
    expect(json.data.landmarks[0].latitude).toBeCloseTo(22.3212, 4);
    expect(json.data.landmarks[0].isCampusPickup).toBe(true);
  });

  it('4 & 5. Searches unseen alias and flags ambiguous destination for confirmation', async () => {
    // Unseen phrasing ("Netaji Subhas Airport")
    const unseenRes = await resolveLandmarkRoute(
      jsonReq('http://localhost/api/landmarks/resolve', {
        query: 'Netaji Subhas Airport',
        useAi: false,
      })
    );
    const unseenJson = await unseenRes.json();
    expect(unseenRes.status).toBe(200);
    expect(unseenJson.data.candidates[0].landmarkId).toBe(String(airport._id));
    expect(unseenJson.data.candidates[0].address).toContain('Dum Dum');

    // Ambiguous query ("Station") returns both Howrah and Sealdah requiring confirmation
    const ambRes = await resolveLandmarkRoute(
      jsonReq('http://localhost/api/landmarks/resolve', {
        query: 'Station',
        useAi: false,
      })
    );
    const ambJson = await ambRes.json();
    expect(ambRes.status).toBe(200);
    expect(ambJson.data.needsConfirmation).toBe(true);
    expect(ambJson.data.isAmbiguous).toBe(true);
    const ids = ambJson.data.candidates.map((c) => c.landmarkId);
    expect(ids).toContain(String(howrahStation._id));
    expect(ids).toContain(String(sealdahStation._id));
  });

  it('3, 6 & 7. Creates a ride with selected locations, ignores spoofed client coordinates, and searches using selected pickup & destination', async () => {
    const cookie = await createVerifiedStudent('Aarav Student', 'aarav.auto@campus.edu');

    // Simulate creating a ride where client sends selected IDs (and even spoofed coordinates that server must ignore)
    const createRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(mainGate._id),
          destinationLandmarkId: String(airport._id),
          latitude: 99.999,
          longitude: -99.999,
          departureDate: '2027-08-15',
          departureTime: '14:30',
          totalSeats: 3,
          totalEstimatedFare: 1500,
        },
        cookie
      )
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.data.ride.pickupLandmarkId).toBe(String(mainGate._id));
    expect(createdJson.data.ride.destinationLandmarkId).toBe(String(airport._id));

    // Create a second ride from Hostel Gate to Howrah to ensure filtering/ranking differentiates them
    await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(hostelGate._id),
          destinationLandmarkId: String(howrahStation._id),
          departureDate: '2027-08-15',
          departureTime: '18:00',
          totalSeats: 2,
          totalEstimatedFare: 1000,
        },
        cookie
      )
    );

    // Search via Stage 2 match using confirmed destination + preferred campus pickup
    const matchRes = await matchRidesRoute(
      jsonReq('http://localhost/api/rides/match', {
        destinationLandmarkId: String(airport._id),
        preferredPickupLandmarkId: String(mainGate._id),
        departureDate: '2027-08-15',
        desiredTime: '14:30',
      })
    );
    const matchJson = await matchRes.json();
    expect(matchRes.status).toBe(200);
    expect(matchJson.data.rides.length).toBe(1);
    expect(matchJson.data.rides[0].pickupLandmarkId.latitude).toBeCloseTo(22.3149, 4);
    expect(matchJson.data.rides[0].destinationLandmarkId.latitude).toBeCloseTo(22.652, 4);
    expect(matchJson.data.rides[0].match.finalScore).toBe(100);

    // Clear destination & search by pickup filter only (GET /api/rides?pickupId=...)
    const listRes = await getRidesRoute(
      getReq(`http://localhost/api/rides?pickupId=${String(hostelGate._id)}`)
    );
    const listJson = await listRes.json();
    expect(listRes.status).toBe(200);
    expect(listJson.data.rides.length).toBe(1);
    expect(listJson.data.rides[0].destinationLandmarkId.name).toBe('Howrah Junction Railway Station');
  });
});
