import crypto from 'crypto';
import { query, withTransaction } from '../db/index.js';
import { CATALOG_ITEMS, RARITIES } from '../data/catalog.js';

// Weekly challenge pool that rotates automatically every Monday 00:00 UTC
const CHALLENGE_TEMPLATES = [
  {
    templateId: 'dino_survivor',
    title_tr: 'DINO SURVIVOR',
    title_en: 'DINO SURVIVOR',
    description_tr: 'Gerçek bir hayatta kalma ustası olduğunu kanıtla ve Rastgele Ödül Kutusunu kap!',
    description_en: 'Prove you are a true survival master and claim the Random Reward Box!',
    tasks: [
      { id: 'single_score', type: 'single_score', target: 500, label_tr: 'Tek oyunda 500 puana ulaş', label_en: 'Reach 500 points in a single run' },
      { id: 'streak_obstacles', type: 'max_streak', target: 10, label_tr: '10 engeli arka arkaya geç', label_en: 'Pass 10 obstacles in a row' },
      { id: 'complete_games', type: 'games_completed', target: 3, label_tr: '3 oyun tamamla', label_en: 'Complete 3 games' },
    ],
  },
  {
    templateId: 'desert_marathon',
    title_tr: 'ÇÖL MARATONU',
    title_en: 'DESERT MARATHON',
    description_tr: 'Bu hafta toplam puanları topla ve kaktüslerin üzerinden durmadan atla!',
    description_en: 'Rack up total points this week and leap nonstop over desert cacti!',
    tasks: [
      { id: 'total_score', type: 'total_score', target: 1000, label_tr: 'Toplam 1000 puan kazan', label_en: 'Earn 1000 total points' },
      { id: 'total_obstacles', type: 'total_obstacles', target: 40, label_tr: 'Toplam 40 engeli aş', label_en: 'Clear 40 total obstacles' },
      { id: 'complete_games', type: 'games_completed', target: 5, label_tr: '5 oyun tamamla', label_en: 'Complete 5 games' },
    ],
  },
  {
    templateId: 'untouchable_runner',
    title_tr: 'DOKUNULMAZ KOŞUCU',
    title_en: 'UNTOUCHABLE RUNNER',
    description_tr: 'Hız arttıkça reflekslerini konuştur! Çarpmadan uzun süre hayatta kal.',
    description_en: 'Flex your reflexes as the speed ramps up! Survive without crashing.',
    tasks: [
      { id: 'single_score', type: 'single_score', target: 250, label_tr: 'Tek oyunda 250 saniye hayatta kal', label_en: 'Survive 250 seconds in one run' },
      { id: 'clean_runs', type: 'clean_runs_50', target: 5, label_tr: '5 kez en az 50 puanlık temiz koşu yap', label_en: 'Finish 5 runs with at least 50 points' },
      { id: 'streak_obstacles', type: 'max_streak', target: 20, label_tr: '20 engeli arka arkaya geç', label_en: 'Pass 20 obstacles in a row' },
    ],
  },
  {
    templateId: 'canyon_legend',
    title_tr: 'KANYON EFSANESİ',
    title_en: 'CANYON LEGEND',
    description_tr: 'Mesafe rekorları kır ve nadir efsanevi aksesuar şansı yakala!',
    description_en: 'Smash distance records and earn a shot at rare legendary gear!',
    tasks: [
      { id: 'total_distance', type: 'total_distance', target: 6000, label_tr: 'Toplam 6000m mesafe koş', label_en: 'Run 6000m total distance' },
      { id: 'total_obstacles', type: 'total_obstacles', target: 60, label_tr: '60 engeli başarıyla geç', label_en: 'Successfully pass 60 obstacles' },
      { id: 'complete_games', type: 'games_completed', target: 4, label_tr: '4 oyun tamamla', label_en: 'Complete 4 games' },
    ],
  },
];

export const DAILY_MISSIONS = [
  { id: 'daily_play_2', type: 'games_played', target: 2, coins: 40, label_tr: 'Bugün 2 oyun oyna', label_en: 'Play 2 games today' },
  { id: 'daily_score_100', type: 'best_score', target: 100, coins: 60, label_tr: 'Tek oyunda 100 puana ulaş', label_en: 'Reach 100 points in one run' },
  { id: 'daily_obs_15', type: 'obstacles_passed', target: 15, coins: 50, label_tr: 'Toplam 15 engel aş', label_en: 'Clear 15 obstacles today' },
];

export function getMondayStartUtc(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

export function getWeekKey(date = new Date()) {
  const mon = getMondayStartUtc(date);
  return mon.toISOString().slice(0, 10); // e.g. '2026-12-21'
}

export function getDayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function getTemplateForWeek(weekKey) {
  // Deterministic week index so the challenge rotates every Monday automatically
  const base = Date.UTC(2025, 0, 6); // A Monday
  const cur = Date.parse(`${weekKey}T00:00:00Z`);
  const weeks = Math.max(0, Math.floor((cur - base) / (7 * 24 * 3600 * 1000)));
  return CHALLENGE_TEMPLATES[weeks % CHALLENGE_TEMPLATES.length];
}

export async function ensureCurrentWeeklyChallenge(date = new Date()) {
  const mon = getMondayStartUtc(date);
  const weekKey = mon.toISOString().slice(0, 10);
  const nextMon = new Date(mon.getTime() + 7 * 24 * 3600 * 1000);

  const { rows } = await query(`SELECT week_key FROM weekly_challenges WHERE week_key = $1`, [weekKey]);
  if (rows.length) return weekKey;

  const tpl = getTemplateForWeek(weekKey);
  await query(
    `INSERT INTO weekly_challenges (
      week_key, template_id, title_tr, title_en, description_tr, description_en,
      tasks_json, starts_at, ends_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9)
    ON CONFLICT (week_key) DO NOTHING`,
    [
      weekKey,
      tpl.templateId,
      tpl.title_tr,
      tpl.title_en,
      tpl.description_tr,
      tpl.description_en,
      JSON.stringify(tpl.tasks),
      mon.toISOString(),
      nextMon.toISOString(),
    ]
  );
  console.log(`[CHALLENGE] Activated weekly challenge for ${weekKey}: ${tpl.title_en}`);
  return weekKey;
}

export async function updateWeeklyProgressAfterRun(tx, { userId, weekKey, score, obstaclesPassed, maxStreak, distance }) {
  // Ensure challenge row exists
  const { rows: chRows } = await tx.query(
    `SELECT week_key, tasks_json FROM weekly_challenges WHERE week_key = $1`,
    [weekKey]
  );
  if (!chRows.length) return null;

  const tasks = Array.isArray(chRows[0].tasks_json) ? chRows[0].tasks_json : JSON.parse(chRows[0].tasks_json);

  const { rows: progRows } = await tx.query(
    `SELECT progress_json, completed, reward_claimed
     FROM user_challenge_progress
     WHERE user_id = $1 AND week_key = $2
     FOR UPDATE`,
    [userId, weekKey]
  );

  const current = progRows.length
    ? (typeof progRows[0].progress_json === 'string' ? JSON.parse(progRows[0].progress_json) : progRows[0].progress_json)
    : {};

  const prevCompleted = progRows.length ? Boolean(progRows[0].completed) : false;

  const next = { ...current };
  for (const task of tasks) {
    const prevVal = Number(next[task.id] || 0);
    switch (task.type) {
      case 'single_score':
        next[task.id] = Math.max(prevVal, score);
        break;
      case 'max_streak':
        next[task.id] = Math.max(prevVal, maxStreak);
        break;
      case 'games_completed':
        next[task.id] = prevVal + 1;
        break;
      case 'total_score':
        next[task.id] = prevVal + score;
        break;
      case 'total_obstacles':
        next[task.id] = prevVal + obstaclesPassed;
        break;
      case 'total_distance':
        next[task.id] = prevVal + distance;
        break;
      case 'clean_runs_50':
        next[task.id] = prevVal + (score >= 50 ? 1 : 0);
        break;
      default:
        break;
    }
  }

  const allDone = tasks.every((t) => Number(next[t.id] || 0) >= Number(t.target));

  if (!progRows.length) {
    await tx.query(
      `INSERT INTO user_challenge_progress (user_id, week_key, progress_json, completed, completed_at)
       VALUES ($1, $2, $3::jsonb, $4, $5)`,
      [userId, weekKey, JSON.stringify(next), allDone, allDone ? new Date().toISOString() : null]
    );
  } else {
    await tx.query(
      `UPDATE user_challenge_progress
       SET progress_json = $1::jsonb,
           completed = $2,
           completed_at = COALESCE(completed_at, $3)
       WHERE user_id = $4 AND week_key = $5`,
      [JSON.stringify(next), allDone || prevCompleted, allDone ? new Date().toISOString() : null, userId, weekKey]
    );
  }

  return {
    progress: next,
    completed: allDone || prevCompleted,
    newlyCompleted: allDone && !prevCompleted,
  };
}

export async function updateDailyProgressAfterRun(tx, { userId, dayKey, score, obstaclesPassed }) {
  const { rows } = await tx.query(
    `SELECT games_played, best_score, obstacles_passed, claimed_keys
     FROM user_daily_progress
     WHERE user_id = $1 AND day_key = $2
     FOR UPDATE`,
    [userId, dayKey]
  );

  if (!rows.length) {
    await tx.query(
      `INSERT INTO user_daily_progress (user_id, day_key, games_played, best_score, obstacles_passed, claimed_keys)
       VALUES ($1, $2, 1, $3, $4, '[]'::jsonb)`,
      [userId, dayKey, score, obstaclesPassed]
    );
    return { games_played: 1, best_score: score, obstacles_passed: obstaclesPassed };
  }

  const cur = rows[0];
  const gamesPlayed = Number(cur.games_played) + 1;
  const bestScore = Math.max(Number(cur.best_score), score);
  const obs = Number(cur.obstacles_passed) + obstaclesPassed;

  await tx.query(
    `UPDATE user_daily_progress
     SET games_played = $1, best_score = $2, obstacles_passed = $3
     WHERE user_id = $4 AND day_key = $5`,
    [gamesPlayed, bestScore, obs, userId, dayKey]
  );

  return { games_played: gamesPlayed, best_score: bestScore, obstacles_passed: obs };
}

/**
 * Cryptographically fair server-side rarity roll:
 * Common 45% | Uncommon 25% | Rare 16% | Epic 9% | Legendary 4% | Mythic 1%
 */
export function rollRarity() {
  const roll = crypto.randomInt(0, 10000) / 100; // 0.00 to 99.99
  let cumulative = 0;
  const order = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
  for (const key of order) {
    cumulative += RARITIES[key].weight;
    if (roll < cumulative) return key;
  }
  return 'common';
}

export async function claimWeeklyRewardBox(userId) {
  const weekKey = await ensureCurrentWeeklyChallenge();

  return withTransaction(async (tx) => {
    const { rows } = await tx.query(
      `SELECT completed, reward_claimed, reward_item_id, reward_rarity, reward_duplicate_coins
       FROM user_challenge_progress
       WHERE user_id = $1 AND week_key = $2
       FOR UPDATE`,
      [userId, weekKey]
    );

    if (!rows.length || !rows[0].completed) {
      const err = new Error('Haftalık görevler henüz tamamlanmadı!');
      err.status = 400;
      err.code = 'CHALLENGE_NOT_COMPLETED';
      throw err;
    }

    if (rows[0].reward_claimed) {
      const err = new Error('Bu haftanın ödül kutusunu zaten açtınız!');
      err.status = 409;
      err.code = 'REWARD_ALREADY_CLAIMED';
      throw err;
    }

    const rolledRarity = rollRarity();
    const { rows: ownedRows } = await tx.query(
      `SELECT item_id FROM user_inventory WHERE user_id = $1`,
      [userId]
    );
    const ownedSet = new Set(ownedRows.map((r) => r.item_id));

    // Eligible pool from that rarity (excluding free starter items)
    const poolOfRarity = CATALOG_ITEMS.filter(
      (i) => i.rarity === rolledRarity && i.unlock_source !== 'starter'
    );
    const unownedPool = poolOfRarity.filter((i) => !ownedSet.has(i.id));

    let chosenItem;
    let isDuplicate = false;
    let duplicateCoins = 0;

    if (unownedPool.length > 0) {
      chosenItem = unownedPool[crypto.randomInt(0, unownedPool.length)];
    } else if (poolOfRarity.length > 0) {
      chosenItem = poolOfRarity[crypto.randomInt(0, poolOfRarity.length)];
      isDuplicate = true;
      duplicateCoins = RARITIES[rolledRarity].duplicateCoins;
    } else {
      const fallback = CATALOG_ITEMS.filter((i) => i.unlock_source !== 'starter');
      chosenItem = fallback[crypto.randomInt(0, fallback.length)];
      isDuplicate = ownedSet.has(chosenItem.id);
      if (isDuplicate) duplicateCoins = RARITIES[chosenItem.rarity].duplicateCoins;
    }

    if (!isDuplicate) {
      await tx.query(
        `INSERT INTO user_inventory (user_id, item_id, source)
         VALUES ($1, $2, 'reward_box')
         ON CONFLICT (user_id, item_id) DO NOTHING`,
        [userId, chosenItem.id]
      );
    } else if (duplicateCoins > 0) {
      await tx.query(
        `INSERT INTO coin_ledger (user_id, amount, reason, ref_id)
         VALUES ($1, $2, 'box_duplicate', $3)
         ON CONFLICT (user_id, reason, ref_id) DO NOTHING`,
        [userId, duplicateCoins, weekKey]
      );
      await tx.query(`UPDATE users SET coins = coins + $1 WHERE id = $2`, [duplicateCoins, userId]);
    }

    await tx.query(
      `UPDATE user_challenge_progress
       SET reward_claimed = TRUE,
           reward_claimed_at = NOW(),
           reward_item_id = $1,
           reward_rarity = $2,
           reward_duplicate_coins = $3
       WHERE user_id = $4 AND week_key = $5`,
      [chosenItem.id, chosenItem.rarity, duplicateCoins, userId, weekKey]
    );

    const { rows: uRows } = await tx.query(`SELECT coins FROM users WHERE id = $1`, [userId]);

    return {
      weekKey,
      rarity: chosenItem.rarity,
      item: chosenItem,
      isDuplicate,
      duplicateCoins,
      newCoins: Number(uRows[0].coins),
    };
  });
}

export async function claimDailyMission(userId, missionId) {
  const mission = DAILY_MISSIONS.find((m) => m.id === missionId);
  if (!mission) {
    const err = new Error('Geçersiz günlük görev');
    err.status = 404;
    throw err;
  }
  const dayKey = getDayKey(new Date());

  return withTransaction(async (tx) => {
    const { rows } = await tx.query(
      `SELECT games_played, best_score, obstacles_passed, claimed_keys
       FROM user_daily_progress
       WHERE user_id = $1 AND day_key = $2
       FOR UPDATE`,
      [userId, dayKey]
    );
    if (!rows.length) {
      const err = new Error('Görev henüz tamamlanmadı');
      err.status = 400;
      throw err;
    }
    const cur = rows[0];
    const claimed = Array.isArray(cur.claimed_keys) ? cur.claimed_keys : JSON.parse(cur.claimed_keys || '[]');
    if (claimed.includes(missionId)) {
      const err = new Error('Bu görev ödülü zaten alındı');
      err.status = 409;
      throw err;
    }
    const value = Number(cur[mission.type] || 0);
    if (value < mission.target) {
      const err = new Error('Görev hedefi henüz tamamlanmadı');
      err.status = 400;
      throw err;
    }

    claimed.push(missionId);
    await tx.query(
      `UPDATE user_daily_progress SET claimed_keys = $1::jsonb WHERE user_id = $2 AND day_key = $3`,
      [JSON.stringify(claimed), userId, dayKey]
    );
    await tx.query(
      `INSERT INTO coin_ledger (user_id, amount, reason, ref_id)
       VALUES ($1, $2, 'daily_mission', $3)
       ON CONFLICT (user_id, reason, ref_id) DO NOTHING`,
      [userId, mission.coins, `${dayKey}:${missionId}`]
    );
    const { rows: uRows } = await tx.query(
      `UPDATE users SET coins = coins + $1 WHERE id = $2 RETURNING coins`,
      [mission.coins, userId]
    );

    return { missionId, coinsEarned: mission.coins, newCoins: Number(uRows[0].coins), claimed };
  });
}
