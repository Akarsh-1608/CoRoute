import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { updateProfileSchema } from '@/lib/validators/auth.js';
import User from '@/models/User.js';

export async function GET(request) {
  try {
    const authUser = await requireAuth(request);
    await connectDB();

    const user = await User.findById(authUser._id)
      .select('-passwordHash -verificationTokenHash -passwordResetTokenHash')
      .populate('preferredPickups', 'name category latitude longitude')
      .populate('preferredDestinations', 'name category latitude longitude')
      .populate({
        path: 'recentRideIds',
        select: 'departureDate departureTime status totalEstimatedFare availableSeats totalSeats',
        populate: [
          { path: 'pickupLandmarkId', select: 'name' },
          { path: 'destinationLandmarkId', select: 'name' },
        ],
      })
      .populate('blockedUsers', 'name email')
      .lean();

    return ok({ profile: user });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request) {
  try {
    const authUser = await requireAuth(request);
    const body = await request.json();
    const input = updateProfileSchema.parse(body);

    await connectDB();

    const updates = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.profilePicture !== undefined) updates.profilePicture = input.profilePicture;
    if (input.preferredPickups !== undefined) updates.preferredPickups = input.preferredPickups;
    if (input.preferredDestinations !== undefined) {
      updates.preferredDestinations = input.preferredDestinations;
    }
    if (input.travelPreferences !== undefined) {
      updates.travelPreferences = {
        ...(authUser.travelPreferences || {}),
        ...input.travelPreferences,
      };
    }

    const updated = await User.findByIdAndUpdate(authUser._id, { $set: updates }, { new: true })
      .select('-passwordHash -verificationTokenHash -passwordResetTokenHash')
      .populate('preferredPickups', 'name category latitude longitude')
      .populate('preferredDestinations', 'name category latitude longitude')
      .lean();

    return ok({ profile: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
