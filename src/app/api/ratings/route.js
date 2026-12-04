import { connectDB } from '@/lib/db.js';
import { created, fail, handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { createRatingSchema } from '@/lib/validators/booking.js';
import Rating from '@/models/Rating.js';
import Ride from '@/models/Ride.js';
import RideGroup from '@/models/RideGroup.js';
import User from '@/models/User.js';

export async function POST(request) {
  try {
    const user = await requireAuth(request);
    const body = await request.json();
    const input = createRatingSchema.parse(body);

    if (String(user._id) === input.rateeId) {
      return fail('You cannot rate yourself.', 400, 'SELF_RATING_FORBIDDEN');
    }

    await connectDB();
    const ride = await Ride.findById(input.rideId).lean();
    if (!ride) {
      return fail('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }
    if (ride.status !== 'completed') {
      return fail('Ratings are only allowed after a ride is completed.', 400, 'RIDE_NOT_COMPLETED');
    }

    const group = await RideGroup.findOne({ rideId: ride._id }).lean();
    const memberIds = new Set((group?.members || []).map((m) => String(m.userId)));
    if (!memberIds.has(String(user._id)) || !memberIds.has(input.rateeId)) {
      return fail('Only confirmed participants of this ride can rate each other.', 403, 'NOT_PARTICIPANT');
    }

    const rating = await Rating.create({
      rideId: ride._id,
      raterId: user._id,
      rateeId: input.rateeId,
      roleRated: input.roleRated,
      score: input.score,
      comment: input.comment,
    });

    const stats = await Rating.aggregate([
      { $match: { rateeId: rating.rateeId } },
      { $group: { _id: '$rateeId', avg: { $avg: '$score' }, count: { $sum: 1 } } },
    ]);

    if (stats[0]) {
      await User.findByIdAndUpdate(rating.rateeId, {
        $set: {
          ratingAverage: Math.round(stats[0].avg * 100) / 100,
          ratingCount: stats[0].count,
        },
      });
    }

    return created({ rating: { ...rating.toObject(), id: String(rating._id) } });
  } catch (err) {
    return handleApiError(err);
  }
}
