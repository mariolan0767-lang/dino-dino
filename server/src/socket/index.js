import { Server } from 'socket.io';
import { config } from '../config.js';
import { verifyAuthToken, loadUserFullProfile } from '../middleware/auth.js';
import { RoomManager } from '../services/roomManager.js';
import { startServerRun, finishServerRun } from '../services/economy.js';

export function setupSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.isProd ? config.corsOrigins : true,
      credentials: true,
    },
    pingInterval: 10000,
    pingTimeout: 20000,
    transports: ['websocket', 'polling'],
  });

  const roomManager = new RoomManager();
  const countdownTimers = new Map(); // code -> timer

  function broadcastPublicRooms() {
    io.to('mp_lobby').emit('rooms:list', roomManager.listPublicRooms());
  }

  function broadcastRoomState(room) {
    io.to(`room:${room.code}`).emit('room:state', roomManager.serializeRoom(room));
  }

  // Cleanup disconnected players after grace window
  setInterval(() => {
    const affected = roomManager.purgeExpiredDisconnects();
    if (affected.length) {
      for (const room of affected) {
        broadcastRoomState(room);
        checkRaceFinish(room);
      }
      broadcastPublicRooms();
    } else {
      broadcastPublicRooms();
    }
  }, 5000);

  async function finalizeRacePlayer(room, player, placement = null) {
    if (!player.runToken || player.finished) return null;
    player.finished = true;
    try {
      const result = await finishServerRun({
        userId: player.userId,
        runToken: player.runToken,
        clientScore: player.score,
        clientDistance: player.distance,
        obstaclesPassed: player.obstaclesPassed,
        maxStreak: player.maxStreak,
        placement,
      });
      player.runToken = null;
      return result;
    } catch (err) {
      console.warn('[SOCKET] finalizeRacePlayer skipped:', err.message);
      player.runToken = null;
      return null;
    }
  }

  async function checkRaceFinish(room) {
    if (room.status !== 'racing') return;
    const players = Array.from(room.players.values());
    const anyAlive = players.some((p) => p.alive);
    if (anyAlive) return;

    room.status = 'finished';
    const standings = roomManager.getStandings(room);

    // Finalize any unfinalized players (e.g., winner who died last)
    const rewardsByUser = {};
    for (const s of standings) {
      const p = room.players.get(s.userId);
      if (p && p.runToken) {
        const res = await finalizeRacePlayer(room, p, s.placement);
        if (res) rewardsByUser[s.userId] = res;
      }
    }

    io.to(`room:${room.code}`).emit('race:finished', {
      roomCode: room.code,
      standings,
      rewardsByUser,
    });
    broadcastRoomState(room);
    broadcastPublicRooms();
  }

  async function beginRaceCountdown(room) {
    if (room.status !== 'waiting') return;
    room.status = 'countdown';
    room.countdownEndsAt = Date.now() + 3400;
    broadcastRoomState(room);
    broadcastPublicRooms();

    io.to(`room:${room.code}`).emit('race:countdown', {
      seconds: 3,
      seed: room.seed,
      countdownEndsAt: room.countdownEndsAt,
    });

    if (countdownTimers.has(room.code)) clearTimeout(countdownTimers.get(room.code));
    const timer = setTimeout(async () => {
      countdownTimers.delete(room.code);
      const liveRoom = roomManager.getRoom(room.code);
      if (!liveRoom || liveRoom.status !== 'countdown') return;

      liveRoom.status = 'racing';
      liveRoom.startedAt = Date.now();

      // Issue individual HMAC-signed runTokens for every player with the SAME shared seed!
      const tokenMap = {};
      for (const p of liveRoom.players.values()) {
        p.alive = true;
        p.finished = false;
        p.score = 0;
        p.distance = 0;
        p.obstaclesPassed = 0;
        p.maxStreak = 0;
        p.y = 0;
        p.ducking = false;
        p.speed = 14;
        p.crashedAt = null;
        try {
          const run = await startServerRun({
            userId: p.userId,
            mode: 'multiplayer',
            roomCode: liveRoom.code,
            fixedSeed: liveRoom.seed,
          });
          p.runToken = run.runToken;
          tokenMap[p.userId] = run.runToken;
        } catch (err) {
          console.error('[SOCKET] Failed to create run for player:', err.message);
        }
      }

      io.to(`room:${liveRoom.code}`).emit('race:start', {
        roomCode: liveRoom.code,
        seed: liveRoom.seed,
        startedAt: liveRoom.startedAt,
        runTokens: tokenMap,
      });
      broadcastRoomState(liveRoom);
      broadcastPublicRooms();
    }, 3400);

    countdownTimers.set(room.code, timer);
  }

  // Authenticate every socket connection via JWT
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        return next(new Error('AUTH_REQUIRED'));
      }
      const payload = verifyAuthToken(String(token));
      const userId = Number(payload.sub);
      const profile = await loadUserFullProfile(userId);
      if (!profile) return next(new Error('USER_NOT_FOUND'));
      socket.data.user = profile;
      next();
    } catch (err) {
      next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join('mp_lobby');

    // Auto-check if this user can reconnect to an active room
    const existingRoom = roomManager.getRoomByUser(user.id);
    if (existingRoom) {
      const p = existingRoom.players.get(user.id);
      if (p) {
        p.socketId = socket.id;
        p.connected = true;
        p.disconnectedAt = null;
        p.username = user.username;
        socket.join(`room:${existingRoom.code}`);
        socket.emit('room:reconnected', roomManager.serializeRoom(existingRoom));
        broadcastRoomState(existingRoom);
      }
    }

    socket.emit('rooms:list', roomManager.listPublicRooms());

    socket.on('rooms:get', () => {
      socket.emit('rooms:list', roomManager.listPublicRooms());
    });

    socket.on('room:create', async (payload = {}, cb) => {
      try {
        const fresh = await loadUserFullProfile(user.id);
        socket.data.user = fresh;
        const room = roomManager.createRoom({
          hostUser: fresh,
          loadout: fresh.loadout,
          name: String(payload.name || `${fresh.username} Odası`).trim(),
          isPrivate: Boolean(payload.isPrivate),
          maxPlayers: Number(payload.maxPlayers || 6),
        });
        const player = room.players.get(fresh.id);
        if (player) player.socketId = socket.id;
        socket.join(`room:${room.code}`);
        broadcastRoomState(room);
        broadcastPublicRooms();
        cb?.({ ok: true, room: roomManager.serializeRoom(room) });
      } catch (err) {
        cb?.({ ok: false, error: 'Oda oluşturulamadı' });
      }
    });

    socket.on('room:join', async (payload = {}, cb) => {
      try {
        const fresh = await loadUserFullProfile(user.id);
        socket.data.user = fresh;
        const res = roomManager.joinRoom({
          code: payload.code,
          user: fresh,
          loadout: fresh.loadout,
          socketId: socket.id,
        });
        if (res.error) {
          cb?.({ ok: false, error: res.error, code: res.code });
          return;
        }
        socket.join(`room:${res.room.code}`);
        broadcastRoomState(res.room);
        broadcastPublicRooms();
        cb?.({ ok: true, room: roomManager.serializeRoom(res.room), reconnected: res.reconnected });
      } catch (err) {
        cb?.({ ok: false, error: 'Odaya katılınamadı' });
      }
    });

    socket.on('room:leave', (cb) => {
      const result = roomManager.leaveRoom(user.id);
      if (result) {
        socket.leave(`room:${result.code}`);
        if (!result.deleted && result.room) {
          broadcastRoomState(result.room);
          checkRaceFinish(result.room);
        }
        broadcastPublicRooms();
      }
      cb?.({ ok: true });
    });

    socket.on('room:ready', (payload = {}) => {
      const room = roomManager.getRoomByUser(user.id);
      if (!room || room.status !== 'waiting') return;
      const p = room.players.get(user.id);
      if (!p) return;
      p.ready = Boolean(payload.ready);
      broadcastRoomState(room);
    });

    socket.on('room:refreshLoadout', async () => {
      const room = roomManager.getRoomByUser(user.id);
      if (!room) return;
      const fresh = await loadUserFullProfile(user.id);
      const p = room.players.get(user.id);
      if (p && fresh) {
        p.loadout = fresh.loadout;
        p.username = fresh.username;
        p.level = fresh.level;
        broadcastRoomState(room);
      }
    });

    socket.on('room:start', async (cb) => {
      const room = roomManager.getRoomByUser(user.id);
      if (!room) return cb?.({ ok: false, error: 'Odada değilsiniz' });
      if (room.hostId !== user.id) {
        return cb?.({ ok: false, error: 'Yalnızca oda kurucusu yarışı başlatabilir' });
      }
      if (room.status !== 'waiting') {
        return cb?.({ ok: false, error: 'Yarış zaten başladı' });
      }
      await beginRaceCountdown(room);
      cb?.({ ok: true });
    });

    socket.on('room:rematch', (cb) => {
      const room = roomManager.getRoomByUser(user.id);
      if (!room) return cb?.({ ok: false, error: 'Odada değilsiniz' });
      if (room.hostId !== user.id) {
        return cb?.({ ok: false, error: 'Yalnızca oda kurucusu yeni tur başlatabilir' });
      }
      roomManager.resetRoomForRematch(room);
      io.to(`room:${room.code}`).emit('room:rematch', roomManager.serializeRoom(room));
      broadcastRoomState(room);
      broadcastPublicRooms();
      cb?.({ ok: true });
    });

    // High-frequency live race state update (throttled client-side to ~15Hz, validated here)
    socket.on('race:state', (state = {}) => {
      const room = roomManager.getRoomByUser(user.id);
      if (!room || room.status !== 'racing') return;
      const p = room.players.get(user.id);
      if (!p || !p.alive) return;

      const elapsedSec = room.startedAt ? Math.max(0, (Date.now() - room.startedAt) / 1000) : 0;
      const maxScore = Math.floor(elapsedSec + 3);

      p.y = Math.max(-3, Math.min(8, Number(state.y) || 0));
      p.ducking = Boolean(state.ducking);
      p.score = Math.min(Math.max(0, Number(state.score) || 0), maxScore);
      p.distance = Math.min(Math.max(0, Number(state.distance) || 0), (elapsedSec + 3) * 44);
      p.obstaclesPassed = Math.min(Math.max(0, Number(state.obstaclesPassed) || 0), Math.floor(elapsedSec * 1.8) + 2);
      p.maxStreak = Math.min(Math.max(0, Number(state.maxStreak) || 0), p.obstaclesPassed);
      p.speed = Math.max(10, Math.min(45, Number(state.speed) || 14));

      socket.to(`room:${room.code}`).emit('race:playerUpdate', {
        userId: p.userId,
        y: p.y,
        ducking: p.ducking,
        score: Math.floor(p.score),
        distance: Math.floor(p.distance),
        obstaclesPassed: Math.floor(p.obstaclesPassed),
        speed: p.speed,
        alive: p.alive,
      });
    });

    socket.on('race:crashed', async (payload = {}, cb) => {
      const room = roomManager.getRoomByUser(user.id);
      if (!room || room.status !== 'racing') return cb?.({ ok: false });
      const p = room.players.get(user.id);
      if (!p || !p.alive) return cb?.({ ok: false });

      const elapsedSec = room.startedAt ? Math.max(0, (Date.now() - room.startedAt) / 1000) : 0;
      const maxScore = Math.floor(elapsedSec + 3);

      p.alive = false;
      p.crashedAt = Date.now();
      p.score = Math.min(Math.max(p.score, Math.floor(Number(payload.score) || 0)), maxScore);
      p.distance = Math.min(Math.max(p.distance, Math.floor(Number(payload.distance) || 0)), (elapsedSec + 3) * 44);
      p.obstaclesPassed = Math.min(
        Math.max(p.obstaclesPassed, Math.floor(Number(payload.obstaclesPassed) || 0)),
        Math.floor(elapsedSec * 1.8) + 2
      );
      p.maxStreak = Math.min(Math.max(p.maxStreak, Math.floor(Number(payload.maxStreak) || 0)), p.obstaclesPassed);

      const aliveCount = Array.from(room.players.values()).filter((pl) => pl.alive).length;
      const placement = aliveCount + 1;

      io.to(`room:${room.code}`).emit('race:playerCrashed', {
        userId: p.userId,
        username: p.username,
        score: Math.floor(p.score),
        distance: Math.floor(p.distance),
        placement,
      });

      const reward = await finalizeRacePlayer(room, p, placement);
      cb?.({ ok: true, placement, reward });

      broadcastRoomState(room);
      await checkRaceFinish(room);
    });

    socket.on('room:chat', (payload = {}) => {
      const room = roomManager.getRoomByUser(user.id);
      if (!room) return;
      const text = String(payload.message || '').trim().slice(0, 120);
      if (!text) return;
      io.to(`room:${room.code}`).emit('room:chat', {
        userId: user.id,
        username: user.username,
        message: text,
        at: Date.now(),
      });
    });

    socket.on('disconnect', () => {
      const info = roomManager.markDisconnected(user.id);
      if (info) {
        broadcastRoomState(info.room);
      }
    });
  });

  return io;
}
