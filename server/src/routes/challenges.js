import express from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { requireAuth, loadUserFullProfile } from '../middleware/auth.js';
import { actionLimiter } from '../middleware/rateLimit.js';
import { REWARD_BOX_DROP_RATES } from '../data/catalog.js';
import {
  ensureCurrentWeeklyChallenge,
  getDayKey,
  DAILY_MISSIONS,
  claimWeeklyRewardBox,
  claimDailyMission,
} from '../services/challenge.js';

const router = express.Router();

router.get('/current', requireAuth, async (req, res, next) => {
  try {
    const userId = Number(req.user.id);
    const weekKey = await ensureCurrentWeeklyChallenge();
    const dayKey = getDayKey(new Date());

    const { rows: chRows } = await query(
      `SELECT week_key, template_id, title_tr, title_en, description_tr, description_en,
              tasks_json, starts_at, ends_at
       FROM weekly_challenges WHERE week_key = $1`,
      [weekKey]
    );
    const ch = chRows[0];
    const tasks = Array.isArray(ch.tasks_json) ? ch.tasks_json : JSON.parse(ch.tasks_json);

    const { rows: progRows } = await query(
      `SELECT progress_json, completed, completed_at, reward_claimed, reward_claimed_at,
              reward_item_id, reward_rarity, reward_duplicate_coins
       FROM user_challenge_progress
       WHERE user_id = $1 AND week_key = $2`,
      [userId, weekKey]
    );
    const prog = progRows[0];
    const progressObj = prog
      ? (typeof prog.progress_json === 'string' ? JSON.parse(prog.progress_json) : prog.progress_json)
      : {};

    const { rows: dailyRows } = await query(
      `SELECT games_played, best_score, obstacles_passed, claimed_keys
       FROM user_daily_progress
       WHERE user_id = $1 AND day_key = $2`,
      [userId, dayKey]
    );
    const dailyData = dailyRows[0] || {
      games_played: 0,
      best_score: 0,
      obstacles_passed: 0,
      claimed_keys: [],
    };
    const claimedDaily = Array.isArray(dailyData.claimed_keys)
      ? dailyData.claimed_keys
      : JSON.parse(dailyData.claimed_keys || '[]');

    res.json({
      weekly: {
        weekKey: ch.week_key,
        templateId: ch.template_id,
        title_tr: ch.title_tr,
        title_en: ch.title_en,
        description_tr: ch.description_tr,
        description_en: ch.description_en,
        startsAt: ch.starts_at,
        endsAt: ch.ends_at,
        tasks: tasks.map((t) => ({
          ...t,
          progress: Math.min(Number(t.target), Number(progressObj[t.id] || 0)),
          rawProgress: Number(progressObj[t.id] || 0),
          done: Number(progressObj[t.id] || 0) >= Number(t.target),
        })),
        completed: Boolean(prog?.completed),
        rewardClaimed: Boolean(prog?.reward_claimed),
        rewardItemId: prog?.reward_item_id || null,
        rewardRarity: prog?.reward_rarity || null,
        rewardDuplicateCoins: Number(prog?.reward_duplicate_coins || 0),
        dropRates: REWARD_BOX_DROP_RATES,
      },
      daily: {
        dayKey,
        missions: DAILY_MISSIONS.map((m) => {
          const val = Number(dailyData[m.type] || 0);
          return {
            ...m,
            progress: Math.min(m.target, val),
            done: val >= m.target,
            claimed: claimedDaily.includes(m.id),
          };
        }),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/weekly/claim', requireAuth, actionLimiter, async (req, res, next) => {
  try {
    const userId = Number(req.user.id);
    const result = await claimWeeklyRewardBox(userId);
    const user = await loadUserFullProfile(userId);
    res.json({ success: true, ...result, user });
  } catch (err) {
    next(err);
  }
});

router.post('/daily/claim', requireAuth, actionLimiter, async (req, res, next) => {
  try {
    const schema = z.object({ missionId: z.string().min(1).max(64) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Geçersiz görev ID' });
    }
    const userId = Number(req.user.id);
    const result = await claimDailyMission(userId, parsed.data.missionId);
    const user = await loadUserFullProfile(userId);
    res.json({ success: true, ...result, user });
  } catch (err) {
    next(err);
  }
});

export default router;
