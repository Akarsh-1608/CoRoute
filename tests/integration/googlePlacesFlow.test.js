import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import { GET as autocompleteRoute } from '@/app/api/places/autocomplete/route.js';
import { POST as selectPlaceRoute } from '@/app/api/places/select/route.js';
import { POST as registerRoute } from '@/app/api/auth/register/route.js';
import { POST as verifyEmailRoute } from '@/app/api/auth/verify-email/route.js';
import { POST as createRideRoute } from '@/app/api/rides/route.js';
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

function getReq(url) {
  return new Request(url, { method: 'GET' });
}

function extractCookie(response) {
  const raw = response.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

describe('Integration: Google Places Autocomplete, MongoDB Upsert & Coordinate Ride Matching', () => {
  const originalApiKey = process.env.GOOGLE_MAPS_API_KEY;
  const originalFetch = globalThis.fetch;

  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
    delete process.env.GOOGLE_MAPS_API_KEY;
    globalThis.fetch = originalFetch;
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.GOOGLE_MAPS_API_KEY;
    } else {
      process.env.GOOGLE_MAPS_API_KEY = originalApiKey;
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  async function createVerifiedStudent(email) {
    const regRes = await registerRoute(
      jsonReq('http://localhost/api/auth/register', {
        name: 'Real Location Student',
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

  it('uses seeded MongoDB landmarks and aliases as fallback when GOOGLE_MAPS_API_KEY is unset', async () => {
    await Landmark.create({
      name: 'Campus Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      isDestination: false,
      source: 'seeded',
      latitude: 22.3149,
      longitude: 87.3105,
      aliases: ['Gate 1'],
      address: 'Main Campus Entrance Rd',
    });
    await Landmark.create({
      name: 'Netaji Subhas Chandra Bose International Airport',
      category: 'airport',
      isCampusPickup: false,
      isDestination: true,
      source: 'seeded',
      latitude: 22.652,
      longitude: 88.4463,
      aliases: ['CCU'],
      address: 'Dum Dum, Kolkata',
    });

    const pickupRes = await autocompleteRoute(
      getReq('http://localhost/api/places/autocomplete?mode=pickup&q=Gate%201')
    );
    const pickupJson = await pickupRes.json();
    expect(pickupRes.status).toBe(200);
    expect(pickupJson.data.provider).toBe('mongodb_fallback');
    expect(pickupJson.data.suggestions[0].name).toBe('Campus Main Gate');

    const destRes = await autocompleteRoute(
      getReq('http://localhost/api/places/autocomplete?mode=destination&q=CCU')
    );
    const destJson = await destRes.json();
    expect(destRes.status).toBe(200);
    expect(destJson.data.suggestions[0].name).toContain('Airport');
  });

  it('searches Google Places API (New), persists without duplicates, and matches rides by coordinates', async () => {
    process.env.GOOGLE_MAPS_API_KEY = 'test-google-places-key';

    const mockPlaces = {
      ChIJ_BALLYGUNGE: {
        id: 'ChIJ_BALLYGUNGE',
        displayName: { text: 'Ballygunge Phari' },
        formattedAddress: 'Ballygunge, Kolkata, West Bengal 700019, India',
        location: { latitude: 22.528, longitude: 88.3658 },
        types: ['sublocality', 'transit_station'],
      },
      ChIJ_PARK_STREET: {
        id: 'ChIJ_PARK_STREET',
        displayName: { text: 'Park Street Metro Station' },
        formattedAddress: 'Park Street, Kolkata, West Bengal 700016, India',
        location: { latitude: 22.5535, longitude: 88.3517 },
        types: ['subway_station'],
      },
      ChIJ_PARK_STREET_NEARBY: {
        id: 'ChIJ_PARK_STREET_NEARBY',
        displayName: { text: 'Flurys Park Street' },
        formattedAddress: '18A, Park St, Kolkata, West Bengal 700071, India',
        location: { latitude: 22.555, longitude: 88.3522 }, // ~0.17 km from Park Street Metro!
        types: ['point_of_interest'],
      },
    };

    globalThis.fetch = vi.fn(async (url) => {
      const urlStr = String(url);
      if (urlStr.includes('places:autocomplete')) {
        return new Response(
          JSON.stringify({
            suggestions: [
              {
                placePrediction: {
                  placeId: 'ChIJ_BALLYGUNGE',
                  structuredFormat: {
                    mainText: { text: 'Ballygunge Phari' },
                    secondaryText: { text: 'Kolkata, West Bengal, India' },
                  },
                  types: ['sublocality'],
                },
              },
              {
                placePrediction: {
                  placeId: 'ChIJ_PARK_STREET',
                  structuredFormat: {
                    mainText: { text: 'Park Street Metro Station' },
                    secondaryText: { text: 'Park Street, Kolkata, West Bengal' },
                  },
                  types: ['subway_station'],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const pid = decodeURIComponent(urlStr.split('/places/')[1]?.split('?')[0] || '');
      if (pid && mockPlaces[pid]) {
        return new Response(JSON.stringify(mockPlaces[pid]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    });

    // 1. Autocomplete in destination mode returns real-world Google Places suggestions
    const autoRes = await autocompleteRoute(
      getReq('http://localhost/api/places/autocomplete?mode=destination&q=Ballygunge')
    );
    const autoJson = await autoRes.json();
    expect(autoRes.status).toBe(200);
    expect(autoJson.data.provider).toBe('google_places_and_mongodb');
    expect(autoJson.data.suggestions.some((s) => s.googlePlaceId === 'ChIJ_BALLYGUNGE')).toBe(true);

    // Pickup mode must NOT return Google Places (approved campus pickup points only)
    const pickupAutoRes = await autocompleteRoute(
      getReq('http://localhost/api/places/autocomplete?mode=pickup&q=Ballygunge')
    );
    const pickupAutoJson = await pickupAutoRes.json();
    expect(pickupAutoRes.status).toBe(200);
    expect(pickupAutoJson.data.suggestions.some((s) => s.googlePlaceId === 'ChIJ_BALLYGUNGE')).toBe(false);

    // 2. Selecting a Google Place persists it in MongoDB with placeId, address & coordinates
    const selPlace1 = await selectPlaceRoute(
      jsonReq('http://localhost/api/places/select', { googlePlaceId: 'ChIJ_BALLYGUNGE' })
    );
    expect(selPlace1.status).toBe(200);
    const ballygungePlace = (await selPlace1.json()).data.place;
    expect(ballygungePlace.googlePlaceId).toBe('ChIJ_BALLYGUNGE');
    expect(ballygungePlace.address).toContain('Ballygunge, Kolkata');

    // Selecting same googlePlaceId again reuses the existing MongoDB Landmark (no duplicate!)
    const selPlace2 = await selectPlaceRoute(
      jsonReq('http://localhost/api/places/select', { googlePlaceId: 'ChIJ_BALLYGUNGE' })
    );
    const ballygungePlaceAgain = (await selPlace2.json()).data.place;
    expect(ballygungePlaceAgain.id).toBe(ballygungePlace.id);
    expect(await Landmark.countDocuments({ googlePlaceId: 'ChIJ_BALLYGUNGE' })).toBe(1);

    // Select destination & a nearby destination (~0.17 km away)
    const selDest = await selectPlaceRoute(
      jsonReq('http://localhost/api/places/select', { googlePlaceId: 'ChIJ_PARK_STREET' })
    );
    const destPlace = (await selDest.json()).data.place;

    const selNearbyDest = await selectPlaceRoute(
      jsonReq('http://localhost/api/places/select', { googlePlaceId: 'ChIJ_PARK_STREET_NEARBY' })
    );
    const nearbyDestPlace = (await selNearbyDest.json()).data.place;

    // 3. Reject arbitrary invalid/empty place submission
    const invalidSel = await selectPlaceRoute(jsonReq('http://localhost/api/places/select', {}));
    expect(invalidSel.status).toBe(400);

    // 4. Verified student creates a ride using an approved campus pickup point + Google Place destination
    const approvedCampusPickup = await Landmark.create({
      name: 'Campus Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      approvalStatus: 'approved',
      isDestination: false,
      source: 'seeded',
      latitude: 22.3149,
      longitude: 87.3105,
      isActive: true,
    });

    const cookie = await createVerifiedStudent('real.places@campus.edu');
    const rideRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(approvedCampusPickup._id),
          destinationLandmarkId: destPlace.id,
          departureDate: '2027-09-10',
          departureTime: '16:00',
          totalSeats: 3,
          totalEstimatedFare: 600,
        },
        cookie
      )
    );
    expect(rideRes.status).toBe(201);

    // 5. Searching by nearby coordinates (different Google Place ID, ~0.17km away) matches cleanly!
    const matchRes = await matchRidesRoute(
      jsonReq('http://localhost/api/rides/match', {
        destinationLandmarkId: nearbyDestPlace.id,
        preferredPickupLandmarkId: String(approvedCampusPickup._id),
        departureDate: '2027-09-10',
        desiredTime: '16:00',
      })
    );
    const matchJson = await matchRes.json();
    expect(matchRes.status).toBe(200);
    expect(matchJson.data.rides.length).toBe(1);
    expect(matchJson.data.rides[0].match.componentScores.destinationScore).toBe(98);
    expect(matchJson.data.rides[0].match.componentScores.pickupScore).toBe(100);
    expect(matchJson.data.rides[0].match.finalScore).toBeGreaterThanOrEqual(99);
  });
});
