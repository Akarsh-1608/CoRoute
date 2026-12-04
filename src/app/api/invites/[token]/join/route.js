import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { hashToken, requireVerified } from '@/lib/auth.js';
import { createSeatRequest, approveSeatRequest } from '@/services/bookingService.js';
import RideGroup from '@/models/RideGroup.js';
import Ride from '@/models/Ride.js';

export async function POST(request, context) {
  try {
    const user = await requireVerified(request);
    const { token } = await context.params;

    await connectDB();
    const tokenHash = hashToken(token);
    const now = new Date();

    const group = await RideGroup.findOne({
      'inviteLinks.tokenHash': tokenHash,
    });

    if (!group) {
      return fail('Invalid invite link.', 404, 'INVALID_INVITE');
    }

    const invite = group.inviteLinks.find((inv) => inv.tokenHash === tokenHash);
    if (!invite || invite.revokedAt || invite.expiresAt <= now || invite.usesCount >= invite.maxUses) {
      return fail('This invite link has expired, been revoked, or reached its usage limit.', 410, 'INVITE_INACTIVE');
    }

    const ride = await Ride.findById(group.rideId).lean();
    if (!ride || ride.status !== 'open' || ride.availableSeats < 1) {
      return fail('No seats are currently available for this invited ride.', 409, 'SEATS_UNAVAILABLE');
    }

    const reqDoc = await createSeatRequest({
      passengerUser: user,
      rideId: String(ride._id),
      input: {
        seatsRequested: 1,
        message: 'Joined via host invite link.',
        joinWaitlistIfFull: false,
      },
    });

    invite.usesCount += 1;
    await group.save();

    if (!invite.requireApproval) {
      const approved = await approveSeatRequest({
        hostUser: { _id: group.hostId, role: 'student' },
        requestId: String(reqDoc._id),
      });
      return ok({
        joined: true,
        requiresApproval: false,
        groupId: String(approved.group._id),
        rideId: String(ride._id),
      });
    }

    return ok({
      joined: false,
      requiresApproval: true,
      requestId: String(reqDoc._id),
      rideId: String(ride._id),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
