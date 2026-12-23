require('dotenv').config();
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { Server } = require('socket.io');
const ACTIONS = require('./src/Action');
const { RoomStore, validateJoin } = require('./server/rooms');
const { runCode } = require('./server/judge0');

const allowedOrigins = () =>
  [
    'http://localhost:3000',
    ...(process.env.FRONTEND_URL || '').split(','),
  ]
    .map((origin) => origin.trim())
    .filter(Boolean);

// Very small fixed-window rate limiter for the code runner (per IP).
const createRateLimiter = ({ windowMs, max }) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const entry = hits.get(req.ip);
    if (!entry || now - entry.start > windowMs) {
      hits.set(req.ip, { start: now, count: 1 });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return res.status(429).json({ error: 'Too many runs, please wait a minute and try again' });
    }
    return next();
  };
};

function createServer({ runner = runCode } = {}) {
  const app = express();
  const server = http.createServer(app);
  const origins = allowedOrigins();
  const rooms = new RoomStore();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: origins, credentials: true }));
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (req, res) => {
    res.status(200).json({
      status: 'healthy',
      connections: io.engine.clientsCount,
      rooms: rooms.rooms.size,
      uptime: process.uptime(),
    });
  });

  app.post(
    '/api/run',
    createRateLimiter({ windowMs: 60 * 1000, max: Number(process.env.RUN_LIMIT_PER_MINUTE) || 20 }),
    async (req, res) => {
      const { language, code, stdin } = req.body || {};
      if (typeof code !== 'string' || !code.trim()) {
        return res.status(400).json({ error: 'Please write some code first' });
      }
      try {
        const result = await runner({ language, code, stdin: typeof stdin === 'string' ? stdin : '' });
        return res.json(result);
      } catch (err) {
        console.error('Run failed:', err.message);
        return res.status(err.status || 500).json({ error: err.message || 'Execution failed' });
      }
    }
  );

  // Serve the production React build when it exists, so one process can
  // host both the UI and the realtime backend.
  const buildDir = path.join(__dirname, 'build');
  if (fs.existsSync(path.join(buildDir, 'index.html'))) {
    app.use(express.static(buildDir));
    app.get('*', (req, res) => res.sendFile(path.join(buildDir, 'index.html')));
  }

  const io = new Server(server, {
    cors: { origin: origins, methods: ['GET', 'POST'], credentials: true },
    maxHttpBufferSize: 256 * 1024,
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000 },
  });

  const leaveCurrentRoom = (socket) => {
    const { roomId } = socket.data;
    if (!roomId) return;
    const username = socket.data.username;
    socket.leave(roomId);
    socket.data.roomId = null;
    const room = rooms.removeMember(roomId, socket.id);
    if (room) {
      io.to(roomId).emit(ACTIONS.DISCONNECTED, {
        socketId: socket.id,
        username,
        clients: rooms.clients(roomId),
        hostId: room.hostId,
        locked: room.locked,
      });
    }
  };

  io.on('connection', (socket) => {
    const reply = (ack, payload) => {
      if (typeof ack === 'function') ack(payload);
    };

    socket.on(ACTIONS.JOIN, (payload, ack) => {
      const joined = validateJoin(payload);
      if (joined.error) return reply(ack, { error: joined.error });
      const { roomId, username } = joined;

      if (socket.data.roomId && socket.data.roomId !== roomId) leaveCurrentRoom(socket);
      socket.data.roomId = roomId;
      socket.data.username = username;
      socket.join(roomId);
      rooms.addMember(roomId, socket.id, username);

      const clients = rooms.clients(roomId);
      reply(ack, { clients, roomState: rooms.snapshot(roomId) });
      io.to(roomId).emit(ACTIONS.JOINED, {
        clients,
        username,
        socketId: socket.id,
        hostId: rooms.get(roomId).hostId,
      });
    });

    socket.on(ACTIONS.CODE_CHANGE, ({ code } = {}) => {
      const { roomId } = socket.data;
      if (!roomId) return;
      if (rooms.setCode(roomId, socket.id, code)) {
        socket.to(roomId).emit(ACTIONS.SYNC_CODE, { code });
      } else {
        // Rejected (locked or too large): resync the sender with the room copy.
        socket.emit(ACTIONS.SYNC_CODE, { code: rooms.get(roomId)?.code ?? '' });
      }
    });

    socket.on(ACTIONS.SYNC_CODE, () => {
      const room = rooms.get(socket.data.roomId);
      if (room) socket.emit(ACTIONS.SYNC_CODE, { code: room.code });
    });

    socket.on(ACTIONS.LOCK_ACCESS, ({ locked } = {}) => {
      const { roomId } = socket.data;
      if (roomId && rooms.setLocked(roomId, socket.id, locked)) {
        io.to(roomId).emit(ACTIONS.LOCK_ACCESS, { locked: rooms.get(roomId).locked });
      }
    });

    socket.on(ACTIONS.LANGUAGE_CHANGE, ({ language } = {}) => {
      const { roomId } = socket.data;
      if (roomId && rooms.setLanguage(roomId, socket.id, language)) {
        socket.to(roomId).emit(ACTIONS.LANGUAGE_CHANGE, { language, username: socket.data.username });
      }
    });

    socket.on(ACTIONS.DOUBT, ({ doubt } = {}) => {
      const { roomId } = socket.data;
      const username = roomId && rooms.addDoubt(roomId, socket.id, doubt);
      if (username) {
        io.to(roomId).emit(ACTIONS.DOUBT, { doubts: rooms.snapshot(roomId).doubts, username });
      }
    });

    socket.on(ACTIONS.LEAVE, () => leaveCurrentRoom(socket));
    socket.on('disconnecting', () => leaveCurrentRoom(socket));
  });

  return { app, server, io, rooms };
}

if (require.main === module) {
  const { server } = createServer();
  const PORT = process.env.PORT || 8000;
  server.listen(PORT, () => {
    console.log(`CodeTogether server running on port ${PORT}`);
    console.log(`Allowed origins: ${allowedOrigins().join(', ')}`);
  });
}

module.exports = { createServer };
