import { EventEmitter } from 'node:events';

const bus = globalThis.__corouteRealtimeBus || new EventEmitter();
bus.setMaxListeners(200);
globalThis.__corouteRealtimeBus = bus;

/**
 * Broadcasts a newly created group message to SSE listeners and Socket.IO room (if active).
 */
export function broadcastGroupMessage(groupId, messagePayload) {
  const gid = String(groupId);
  bus.emit(`group:${gid}`, { event: 'message', payload: messagePayload });

  if (globalThis.__corouteIo) {
    globalThis.__corouteIo.to(`group:${gid}`).emit('group:message', messagePayload);
  }
}

/**
 * Subscribes an SSE listener for a specific group channel.
 */
export function subscribeGroupEvents(groupId, listener) {
  const channel = `group:${String(groupId)}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
