import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import Report from '@/models/Report.js';

export async function GET(request) {
  try {
    await requireAdmin(request);
    await connectDB();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const filter = status ? { status } : {};

    const reports = await Report.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('reporterId', 'name email')
      .populate('targetUserId', 'name email accountStatus')
      .populate('targetRideId', 'departureDate departureTime status')
      .lean();

    return ok({
      reports: reports.map((r) => ({ ...r, id: String(r._id) })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
