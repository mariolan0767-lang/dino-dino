import express from 'express';
import { z } from 'zod';
import { requireAuth, loadUserFullProfile } from '../middleware/auth.js';
import { actionLimiter } from '../middleware/rateLimit.js';
import { startServerRun, finishServerRun } from '../services/economy.js';

const router = express.Router();

const startSchema = z.object({
  mode: z.enum(['solo', 'multiplayer']).optional().default('solo'),
  roomCode: z.string().max(16).nullable().optional(),
  seed: z.number().int().optional(),
});

const finishSchema = z.object({
  runToken: z.string().min(10).max(512),
  score: z.number().min(0).max(1000000),
  distance: z.number().min(0).max(50000000),
  obstaclesPassed: z.number().min(0).max(100000),
  maxStreak: z.number().min(0).max(100000),
  jumpCount: z.number().min(0).max(100000).optional(),
  placement: z.number().int().min(1).max(20).nullable().optional(),
});

router.post('/start', requireAuth, actionLimiter, async (req, res, next) => {
  try {
    const parsed = startSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: 'Geçersiz oyun başlatma isteği' });
    }
    const result = await startServerRun({
      userId: Number(req.user.id),
      mode: parsed.data.mode,
      roomCode: parsed.data.roomCode || null,
      fixedSeed: parsed.data.mode === 'multiplayer' && parsed.data.seed ? parsed.data.seed : null,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/finish', requireAuth, actionLimiter, async (req, res, next) => {
  try {
    const parsed = finishSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Geçersiz oyun sonucu verisi' });
    }
    const result = await finishServerRun({
      userId: Number(req.user.id),
      runToken: parsed.data.runToken,
      clientScore: parsed.data.score,
      clientDistance: parsed.data.distance,
      obstaclesPassed: parsed.data.obstaclesPassed,
      maxStreak: parsed.data.maxStreak,
      jumpCount: parsed.data.jumpCount || 0,
      placement: parsed.data.placement ?? null,
    });
    const user = await loadUserFullProfile(Number(req.user.id));
    res.json({ ...result, user });
  } catch (err) {
    next(err);
  }
});

export default router;
