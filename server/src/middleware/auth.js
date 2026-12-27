import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db/index.js';

export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      username: user.username,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, config.jwtSecret);
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Yetkilendirme gerekli', code: 'UNAUTHORIZED' });
    }
    const payload = verifyAuthToken(token);
    const userId = Number(payload.sub);
    if (!Number.isFinite(userId)) {
      return res.status(401).json({ error: 'Geçersiz oturum', code: 'INVALID_TOKEN' });
    }
    const { rows } = await query(
      `SELECT id, username, email, language, coins, xp, level, high_score, total_score,
              total_distance, total_games, total_obstacles, best_streak, mp_wins, created_at
       FROM users WHERE id = $1`,
      [userId]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'Kullanıcı bulunamadı', code: 'USER_NOT_FOUND' });
    }
    req.user = rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Oturum süresi doldu veya geçersiz', code: 'INVALID_TOKEN' });
  }
}

export async function loadUserFullProfile(userId) {
  const { rows: userRows } = await query(
    `SELECT id, username, email, language, coins, xp, level, high_score, total_score,
            total_distance, total_games, total_obstacles, best_streak, mp_wins, created_at
     FROM users WHERE id = $1`,
    [userId]
  );
  if (!userRows.length) return null;

  const { rows: invRows } = await query(
    `SELECT item_id, source, acquired_at FROM user_inventory WHERE user_id = $1 ORDER BY acquired_at ASC`,
    [userId]
  );

  const { rows: loadoutRows } = await query(
    `SELECT species_id, hair_id, hat_id, mask_id, glasses_id, neck_id, back_id,
            costume_id, legendary_id, color_preset_id, custom_primary, custom_belly, custom_accent
     FROM user_loadout WHERE user_id = $1`,
    [userId]
  );

  const loadout = loadoutRows[0] || {
    species_id: 'species_classic_green',
    hair_id: null,
    hat_id: null,
    mask_id: null,
    glasses_id: null,
    neck_id: null,
    back_id: null,
    costume_id: null,
    legendary_id: null,
    color_preset_id: null,
    custom_primary: null,
    custom_belly: null,
    custom_accent: null,
  };

  const u = userRows[0];
  return {
    id: Number(u.id),
    username: u.username,
    email: u.email,
    language: u.language || 'tr',
    coins: Number(u.coins),
    xp: Number(u.xp),
    level: Number(u.level),
    highScore: Number(u.high_score),
    totalScore: Number(u.total_score),
    totalDistance: Number(u.total_distance),
    totalGames: Number(u.total_games),
    totalObstacles: Number(u.total_obstacles),
    bestStreak: Number(u.best_streak),
    mpWins: Number(u.mp_wins),
    createdAt: u.created_at,
    inventory: invRows.map((r) => ({
      itemId: r.item_id,
      source: r.source,
      acquiredAt: r.acquired_at,
    })),
    loadout,
  };
}
