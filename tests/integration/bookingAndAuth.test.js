import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import { POST as registerRoute } from '@/app/api/auth/register/route.js';
import { POST as verifyEmailRoute } from '@/app/api/auth/verify-email/route.js';
import { POST as loginRoute } from '@/app/api/auth/login/route.js';
import { POST as createRideRoute } from '@/app/api/rides/route.js';
import { POST as createRequestRoute } from '@/app/api/rides/[id]/requests/route.js';
import { POST as approveRequestRoute } from '@/app/api/requests/[id]/approve/route.js';
import { POST as cancelRequestRoute } from '@/app/api/requests/[id]/cancel/route.js';
import { GET as getMessagesRoute, POST as sendMessageRoute } from '@/app/api/groups/[groupId]/messages/route.js';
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

describe('Integration: Auth, Ride Creation, Booking, Group & Chat Authz', () => {
  let pickupLandmark;
  let destLandmark;

  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
    pickupLandmark = await Landmark.create({
      name: 'Campus Main Gate',
      category: 'campus_gate',
      isCampusPickup: true,
      isDestination: false,
      latitude: 22.3149,
      longitude: 87.3105,
      aliases: ['Main Gate'],
    });
    destLandmark = await Landmark.create({
      name: 'Kolkata Airport',
      category: 'airport',
      isCampusPickup: false,
      isDestination: true,
      latitude: 22.652,
      longitude: 88.4463,
      aliases: ['CCU'],
    });
  });

  async function createVerifiedUser(name, email) {
    const regRes = await registerRoute(
      jsonReq('http://localhost/api/auth/register', {
        name,
        email,
        password: 'StrongPassword123',
      })
    );
    const regJson = await regRes.json();
    expect(regRes.status).toBe(201);
    const verRes = await verifyEmailRoute(
      jsonReq('http://localhost/api/auth/verify-email', {
        token: regJson.data.devVerificationToken,
      })
    );
    expect(verRes.status).toBe(200);
    return {
      user: regJson.data.user,
      cookie: extractCookie(verRes),
    };
  }

  it('registers, verifies, logs in, creates ride, approves booking, and enforces group chat authz', async () => {
    const host = await createVerifiedUser('Host Student', 'host@campus.edu');
    const rider = await createVerifiedUser('Rider Student', 'rider@campus.edu');
    const outsider = await createVerifiedUser('Outsider Student', 'outsider@campus.edu');

    // Login check
    const loginRes = await loginRoute(
      jsonReq('http://localhost/api/auth/login', {
        email: 'host@campus.edu',
        password: 'StrongPassword123',
      })
    );
    expect(loginRes.status).toBe(200);

    // Reject non-existent / unvalidated pickup landmark ID
    const badRideRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: '000000000000000000000000',
          destinationLandmarkId: String(destLandmark._id),
          departureDate: '2027-05-01',
          departureTime: '14:00',
          totalSeats: 2,
          totalEstimatedFare: 1200,
        },
        host.cookie
      )
    );
    expect(badRideRes.status).toBe(400);

    // Create valid ride
    const rideRes = await createRideRoute(
      jsonReq(
        'http://localhost/api/rides',
        {
          pickupLandmarkId: String(pickupLandmark._id),
          destinationLandmarkId: String(destLandmark._id),
          departureDate: '2027-05-01',
          departureTime: '14:00',
          totalSeats: 2,
          totalEstimatedFare: 1200,
        },
        host.cookie
      )
    );
    const rideJson = await rideRes.json();
    expect(rideRes.status).toBe(201);
    const rideId = rideJson.data.ride.id;
    const groupId = rideJson.data.groupId;

    // Rider requests seat
    const reqRes = await createRequestRoute(
      jsonReq(`http://localhost/api/rides/${rideId}/requests`, { seatsRequested: 1 }, rider.cookie),
      { params: Promise.resolve({ id: rideId }) }
    );
    const reqJson = await reqRes.json();
    expect(reqRes.status).toBe(201);
    const requestId = reqJson.data.request.id;

    // Pending applicant MUST NOT access group chat before approval
    const pendingChatRes = await getMessagesRoute(
      getReq(`http://localhost/api/groups/${groupId}/messages`, rider.cookie),
      { params: Promise.resolve({ groupId }) }
    );
    expect(pendingChatRes.status).toBe(403);

    // Unrelated user MUST NOT access group chat
    const outsiderChatRes = await getMessagesRoute(
      getReq(`http://localhost/api/groups/${groupId}/messages`, outsider.cookie),
      { params: Promise.resolve({ groupId }) }
    );
    expect(outsiderChatRes.status).toBe(403);

    // Host approves request -> fare split updates (1200 / 2 = 600)
    const appRes = await approveRequestRoute(
      jsonReq(`http://localhost/api/requests/${requestId}/approve`, {}, host.cookie),
      { params: Promise.resolve({ id: requestId }) }
    );
    const appJson = await appRes.json();
    expect(appRes.status).toBe(200);
    expect(appJson.data.availableSeats).toBe(1);
    expect(appJson.data.confirmedRiderCount).toBe(2);
    expect(appJson.data.perPersonFare).toBe(600);

    // Confirmed rider CAN now send & read group chat messages
    const sendRes = await sendMessageRoute(
      jsonReq(
        `http://localhost/api/groups/${groupId}/messages`,
        { content: 'See you at Main Gate!' },
        rider.cookie
      ),
      { params: Promise.resolve({ groupId }) }
    );
    expect(sendRes.status).toBe(201);

    const readRes = await getMessagesRoute(
      getReq(`http://localhost/api/groups/${groupId}/messages`, rider.cookie),
      { params: Promise.resolve({ groupId }) }
    );
    const readJson = await readRes.json();
    expect(readRes.status).toBe(200);
    expect(readJson.data.messages.some((m) => m.content === 'See you at Main Gate!')).toBe(true);

    // Rider cancels approved seat -> seat released back to 2
    const cancelRes = await cancelRequestRoute(
      jsonReq(`http://localhost/api/requests/${requestId}/cancel`, {}, rider.cookie),
      { params: Promise.resolve({ id: requestId }) }
    );
    expect(cancelRes.status).toBe(200);

    // Removed rider loses chat access immediately
    const postCancelChat = await getMessagesRoute(
      getReq(`http://localhost/api/groups/${groupId}/messages`, rider.cookie),
      { params: Promise.resolve({ groupId }) }
    );
    expect(postCancelChat.status).toBe(403);
  });
});
