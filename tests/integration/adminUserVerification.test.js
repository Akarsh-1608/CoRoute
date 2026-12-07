import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startMemoryReplSet, clearAllCollections, stopMemoryReplSet } from '../helpers/dbHelper.js';
import { hashPassword, signSessionToken } from '@/lib/auth.js';
import User from '@/models/User.js';
import Landmark from '@/models/Landmark.js';
import Ride from '@/models/Ride.js';
import RideRequest from '@/models/RideRequest.js';
import AuditLog from '@/models/AuditLog.js';
import { PATCH as adminUserPatchRoute } from '@/app/api/admin/users/[id]/route.js';
import { GET as adminUsersGetRoute } from '@/app/api/admin/users/route.js';
import { GET as meRoute } from '@/app/api/auth/me/route.js';
import { POST as createRideRoute } from '@/app/api/rides/route.js';
import { POST as createRequestRoute } from '@/app/api/rides/[id]/requests/route.js';
import { POST as loginRoute } from '@/app/api/auth/login/route.js';

function authedJsonReq(url, method, cookie, body = null) {
  const headers = {};
  if (body !== null) headers['Content-Type'] = 'application/json';
  if (cookie) headers.cookie = `coroute_session=${cookie}`;
  return new Request(url, {
    method,
    headers,
    ...(body !== null ? { body: JSON.stringify(body) } : {}),
  });
}

describe('Integration: Admin Revoke Email Verification (Unverify)', () => {
  beforeAll(async () => {
    await startMemoryReplSet();
  });

  afterAll(async () => {
    await stopMemoryReplSet();
  });

  beforeEach(async () => {
    await clearAllCollections();
  });

  async function seedActors() {
    const passHash = await hashPassword('Password123!');
    const admin = await User.create({
      name: 'Campus Admin',
      email: 'admin@coroute.edu',
      passwordHash: passHash,
      role: 'admin',
      isVerified: true,
      verifiedAt: new Date(),
    });
    const student = await User.create({
      name: 'Verified Student',
      email: 'student@coroute.edu',
      passwordHash: passHash,
      role: 'student',
      isVerified: true,
      verifiedAt: new Date(),
    });
    const host = await User.create({
      name: 'Verified Host',
      email: 'host@coroute.edu',
      passwordHash: passHash,
      role: 'student',
      isVerified: true,
      verifiedAt: new Date(),
    });
    const pickup = await Landmark.create({
      name: 'Main Gate Bus Stop',
      normalizedName: 'main gate bus stop',
      category: 'campus_gate',
      isCampusPickup: true,
      isDestination: false,
      approvalStatus: 'approved',
      isActive: true,
      latitude: 22.3149,
      longitude: 87.3105,
    });
    const existingRide = await Ride.create({
      hostId: host._id,
      pickupLandmarkId: pickup._id,
      destinationName: 'Kolkata Airport',
      destinationAddress: 'Kolkata, West Bengal, India',
      destinationLatitude: 22.6547,
      destinationLongitude: 88.4467,
      destinationSource: 'osm_nominatim',
      departureDate: '2027-05-20',
      departureTime: '14:00',
      departureWindowStart: new Date('2027-05-20T13:30:00Z'),
      departureWindowEnd: new Date('2027-05-20T14:30:00Z'),
      totalSeats: 3,
      availableSeats: 3,
      totalEstimatedFare: 600,
    });

    const adminCookie = await signSessionToken(admin);
    const studentCookie = await signSessionToken(student);
    return { admin, student, host, pickup, existingRide, adminCookie, studentCookie };
  }

  it('rejects unauthenticated and non-admin callers regardless of client-sent role fields', async () => {
    const { student, studentCookie } = await seedActors();

    const unauthRes = await adminUserPatchRoute(
      authedJsonReq(`http://localhost/api/admin/users/${student._id}`, 'PATCH', null, {
        action: 'unverify',
        role: 'admin',
      }),
      { params: Promise.resolve({ id: String(student._id) }) }
    );
    expect(unauthRes.status).toBe(401);

    const nonAdminRes = await adminUserPatchRoute(
      authedJsonReq(`http://localhost/api/admin/users/${student._id}`, 'PATCH', studentCookie, {
        action: 'unverify',
        role: 'admin',
        isAdmin: true,
      }),
      { params: Promise.resolve({ id: String(student._id) }) }
    );
    expect(nonAdminRes.status).toBe(403);

    const freshStudent = await User.findById(student._id).lean();
    expect(freshStudent.isVerified).toBe(true);
  });

  it('validates ID, missing user, and forbids self-unverify', async () => {
    const { admin, adminCookie } = await seedActors();

    const invalidIdRes = await adminUserPatchRoute(
      authedJsonReq('http://localhost/api/admin/users/not-an-id', 'PATCH', adminCookie, {
        action: 'unverify',
      }),
      { params: Promise.resolve({ id: 'not-an-id' }) }
    );
    expect(invalidIdRes.status).toBe(400);

    const selfUnverifyRes = await adminUserPatchRoute(
      authedJsonReq(`http://localhost/api/admin/users/${admin._id}`, 'PATCH', adminCookie, {
        action: 'unverify',
      }),
      { params: Promise.resolve({ id: String(admin._id) }) }
    );
    expect(selfUnverifyRes.status).toBe(400);
    const selfJson = await selfUnverifyRes.json();
    expect(selfJson.error.code).toBe('CANNOT_UNVERIFY_SELF');

    const missingId = '507f1f77bcf86cd799439011';
    const notFoundRes = await adminUserPatchRoute(
      authedJsonReq(`http://localhost/api/admin/users/${missingId}`, 'PATCH', adminCookie, {
        action: 'unverify',
      }),
      { params: Promise.resolve({ id: missingId }) }
    );
    expect(notFoundRes.status).toBe(404);
  });

  it('revokes verification, clears verifiedAt, logs audit, preserves data, and blocks active session immediately', async () => {
    const { admin, student, pickup, existingRide, adminCookie, studentCookie } = await seedActors();

    // Student creates a ride and a request BEFORE revocation to verify data is preserved
    const priorRequest = await RideRequest.create({
      rideId: existingRide._id,
      passengerId: student._id,
      seatsRequested: 1,
      status: 'pending',
    });
    const beforeStudent = await User.findById(student._id).select('+passwordHash').lean();

    // 1. Admin revokes verification
    const revokeRes = await adminUserPatchRoute(
      authedJsonReq(`http://localhost/api/admin/users/${student._id}`, 'PATCH', adminCookie, {
        action: 'unverify',
        reason: 'Manual verification review',
      }),
      { params: Promise.resolve({ id: String(student._id) }) }
    );
    expect(revokeRes.status).toBe(200);
    const revokeJson = await revokeRes.json();
    expect(revokeJson.data.user.isVerified).toBe(false);
    expect(revokeJson.data.user.verifiedAt).toBeNull();

    // 2. Verify MongoDB state, preserved passwordHash, preserved rides/requests, and audit log
    const afterStudent = await User.findById(student._id).select('+passwordHash').lean();
    expect(afterStudent.isVerified).toBe(false);
    expect(afterStudent.verifiedAt).toBeNull();
    expect(afterStudent.passwordHash).toBe(beforeStudent.passwordHash);
    expect(afterStudent.accountStatus).toBe('active');
    expect(await Ride.findById(existingRide._id)).toBeTruthy();
    expect(await RideRequest.findById(priorRequest._id)).toBeTruthy();

    const audit = await AuditLog.findOne({
      actorId: admin._id,
      action: 'ADMIN_USER_UNVERIFY',
      entityId: String(student._id),
    }).lean();
    expect(audit).toBeTruthy();
    expect(audit.metadata.previousIsVerified).toBe(true);
    expect(audit.metadata.isVerified).toBe(false);

    // 3. Admin users list reflects Unverified status
    const listRes = await adminUsersGetRoute(
      authedJsonReq('http://localhost/api/admin/users', 'GET', adminCookie)
    );
    const listJson = await listRes.json();
    const listedStudent = listJson.data.users.find((u) => u.id === String(student._id));
    expect(listedStudent.isVerified).toBe(false);
    expect(listedStudent.verifiedAt).toBeNull();

    // 4. Already-logged-in student (with OLD JWT cookie containing isVerified: true!) loses access IMMEDIATELY
    const meRes = await meRoute(authedJsonReq('http://localhost/api/auth/me', 'GET', studentCookie));
    const meJson = await meRes.json();
    expect(meJson.data.user.isVerified).toBe(false);

    const publishBlocked = await createRideRoute(
      authedJsonReq('http://localhost/api/rides', 'POST', studentCookie, {
        pickupLandmarkId: String(pickup._id),
        destinationName: 'Kolkata Airport',
        destinationAddress: 'Kolkata, West Bengal',
        destinationLatitude: 22.6547,
        destinationLongitude: 88.4467,
        destinationSource: 'osm_nominatim',
        departureDate: '2027-06-01',
        departureTime: '15:00',
        totalSeats: 3,
        totalEstimatedFare: 600,
      })
    );
    expect(publishBlocked.status).toBe(403);
    const publishJson = await publishBlocked.json();
    expect(publishJson.error.code).toBe('VERIFICATION_REQUIRED');

    const seatBlocked = await createRequestRoute(
      authedJsonReq(`http://localhost/api/rides/${existingRide._id}/requests`, 'POST', studentCookie, {
        seatsRequested: 1,
        message: 'Joining please',
      }),
      { params: Promise.resolve({ id: String(existingRide._id) }) }
    );
    expect(seatBlocked.status).toBe(403);
    const seatJson = await seatBlocked.json();
    expect(seatJson.error.code).toBe('VERIFICATION_REQUIRED');

    // 5. Existing login still succeeds and accurately reports unverified status
    const loginRes = await loginRoute(
      authedJsonReq('http://localhost/api/auth/login', 'POST', null, {
        email: 'student@coroute.edu',
        password: 'Password123!',
      })
    );
    expect(loginRes.status).toBe(200);
    const loginJson = await loginRes.json();
    expect(loginJson.data.user.isVerified).toBe(false);

    // 6. Admin can restore verification cleanly and student regains access
    const reverifyRes = await adminUserPatchRoute(
      authedJsonReq(`http://localhost/api/admin/users/${student._id}`, 'PATCH', adminCookie, {
        action: 'verify',
      }),
      { params: Promise.resolve({ id: String(student._id) }) }
    );
    expect(reverifyRes.status).toBe(200);
    const reverifyJson = await reverifyRes.json();
    expect(reverifyJson.data.user.isVerified).toBe(true);
    expect(reverifyJson.data.user.verifiedAt).toBeTruthy();

    const publishRestored = await createRideRoute(
      authedJsonReq('http://localhost/api/rides', 'POST', studentCookie, {
        pickupLandmarkId: String(pickup._id),
        destinationName: 'Kolkata Airport',
        destinationAddress: 'Kolkata, West Bengal',
        destinationLatitude: 22.6547,
        destinationLongitude: 88.4467,
        destinationSource: 'osm_nominatim',
        departureDate: '2027-06-02',
        departureTime: '16:00',
        totalSeats: 3,
        totalEstimatedFare: 600,
      })
    );
    expect(publishRestored.status).toBe(201);
  });
});
