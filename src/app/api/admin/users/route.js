import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import User from '@/models/User.js';

export async function GET(request) {
  try {
    await requireAdmin(request);
    await connectDB();

    const users = await User.find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .select(
        'name email role accountStatus isVerified verifiedAt ratingAverage ratingCount completedRidesCount cancelledRidesCount createdAt'
      )
      .lean();

    return ok({ users: users.map((u) => ({ ...u, id: String(u._id) })) });
  } catch (err) {
    return handleApiError(err);
  }
}
