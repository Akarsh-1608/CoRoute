import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth, toPublicUser } from '@/lib/auth.js';
import { requireGroupMember } from '@/lib/groupAccess.js';
import { coordinationDetailsSchema } from '@/lib/validators/booking.js';
import { calculateFareSplit } from '@/services/fareService.js';
import Ride from '@/models/Ride.js';
import RideGroup from '@/models/RideGroup.js';
import GroupMessage from '@/models/GroupMessage.js';
import Rating from '@/models/Rating.js';

export async function GET(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    const { isHost } = await requireGroupMember(groupId, user._id);

    const populated = await RideGroup.findById(groupId)
      .populate(
        'members.userId',
        'name profilePicture isVerified ratingAverage ratingCount completedRidesCount'
      )
      .lean();

    const ride = await Ride.findById(populated.rideId)
      .populate('pickupLandmarkId', 'name category latitude longitude')
      .populate('destinationLandmarkId', 'name category latitude longitude')
      .lean();

    const fareSplit = calculateFareSplit(
      ride?.totalEstimatedFare ?? populated.totalFare,
      populated.confirmedRiderCount,
      ride?.currency || 'INR'
    );

    const unreadCount = await GroupMessage.countDocuments({
      groupId,
      senderId: { $ne: user._id },
      'readBy.userId': { $ne: user._id },
    });

    const myRatings =
      ride?.status === 'completed'
        ? await Rating.find({ rideId: ride._id, raterId: user._id }).select('rateeId score').lean()
        : [];

    return ok({
      group: {
        id: String(populated._id),
        rideId: String(populated.rideId),
        hostId: String(populated.hostId),
        isHost,
        status: populated.status,
        confirmedRiderCount: populated.confirmedRiderCount,
        fareSplit,
        coordinationDetails: populated.coordinationDetails || {},
        members: (populated.members || []).map((m) => ({
          role: m.role,
          seats: m.seats,
          joinedAt: m.joinedAt,
          user: toPublicUser(m.userId),
        })),
        unreadCount,
        myRatedUserIds: myRatings.map((r) => String(r.rateeId)),
        ride: ride ? { ...ride, id: String(ride._id) } : null,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    const { group, isHost } = await requireGroupMember(groupId, user._id);

    if (!isHost) {
      return fail('Only the ride host can update coordination details.', 403, 'FORBIDDEN');
    }

    const body = await request.json();
    const input = coordinationDetailsSchema.parse(body);

    group.coordinationDetails = {
      ...(group.coordinationDetails?.toObject?.() || group.coordinationDetails || {}),
      ...input,
    };
    await group.save();

    return ok({ coordinationDetails: group.coordinationDetails });
  } catch (err) {
    return handleApiError(err);
  }
}
