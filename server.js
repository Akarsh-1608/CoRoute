import { createServer } from 'node:http';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';
import { verifySessionToken, SESSION_COOKIE_NAME } from './src/lib/auth.js';
import { connectDB } from './src/lib/db.js';
import RideGroup from './src/models/RideGroup.js';
import User from './src/models/User.js';

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME || 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handler = app.getRequestHandler();

function parseCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  const match = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

app.prepare().then(() => {
  const httpServer = createServer(handler);

  const io = new SocketIOServer(httpServer, {
    path: '/api/socket',
    cors: {
      origin: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
      credentials: true,
    },
  });

  globalThis.__corouteIo = io;

  io.use(async (socket, nextMiddleware) => {
    try {
      const token = parseCookie(socket.handshake.headers.cookie, SESSION_COOKIE_NAME);
      const payload = await verifySessionToken(token);
      if (!payload?.sub) {
        return nextMiddleware(new Error('Unauthorized'));
      }
      await connectDB();
      const user = await User.findById(payload.sub).select('name role accountStatus').lean();
      if (!user || user.accountStatus !== 'active') {
        return nextMiddleware(new Error('Account inactive'));
      }
      socket.user = { id: String(user._id), name: user.name, role: user.role };
      return nextMiddleware();
    } catch {
      return nextMiddleware(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('group:join', async (groupId, ack) => {
      try {
        await connectDB();
        const group = await RideGroup.findById(groupId).select('hostId members').lean();
        if (!group) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Group not found' });
          return;
        }
        const isMember =
          String(group.hostId) === socket.user.id ||
          (group.members || []).some((m) => String(m.userId) === socket.user.id);
        if (!isMember) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Access denied' });
          return;
        }
        socket.join(`group:${String(groupId)}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch {
        if (typeof ack === 'function') ack({ ok: false, error: 'Failed to join room' });
      }
    });

    socket.on('group:leave', (groupId) => {
      socket.leave(`group:${String(groupId)}`);
    });
  });

  httpServer.listen(port, () => {
    console.log(`> CoRoute server with Socket.IO ready on http://${hostname}:${port}`);
  });
});
