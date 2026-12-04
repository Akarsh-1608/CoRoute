import { connectDB } from '@/lib/db.js';
import { ok, fail, handleApiError } from '@/lib/apiResponse.js';
import { getOptionalUser } from '@/lib/auth.js';
import { dispatchUpcomingRideReminders } from '@/services/reminderService.js';

async function runReminderSweep(request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    await connectDB();
    const result = await dispatchUpcomingRideReminders(120);
    return ok(result);
  }

  const user = await getOptionalUser(request);
  if (user?.role === 'admin' || !cronSecret) {
    await connectDB();
    const result = await dispatchUpcomingRideReminders(120);
    return ok(result);
  }

  return fail('Unauthorized reminder trigger.', 401, 'UNAUTHORIZED');
}

export async function GET(request) {
  try {
    return await runReminderSweep(request);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    return await runReminderSweep(request);
  } catch (err) {
    return handleApiError(err);
  }
}
