import { ok, handleApiError } from '@/lib/apiResponse.js';
import { getOptionalUser } from '@/lib/auth.js';

export async function GET(request) {
  try {
    const user = await getOptionalUser(request);
    if (!user) {
      return ok({ user: null });
    }
    return ok({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: Boolean(user.isVerified),
        accountStatus: user.accountStatus,
        profilePicture: user.profilePicture || '',
        preferredPickups: user.preferredPickups || [],
        preferredDestinations: user.preferredDestinations || [],
        travelPreferences: user.travelPreferences || {},
        ratingAverage: user.ratingAverage || 0,
        ratingCount: user.ratingCount || 0,
        completedRidesCount: user.completedRidesCount || 0,
        cancelledRidesCount: user.cancelledRidesCount || 0,
        cancelledRequestsCount: user.cancelledRequestsCount || 0,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
