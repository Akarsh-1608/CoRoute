import { connectDB } from '@/lib/db.js';
import { ok, handleApiError } from '@/lib/apiResponse.js';
import { requireAdmin } from '@/lib/auth.js';
import AuditLog from '@/models/AuditLog.js';

export async function GET(request) {
  try {
    await requireAdmin(request);
    await connectDB();

    const { searchParams } = new URL(request.url);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '50', 10) || 50));

    const logs = await AuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('actorId', 'name email role')
      .lean();

    return ok({ logs: logs.map((l) => ({ ...l, id: String(l._id) })) });
  } catch (err) {
    return handleApiError(err);
  }
}
