import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import { POST as registerRoute } from '@/app/api/auth/register/route.js';
import { POST as verifyEmailRoute } from '@/app/api/auth/verify-email/route.js';
import { GET as autocompleteRoute } from '@/app/api/places/autocomplete/route.js';
import { GET as reverseGeocodeRoute } from '@/app/api/places/reverse/route.js';
import { GET as landmarksRoute } from '@/app/api/landmarks/route.js';
import { POST as createRideRoute } from '@/app/api/rides/route.js';
import { GET as rideDetailRoute, PATCH as updateRideRoute } from '@/app/api/rides/[id]/route.js';
import { POST as matchRidesRoute } from '@/app/api/rides/match/route.js';
import {
  GET as adminListPickupsRoute,
  POST as adminCreatePickupRoute,
} from '@/app/api/admin/pickup-points/route.js';
import { PATCH as adminPatchPickupRoute } from '@/app/api/admin/pickup-points/[id]/route.js';
import Landmark from '@/models/Landmark.js';
import User from '@/models/User.js';

function jsonReq(url, body, cookie = '', method = 'POST') {
  return new Request(url, {
    method,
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

describe('Integration: Approved Campus Pickups vs Unrestricted Destinations', () => {
  const originalFetch = globalThis.fetch;

  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  async function createVerifiedUser(email, role = 'student') {
    const regRes = await registerRoute(
      jsonReq('http://localhost/api/auth/register', {
        name: role === 'admin' ? 'Campus Admin' : 'Verified Student',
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
    if (role === 'admin') {
      await User.updateOne({ email }, { $set: { role: 'admin', isVerified: true } });
    }
    return extractCookie(verRes);
  }

  it('allows approved campus pickup selection & Kolkata Airport destination without admin approval', async () => {
    const approvedPickup = await Landmark.create({
      name: 'Main Campus Gate 1',
      category: 'campus_gate',
      isCampusPickup: true,
      approvalStatus: 'approved',
      isDestination: false,
      latitude: 22.3149,
      longitude: 87.3105,
      isActive: true,
    });

    const studentCookie = await createVerifiedUser('traveler@example.com');

    // 1. User sees approved campus pickup point
    const pickupRes = await autocompleteRoute(
      getReq('http://localhost/api/places/autocomplete?mode=pickup')
    );
    const pickupJson = await pickupRes.json();
    expect(pickupRes.status).toBe(200);
    expect(pickupJson.data.suggestions.map((s) => s.name)).toEqual(['Main Campus Gate 1']);

    // 2. User enters geocoded "Kolkata Airport" as destination with no admin approval required
    const rideRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(approvedPickup._id),
          destinationName: 'Kolkata Airport',
          destinationAddress: 'Jessore Rd, Dum Dum, Kolkata',
          destinationLatitude: 22.652,
          destinationLongitude: 88.4463,
          destinationPlaceId: 'osm:way:9901',
          destinationSource: 'osm_nominatim',
          departureDate: '2027-10-12',
          departureTime: '09:30',
          totalSeats: 3,
          totalEstimatedFare: 1200,
        },
        studentCookie
      )
    );
    const rideJson = await rideRes.json();
    expect(rideRes.status).toBe(201);
    expect(rideJson.data.ride.destinationName).toBe('Kolkata Airport');
    expect(rideJson.data.ride.destinationLatitude).toBe(22.652);
    expect(rideJson.data.ride.destinationLongitude).toBe(88.4463);
    expect(rideJson.data.ride.destinationPlaceId).toBe('osm:way:9901');
    expect(rideJson.data.ride.destinationCoordinates.latitude).toBe(22.652);
    expect(rideJson.data.ride.destinationCoordinates.longitude).toBe(88.4463);
    expect(rideJson.data.ride.destinationSource).toBe('osm_nominatim');

    // 3. Another student searches rides by typing "Kolkata Airport"
    const matchRes = await matchRidesRoute(
      jsonReq('http://localhost/api/rides/match', {
        destinationQuery: 'Kolkata Airport',
        departureDate: '2027-10-12',
        desiredTime: '09:30',
      })
    );
    const matchJson = await matchRes.json();
    expect(matchRes.status).toBe(200);
    expect(matchJson.data.rides.length).toBe(1);
    expect(matchJson.data.rides[0].destinationName).toBe('Kolkata Airport');
  });

  it('rejects unapproved, pending, rejected, or non-campus pickup points', async () => {
    const [pendingPickup, rejectedPickup, nonCampusDest] = await Promise.all([
      Landmark.create({
        name: 'Pending New Hostel Gate',
        category: 'hostel',
        isCampusPickup: true,
        approvalStatus: 'pending',
        isDestination: false,
        latitude: 22.316,
        longitude: 87.311,
        isActive: true,
      }),
      Landmark.create({
        name: 'Rejected Roadside Point',
        category: 'other',
        isCampusPickup: true,
        approvalStatus: 'rejected',
        isDestination: false,
        latitude: 22.317,
        longitude: 87.312,
        isActive: true,
      }),
      Landmark.create({
        name: 'Howrah Railway Station',
        category: 'railway_station',
        isCampusPickup: false,
        approvalStatus: 'approved',
        isDestination: true,
        latitude: 22.5839,
        longitude: 88.3426,
        isActive: true,
      }),
    ]);

    // Landmarks campusPickup query & pickup autocomplete omit unapproved and non-campus entries
    const lmRes = await landmarksRoute(getReq('http://localhost/api/landmarks?campusPickup=true'));
    const lmJson = await lmRes.json();
    expect(lmJson.data.landmarks).toEqual([]);

    const studentCookie = await createVerifiedUser('pickup.check@example.com');

    for (const invalidPickup of [pendingPickup, rejectedPickup, nonCampusDest]) {
      const res = await createRideRoute(
        jsonReq(
          'http://localhost/api/rides',
          {
            pickupLandmarkId: String(invalidPickup._id),
            destinationName: 'Kolkata Airport',
            destinationLatitude: 22.652,
            destinationLongitude: 88.4463,
            departureDate: '2027-10-15',
            departureTime: '14:00',
            totalSeats: 3,
            totalEstimatedFare: 900,
          },
          studentCookie
        )
      );
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error.code).toBe('INVALID_PICKUP');
    }
  });

  it('keeps custom destinations out of admin pickup approval queue and supports admin pickup lifecycle', async () => {
    const studentCookie = await createVerifiedUser('student.custom@example.com', 'student');
    const adminCookie = await createVerifiedUser('admin.campus@example.com', 'admin');

    const approvedPickup = await Landmark.create({
      name: 'Central Library Stop',
      category: 'campus_building',
      isCampusPickup: true,
      approvalStatus: 'approved',
      isDestination: false,
      latitude: 22.319,
      longitude: 87.309,
      isActive: true,
    });

    const pendingPickup = await Landmark.create({
      name: 'South Hostel Gate',
      category: 'hostel',
      isCampusPickup: true,
      approvalStatus: 'pending',
      isDestination: false,
      latitude: 22.313,
      longitude: 87.314,
      isActive: true,
    });

    // User creates a ride to a geocoded destination ("Kolkata Airport")
    const rideRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(approvedPickup._id),
          destinationName: 'Kolkata Airport',
          destinationLatitude: 22.652,
          destinationLongitude: 88.4463,
          departureDate: '2027-11-01',
          departureTime: '11:00',
          totalSeats: 2,
          totalEstimatedFare: 1000,
        },
        studentCookie
      )
    );
    expect(rideRes.status).toBe(201);

    // Admin fetches pickup approval queue — must ONLY show campus pickup points, never custom destinations
    const queueRes = await adminListPickupsRoute(
      getReq('http://localhost/api/admin/pickup-points', adminCookie)
    );
    expect(queueRes.status).toBe(200);
    const queueJson = await queueRes.json();
    const names = queueJson.data.pickupPoints.map((p) => p.name);
    expect(names).toContain('Central Library Stop');
    expect(names).toContain('South Hostel Gate');
    expect(names).not.toContain('Kolkata Airport');

    // Admin creates a new campus pickup point
    const createRes = await adminCreatePickupRoute(
      jsonReq(
        'http://localhost/api/admin/pickup-points',
        {
          name: 'Tech Park Shuttle Bay',
          category: 'campus_building',
          latitude: 22.32,
          longitude: 87.31,
          aliases: ['Shuttle Bay'],
        },
        adminCookie
      )
    );
    expect(createRes.status).toBe(201);

    // Admin approves the pending pickup point, edits its name, rejects, and deactivates
    const approveRes = await adminPatchPickupRoute(
      jsonReq(
        `http://localhost/api/admin/pickup-points/${pendingPickup._id}`,
        { action: 'approve', name: 'South Hostel Gate Verified' },
        adminCookie,
        'PATCH'
      ),
      { params: Promise.resolve({ id: String(pendingPickup._id) }) }
    );
    expect(approveRes.status).toBe(200);
    const approvedData = (await approveRes.json()).data.pickupPoint;
    expect(approvedData.approvalStatus).toBe('approved');
    expect(approvedData.name).toBe('South Hostel Gate Verified');

    const deactivateRes = await adminPatchPickupRoute(
      jsonReq(
        `http://localhost/api/admin/pickup-points/${pendingPickup._id}`,
        { action: 'deactivate' },
        adminCookie,
        'PATCH'
      ),
      { params: Promise.resolve({ id: String(pendingPickup._id) }) }
    );
    expect(deactivateRes.status).toBe(200);
    expect((await deactivateRes.json()).data.pickupPoint.isActive).toBe(false);
  });

  it('resolves "Banaras" via geocoding to Varanasi Junction coordinates, rejects unresolved text and out-of-range coordinates, and supports reverse geocoding', async () => {
    const campusPickup = await Landmark.create({
      name: 'IIT Kharagpur Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      approvalStatus: 'approved',
      isDestination: false,
      latitude: 22.3149,
      longitude: 87.3105,
      isActive: true,
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('nominatim.openstreetmap.org/search')) {
        return new Response(
          JSON.stringify([
            {
              place_id: 3001,
              osm_type: 'relation',
              osm_id: 3001,
              name: 'Varanasi',
              display_name: 'Varanasi, Uttar Pradesh, India',
              lat: '25.3176',
              lon: '82.9739',
              class: 'place',
              type: 'city',
            },
            {
              place_id: 3002,
              osm_type: 'node',
              osm_id: 3002,
              name: 'Varanasi Junction',
              display_name: 'Varanasi Junction, Cantonment, Varanasi, Uttar Pradesh, India',
              lat: '25.3292',
              lon: '82.9866',
              class: 'railway',
              type: 'station',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('nominatim.openstreetmap.org/reverse')) {
        return new Response(
          JSON.stringify({
            place_id: 3002,
            osm_type: 'node',
            osm_id: 3002,
            name: 'Varanasi Junction',
            display_name: 'Varanasi Junction, Cantonment, Varanasi, Uttar Pradesh, India',
            class: 'railway',
            type: 'station',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    });

    // 1. Typing "Banaras" returns ambiguous real geocoded options (city + Varanasi Junction)
    const searchRes = await autocompleteRoute(
      getReq('http://localhost/api/places/autocomplete?mode=destination&q=Banaras')
    );
    const searchJson = await searchRes.json();
    expect(searchRes.status).toBe(200);
    expect(searchJson.data.isAmbiguous).toBe(true);
    expect(searchJson.data.suggestions.length).toBeGreaterThanOrEqual(2);
    const varanasiJn = searchJson.data.suggestions.find((s) => s.name === 'Varanasi Junction');
    expect(varanasiJn).toBeTruthy();
    expect(varanasiJn.latitude).toBe(25.3292);
    expect(varanasiJn.longitude).toBe(82.9866);
    expect(varanasiJn.placeId).toBe('osm:node:3002');

    const studentCookie = await createVerifiedUser('varanasi.rider@example.com');

    // 2. Reject plain text "banaras" without resolved coordinates
    const plainTextRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(campusPickup._id),
          destinationName: 'banaras',
          departureDate: '2027-11-12',
          departureTime: '15:00',
          totalSeats: 3,
          totalEstimatedFare: 2500,
        },
        studentCookie
      )
    );
    expect(plainTextRes.status).toBe(400);

    // 3. Reject invalid out-of-range latitude/longitude
    const badCoordsRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(campusPickup._id),
          destinationName: 'Invalid Place',
          destinationLatitude: 95,
          destinationLongitude: 200,
          departureDate: '2027-11-12',
          departureTime: '15:00',
          totalSeats: 3,
          totalEstimatedFare: 2500,
        },
        studentCookie
      )
    );
    expect(badCoordsRes.status).toBe(400);

    // 4. Create ride with selected Varanasi Junction coordinates (distinct from campus pickup)
    const createRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(campusPickup._id),
          destinationName: varanasiJn.name,
          destinationAddress: varanasiJn.address,
          destinationLatitude: varanasiJn.latitude,
          destinationLongitude: varanasiJn.longitude,
          destinationPlaceId: varanasiJn.placeId,
          destinationSource: 'osm_nominatim',
          departureDate: '2027-11-12',
          departureTime: '15:00',
          totalSeats: 3,
          totalEstimatedFare: 2500,
        },
        studentCookie
      )
    );
    expect(createRes.status).toBe(201);
    const createdRide = (await createRes.json()).data.ride;
    expect(createdRide.destinationName).toBe('Varanasi Junction');
    expect(createdRide.destinationLatitude).toBe(25.3292);
    expect(createdRide.destinationLongitude).toBe(82.9866);
    expect(createdRide.destinationPlaceId).toBe('osm:node:3002');

    // 5. Ride details preserve destination coordinates distinct from pickup coordinates
    const detailRes = await rideDetailRoute(
      getReq(`http://localhost/api/rides/${createdRide.id}`),
      { params: Promise.resolve({ id: createdRide.id }) }
    );
    expect(detailRes.status).toBe(200);
    const detailRide = (await detailRes.json()).data.ride;
    expect(detailRide.pickupLandmarkId.latitude).toBe(22.3149);
    expect(detailRide.destinationLatitude).toBe(25.3292);
    expect(detailRide.destinationLongitude).toBe(82.9866);
    expect(detailRide.destinationLatitude).not.toBe(detailRide.pickupLandmarkId.latitude);

    // 6. Reverse geocoding map click returns location details & coordinates, and ride edit updates coordinates
    const revRes = await reverseGeocodeRoute(
      getReq('http://localhost/api/places/reverse?lat=25.3292&lng=82.9866')
    );
    expect(revRes.status).toBe(200);
    const revPlace = (await revRes.json()).data.place;
    expect(revPlace.name).toBe('Varanasi Junction');
    expect(revPlace.latitude).toBe(25.3292);

    const editRes = await updateRideRoute(
      jsonReq(
        `http://localhost/api/rides/${createdRide.id}`,
        {
          destinationName: 'Varanasi City Center',
          destinationAddress: 'Varanasi, Uttar Pradesh, India',
          destinationLatitude: 25.3176,
          destinationLongitude: 82.9739,
          destinationPlaceId: 'osm:relation:3001',
        },
        studentCookie,
        'PATCH'
      ),
      { params: Promise.resolve({ id: createdRide.id }) }
    );
    expect(editRes.status).toBe(200);
    const updated = (await editRes.json()).data.ride;
    expect(updated.destinationLatitude).toBe(25.3176);
    expect(updated.destinationLongitude).toBe(82.9739);
  });
});
