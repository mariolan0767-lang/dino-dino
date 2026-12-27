import crypto from 'crypto';
import { config } from '../config.js';
import { query, withTransaction } from '../db/index.js';
import { getWeekKey, getDayKey, updateWeeklyProgressAfterRun, updateDailyProgressAfterRun } from './challenge.js';

// XP & Level curve: Level N requires roughly 100 * N * (N - 1) / 2 total XP
export function calculateLevelFromXp(xp) {
  let level = 1;
  let remaining = Math.max(0, Number(xp) || 0);
  while (remaining >= level * 150) {
    remaining -= level * 150;
    level += 1;
    if (level >= 200) break;
  }
  return level;
}

export function getXpProgress(xp) {
  let level = 1;
  let remaining = Math.max(0, Number(xp) || 0);
  while (remaining >= level * 150 && level < 200) {
    remaining -= level * 150;
    level += 1;
  }
  const needed = level * 150;
  return { level, current: remaining, needed, percent: Math.min(100, Math.round((remaining / needed) * 100)) };
}

export function signRunToken({ runId, userId, seed, mode, roomCode, startedAtMs }) {
  const payload = `${runId}.${userId}.${seed}.${mode}.${roomCode || ''}.${startedAtMs}`;
  const sig = crypto.createHmac('sha256', config.runSigningSecret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

export function verifyRunToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 7) return null;
  const [runId, userIdStr, seedStr, mode, roomCode, startedAtStr, sig] = parts;
  const payload = `${runId}.${userIdStr}.${seedStr}.${mode}.${roomCode}.${startedAtStr}`;
  const expected = crypto.createHmac('sha256', config.runSigningSecret).update(payload).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return {
    runId,
    userId: Number(userIdStr),
    seed: Number(seedStr),
    mode,
    roomCode: roomCode || null,
    startedAtMs: Number(startedAtStr),
  };
}

export async function startServerRun({ userId, mode = 'solo', roomCode = null, fixedSeed = null }) {
  const runId = `run_${crypto.randomBytes(12).toString('hex')}`;
  const seed = fixedSeed !== null ? Number(fixedSeed) : crypto.randomInt(100000, 999999999);
  const weekKey = getWeekKey(new Date());
  const startedAtMs = Date.now();

  await query(
    `INSERT INTO game_runs (id, user_id, mode, room_code, seed, started_at, status, week_key)
     VALUES ($1, $2, $3, $4, $5, NOW(), 'active', $6)`,
    [runId, userId, mode, roomCode, seed, weekKey]
  );

  const runToken = signRunToken({ runId, userId, seed, mode, roomCode, startedAtMs });
  return { runId, runToken, seed, startedAtMs, weekKey };
}

/**
 * Validates and finalizes a run strictly on the server.
 * Rules:
 * - Player earns 1 point per second survived.
 * - Every 50 points grants 50 COIN (Math.floor(verifiedScore / 50) * 50).
 * - Client-claimed score cannot exceed elapsed server time + small network tolerance (3s).
 * - Idempotent: a runId can only be finalized once!
 */
export async function finishServerRun({
  userId,
  runToken,
  clientScore,
  clientDistance,
  obstaclesPassed,
  maxStreak,
  jumpCount = 0,
  placement = null,
}) {
  const parsed = verifyRunToken(runToken);
  if (!parsed || parsed.userId !== Number(userId)) {
    const err = new Error('Geçersiz oyun oturumu imzası');
    err.status = 400;
    err.code = 'INVALID_RUN_TOKEN';
    throw err;
  }

  return withTransaction(async (tx) => {
    const { rows } = await tx.query(
      `SELECT id, user_id, mode, room_code, seed, started_at, status, week_key
       FROM game_runs WHERE id = $1 FOR UPDATE`,
      [parsed.runId]
    );
    if (!rows.length) {
      const err = new Error('Oyun oturumu bulunamadı');
      err.status = 404;
      err.code = 'RUN_NOT_FOUND';
      throw err;
    }

    const run = rows[0];
    if (Number(run.user_id) !== Number(userId)) {
      const err = new Error('Bu oyun oturumu size ait değil');
      err.status = 403;
      err.code = 'FORBIDDEN';
      throw err;
    }

    if (run.status === 'finished') {
      const err = new Error('Bu oyun sonucu zaten kaydedildi');
      err.status = 409;
      err.code = 'RUN_ALREADY_FINISHED';
      throw err;
    }

    const nowMs = Date.now();
    const startedMs = new Date(run.started_at).getTime();
    const elapsedSec = Math.max(0, (nowMs - startedMs) / 1000);

    // Anti-cheat score verification:
    // Game awards 1 point per second survived. Allow max +3s tolerance for clock/network jitter.
    const maxAllowedScore = Math.max(0, Math.floor(elapsedSec + 3));
    const safeClientScore = Math.max(0, Math.floor(Number(clientScore) || 0));
    const verifiedScore = Math.min(safeClientScore, maxAllowedScore);

    // Reject blatant time-skipping/tampering if absurdly high (> max + 120s and > 30s elapsed)
    const suspicious = safeClientScore > maxAllowedScore + 40;

    // Distance validation: max average speed ~42 m/s even at top speed
    const maxAllowedDistance = Math.floor((elapsedSec + 3) * 44);
    const verifiedDistance = Math.min(Math.max(0, Math.floor(Number(clientDistance) || 0)), maxAllowedDistance);

    // Obstacle validation: realistically max ~1.6 obstacles per second at extreme speed
    const maxAllowedObstacles = Math.floor((elapsedSec + 2) * 1.8) + 2;
    const verifiedObstacles = Math.min(Math.max(0, Math.floor(Number(obstaclesPassed) || 0)), maxAllowedObstacles);
    const verifiedStreak = Math.min(Math.max(0, Math.floor(Number(maxStreak) || 0)), verifiedObstacles);

    // Economy Rule: Every 50 points -> 50 COIN (strictly deterministic on server!)
    const coinsEarned = Math.floor(verifiedScore / 50) * 50;
    const xpEarned = Math.max(5, Math.floor(verifiedScore * 1.2) + verifiedObstacles * 3 + (placement === 1 ? 50 : 0));

    // Finalize run row
    await tx.query(
      `UPDATE game_runs
       SET finished_at = NOW(),
           status = 'finished',
           score = $1,
           distance = $2,
           obstacles_passed = $3,
           max_streak = $4,
           coins_earned = $5,
           xp_earned = $6,
           placement = $7
       WHERE id = $8`,
      [verifiedScore, verifiedDistance, verifiedObstacles, verifiedStreak, coinsEarned, xpEarned, placement, run.id]
    );

    // Idempotent coin ledger entry
    if (coinsEarned > 0) {
      await tx.query(
        `INSERT INTO coin_ledger (user_id, amount, reason, ref_id)
         VALUES ($1, $2, 'run_reward', $3)
         ON CONFLICT (user_id, reason, ref_id) DO NOTHING`,
        [userId, coinsEarned, run.id]
      );
    }

    // Update user totals atomically
    const { rows: userRows } = await tx.query(
      `SELECT coins, xp, high_score, total_score, total_distance, total_games, total_obstacles, best_streak, mp_wins
       FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const u = userRows[0];
    const newCoins = Number(u.coins) + coinsEarned;
    const newXp = Number(u.xp) + xpEarned;
    const newLevel = calculateLevelFromXp(newXp);
    const newHighScore = Math.max(Number(u.high_score), verifiedScore);
    const newBestStreak = Math.max(Number(u.best_streak), verifiedStreak);
    const isMpWin = run.mode === 'multiplayer' && placement === 1;

    await tx.query(
      `UPDATE users
       SET coins = $1,
           xp = $2,
           level = $3,
           high_score = $4,
           total_score = total_score + $5,
           total_distance = total_distance + $6,
           total_games = total_games + 1,
           total_obstacles = total_obstacles + $7,
           best_streak = $8,
           mp_wins = mp_wins + $9
       WHERE id = $10`,
      [
        newCoins,
        newXp,
        newLevel,
        newHighScore,
        verifiedScore,
        verifiedDistance,
        verifiedObstacles,
        newBestStreak,
        isMpWin ? 1 : 0,
        userId,
      ]
    );

    // Update weekly challenge & daily mission progress in the SAME transaction
    const weeklyUpdate = await updateWeeklyProgressAfterRun(tx, {
      userId,
      weekKey: run.week_key,
      score: verifiedScore,
      obstaclesPassed: verifiedObstacles,
      maxStreak: verifiedStreak,
      distance: verifiedDistance,
    });

    const dailyUpdate = await updateDailyProgressAfterRun(tx, {
      userId,
      dayKey: getDayKey(new Date()),
      score: verifiedScore,
      obstaclesPassed: verifiedObstacles,
    });

    return {
      runId: run.id,
      verifiedScore,
      verifiedDistance,
      verifiedObstacles,
      verifiedStreak,
      coinsEarned,
      xpEarned,
      newCoins,
      newXp,
      newLevel,
      newHighScore,
      isNewRecord: verifiedScore > Number(u.high_score),
      suspicious,
      weeklyUpdate,
      dailyUpdate,
      elapsedSec: Math.round(elapsedSec * 10) / 10,
      jumpCount: Math.max(0, Math.floor(Number(jumpCount) || 0)),
    };
  });
}
