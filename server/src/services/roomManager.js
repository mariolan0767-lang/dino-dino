import crypto from 'crypto';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS_LIMIT = 8;
const RECONNECT_GRACE_MS = 20000;

export class RoomManager {
  constructor() {
    this.rooms = new Map(); // code -> room
    this.userRoom = new Map(); // userId -> code
  }

  generateCode() {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[crypto.randomInt(0, ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `D${crypto.randomInt(10000, 99999)}`;
  }

  createRoom({ hostUser, loadout, name, isPrivate = false, maxPlayers = 6 }) {
    // Leave previous room if any
    this.leaveRoom(hostUser.id);

    const code = this.generateCode();
    const clampedMax = Math.max(2, Math.min(MAX_PLAYERS_LIMIT, Number(maxPlayers) || 6));
    const room = {
      code,
      name: (name || `${hostUser.username} Odası`).slice(0, 32),
      isPrivate: Boolean(isPrivate),
      maxPlayers: clampedMax,
      hostId: Number(hostUser.id),
      status: 'waiting', // waiting | countdown | racing | finished
      seed: crypto.randomInt(100000, 999999999),
      startedAt: null,
      countdownEndsAt: null,
      createdAt: Date.now(),
      players: new Map(), // userId -> playerState
    };

    room.players.set(Number(hostUser.id), this.makePlayerState(hostUser, loadout, null));
    this.rooms.set(code, room);
    this.userRoom.set(Number(hostUser.id), code);
    return room;
  }

  makePlayerState(user, loadout, socketId) {
    return {
      userId: Number(user.id),
      username: user.username,
      level: Number(user.level || 1),
      loadout: loadout || null,
      socketId,
      connected: true,
      disconnectedAt: null,
      ready: false,
      alive: true,
      finished: false,
      score: 0,
      distance: 0,
      obstaclesPassed: 0,
      maxStreak: 0,
      y: 0,
      ducking: false,
      speed: 14,
      crashedAt: null,
      runToken: null,
    };
  }

  joinRoom({ code, user, loadout, socketId }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) {
      return { error: 'Oda bulunamadı', code: 'ROOM_NOT_FOUND' };
    }

    const userId = Number(user.id);

    // Reconnect case
    if (room.players.has(userId)) {
      const existing = room.players.get(userId);
      existing.socketId = socketId;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.username = user.username;
      if (loadout) existing.loadout = loadout;
      this.userRoom.set(userId, cleanCode);
      return { room, reconnected: true };
    }

    if (room.players.size >= room.maxPlayers) {
      return { error: 'Oda dolu!', code: 'ROOM_FULL' };
    }

    if (room.status === 'racing' || room.status === 'countdown') {
      return { error: 'Bu odada yarış zaten başladı. Bir sonraki turu bekleyin.', code: 'RACE_IN_PROGRESS' };
    }

    this.leaveRoom(userId);
    const player = this.makePlayerState(user, loadout, socketId);
    room.players.set(userId, player);
    this.userRoom.set(userId, cleanCode);
    return { room, reconnected: false };
  }

  markDisconnected(userId) {
    const code = this.userRoom.get(Number(userId));
    if (!code) return null;
    const room = this.rooms.get(code);
    if (!room) {
      this.userRoom.delete(Number(userId));
      return null;
    }
    const p = room.players.get(Number(userId));
    if (!p) return null;
    p.connected = false;
    p.disconnectedAt = Date.now();
    return { room, player: p };
  }

  purgeExpiredDisconnects() {
    const now = Date.now();
    const affectedRooms = [];
    for (const [code, room] of this.rooms.entries()) {
      let changed = false;
      for (const [uid, p] of room.players.entries()) {
        if (!p.connected && p.disconnectedAt && now - p.disconnectedAt > RECONNECT_GRACE_MS) {
          room.players.delete(uid);
          this.userRoom.delete(uid);
          changed = true;
        }
      }
      if (room.players.size === 0) {
        this.rooms.delete(code);
      } else if (changed) {
        if (!room.players.has(room.hostId)) {
          room.hostId = Array.from(room.players.keys())[0];
        }
        affectedRooms.push(room);
      }
    }
    return affectedRooms;
  }

  leaveRoom(userId) {
    const uid = Number(userId);
    const code = this.userRoom.get(uid);
    if (!code) return null;
    this.userRoom.delete(uid);
    const room = this.rooms.get(code);
    if (!room) return null;

    room.players.delete(uid);
    if (room.players.size === 0) {
      this.rooms.delete(code);
      return { code, deleted: true, room: null };
    }
    if (room.hostId === uid) {
      room.hostId = Array.from(room.players.keys())[0];
    }
    return { code, deleted: false, room };
  }

  getRoomByUser(userId) {
    const code = this.userRoom.get(Number(userId));
    return code ? this.rooms.get(code) || null : null;
  }

  getRoom(code) {
    return this.rooms.get(String(code || '').trim().toUpperCase()) || null;
  }

  listPublicRooms() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (room.isPrivate) continue;
      list.push({
        code: room.code,
        name: room.name,
        hostName: room.players.get(room.hostId)?.username || 'Host',
        playerCount: room.players.size,
        maxPlayers: room.maxPlayers,
        status: room.status,
      });
    }
    list.sort((a, b) => {
      if (a.status === 'waiting' && b.status !== 'waiting') return -1;
      if (a.status !== 'waiting' && b.status === 'waiting') return 1;
      return b.playerCount - a.playerCount;
    });
    return list;
  }

  resetRoomForRematch(room) {
    room.status = 'waiting';
    room.seed = crypto.randomInt(100000, 999999999);
    room.startedAt = null;
    room.countdownEndsAt = null;
    for (const p of room.players.values()) {
      p.ready = false;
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
      p.runToken = null;
    }
  }

  getStandings(room) {
    const players = Array.from(room.players.values());
    players.sort((a, b) => {
      // Alive players beat crashed players; otherwise higher score, then distance
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return b.distance - a.distance;
    });
    return players.map((p, idx) => ({
      placement: idx + 1,
      userId: p.userId,
      username: p.username,
      level: p.level,
      loadout: p.loadout,
      score: Math.floor(p.score),
      distance: Math.floor(p.distance),
      obstaclesPassed: Math.floor(p.obstaclesPassed),
      alive: p.alive,
      connected: p.connected,
    }));
  }

  serializeRoom(room) {
    return {
      code: room.code,
      name: room.name,
      isPrivate: room.isPrivate,
      maxPlayers: room.maxPlayers,
      hostId: room.hostId,
      status: room.status,
      seed: room.seed,
      startedAt: room.startedAt,
      countdownEndsAt: room.countdownEndsAt,
      players: Array.from(room.players.values()).map((p) => ({
        userId: p.userId,
        username: p.username,
        level: p.level,
        loadout: p.loadout,
        connected: p.connected,
        ready: p.ready,
        alive: p.alive,
        finished: p.finished,
        score: Math.floor(p.score),
        distance: Math.floor(p.distance),
        obstaclesPassed: Math.floor(p.obstaclesPassed),
        y: p.y,
        ducking: p.ducking,
        speed: p.speed,
      })),
    };
  }
}
