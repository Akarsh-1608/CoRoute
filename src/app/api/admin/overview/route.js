import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import User from '@/models/User.js';
import Ride from '@/models/Ride.js';
import RideRequest from '@/models/RideRequest.js';
import RideGroup from '@/models/RideGroup.js';
import Report from '@/models/Report.js';

export async function GET(request) {
  try {
    await requireAdmin(request);
    await connectDB();

    const { searchParams } = new URL(request.url);
    const days = Math.min(90, Math.max(7, parseInt(searchParams.get('days') || '30', 10) || 30));
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [
      totalStudents,
      verifiedStudents,
      totalRides,
      completedRides,
      activeRides,
      cancelledRides,
      totalRequests,
      approvedRequests,
      groupAgg,
      ridesByStatus,
      ridesOverTime,
      openReportsCount,
    ] = await Promise.all([
      User.countDocuments({ role: 'student' }),
      User.countDocuments({ role: 'student', isVerified: true }),
      Ride.countDocuments({}),
      Ride.countDocuments({ status: 'completed' }),
      Ride.countDocuments({ status: { $in: ['open', 'full', 'in_progress'] } }),
      Ride.countDocuments({ status: 'cancelled' }),
      RideRequest.countDocuments({}),
      RideRequest.countDocuments({ status: 'approved' }),
      RideGroup.aggregate([
        { $match: { status: { $ne: 'cancelled' } } },
        {
          $group: {
            _id: null,
            avgRiders: { $avg: '$confirmedRiderCount' },
            totalSharedFare: { $sum: '$totalFare' },
          },
        },
      ]),
      Ride.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Ride.aggregate([
        { $match: { createdAt: { $gte: sinceDate } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            rides: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Report.countDocuments({ status: { $in: ['open', 'under_review'] } }),
    ]);

    const avgPassengersPerRide = groupAgg[0]?.avgRiders
      ? Math.round(groupAgg[0].avgRiders * 100) / 100
      : 0;
    const estimatedTotalSharedFare = Math.round((groupAgg[0]?.totalSharedFare || 0) * 100) / 100;
    const cancellationRate =
      totalRides > 0 ? Math.round((cancelledRides / totalRides) * 10000) / 100 : 0;

    return ok({
      metrics: {
        totalStudents,
        verifiedStudents,
        totalRides,
        completedRides,
        activeRides,
        cancelledRides,
        totalRequests,
        successfulMatches: approvedRequests,
        avgPassengersPerRide,
        estimatedTotalSharedFare,
        cancellationRate,
        openReportsCount,
      },
      charts: {
        ridesByStatus: ridesByStatus.map((r) => ({ status: r._id, count: r.count })),
        ridesOverTime: ridesOverTime.map((r) => ({ date: r._id, rides: r.rides })),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
