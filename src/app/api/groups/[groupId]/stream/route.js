import { handleApiError } from '@/lib/apiResponse.js';
import { requireAuth } from '@/lib/auth.js';
import { requireGroupMember } from '@/lib/groupAccess.js';
import { subscribeGroupEvents } from '@/lib/realtime.js';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const user = await requireAuth(request);
    const { groupId } = await context.params;
    await requireGroupMember(groupId, user._id);

    const encoder = new TextEncoder();
    let unsubscribe = null;
    let keepAliveTimer = null;

    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(`event: connected\ndata: ${JSON.stringify({ groupId })}\n\n`)
        );

        unsubscribe = subscribeGroupEvents(groupId, (evt) => {
          try {
            controller.enqueue(
              encoder.encode(`event: ${evt.event}\ndata: ${JSON.stringify(evt.payload)}\n\n`)
            );
          } catch {
            // Stream closed
          }
        });

        keepAliveTimer = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': ping\n\n'));
          } catch {
            // Stream closed
          }
        }, 20_000);
      },
      cancel() {
        if (keepAliveTimer) clearInterval(keepAliveTimer);
        if (unsubscribe) unsubscribe();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
