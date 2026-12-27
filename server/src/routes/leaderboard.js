import express from 'express';
import { query } from '../db/index.js';
import { getWeekKey } from '../services/challenge.js';

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const type = String(req.query.type || 'high_score');
    const weekKey = getWeekKey(new Date());

    let rows = [];
    if (type === 'weekly') {
      const resDb = await query(
        `SELECT u.id, u.username, u.level, u.mp_wins,
                MAX(gr.score) AS value,
                ul.species_id, ul.hat_id, ul.glasses_id, ul.custom_primary
         FROM game_runs gr
         JOIN users u ON u.id = gr.user_id
         LEFT JOIN user_loadout ul ON ul.user_id = u.id
         WHERE gr.week_key = $1 AND gr.status = 'finished' AND gr.score > 0
         GROUP BY u.id, u.username, u.level, u.mp_wins, ul.species_id, ul.hat_id, ul.glasses_id, ul.custom_primary
         ORDER BY value DESC
         LIMIT 50`,
        [weekKey]
      );
      rows = resDb.rows;
    } else if (type === 'most_played') {
      const resDb = await query(
        `SELECT u.id, u.username, u.level, u.mp_wins,
                u.total_games AS value,
                ul.species_id, ul.hat_id, ul.glasses_id, ul.custom_primary
         FROM users u
         LEFT JOIN user_loadout ul ON ul.user_id = u.id
         WHERE u.total_games > 0
         ORDER BY u.total_games DESC, u.high_score DESC
         LIMIT 50`
      );
      rows = resDb.rows;
    } else if (type === 'total_distance') {
      const resDb = await query(
        `SELECT u.id, u.username, u.level, u.mp_wins,
                u.total_distance AS value,
                ul.species_id, ul.hat_id, ul.glasses_id, ul.custom_primary
         FROM users u
         LEFT JOIN user_loadout ul ON ul.user_id = u.id
         WHERE u.total_distance > 0
         ORDER BY u.total_distance DESC
         LIMIT 50`
      );
      rows = resDb.rows;
    } else {
      const resDb = await query(
        `SELECT u.id, u.username, u.level, u.mp_wins,
                u.high_score AS value,
                ul.species_id, ul.hat_id, ul.glasses_id, ul.custom_primary
         FROM users u
         LEFT JOIN user_loadout ul ON ul.user_id = u.id
         ORDER BY u.high_score DESC, u.total_score DESC
         LIMIT 50`
      );
      rows = resDb.rows;
    }

    res.json({
      type,
      weekKey,
      entries: rows.map((r, i) => ({
        rank: i + 1,
        userId: Number(r.id),
        username: r.username,
        level: Number(r.level),
        mpWins: Number(r.mp_wins || 0),
        value: Number(r.value || 0),
        speciesId: r.species_id || 'species_classic_green',
        hatId: r.hat_id || null,
        customPrimary: r.custom_primary || null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/player/:userId', async (req, res, next) => {
  try {
    const userId = Number(req.params.userId);
    if (!Number.isFinite(userId)) {
      return res.status(400).json({ error: 'Geçersiz oyuncu ID' });
    }
    const { rows } = await query(
      `SELECT u.id, u.username, u.level, u.high_score, u.total_score, u.total_distance,
              u.total_games, u.total_obstacles, u.best_streak, u.mp_wins, u.created_at,
              (SELECT COUNT(*) FROM user_inventory ui WHERE ui.user_id = u.id) AS item_count,
              ul.species_id, ul.hair_id, ul.hat_id, ul.mask_id, ul.glasses_id,
              ul.neck_id, ul.back_id, ul.costume_id, ul.legendary_id, ul.color_preset_id,
              ul.custom_primary, ul.custom_belly, ul.custom_accent
       FROM users u
       LEFT JOIN user_loadout ul ON ul.user_id = u.id
       WHERE u.id = $1`,
      [userId]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Oyuncu bulunamadı' });
    }
    const r = rows[0];
    res.json({
      profile: {
        id: Number(r.id),
        username: r.username,
        level: Number(r.level),
        highScore: Number(r.high_score),
        totalScore: Number(r.total_score),
        totalDistance: Number(r.total_distance),
        totalGames: Number(r.total_games),
        totalObstacles: Number(r.total_obstacles),
        bestStreak: Number(r.best_streak),
        mpWins: Number(r.mp_wins),
        itemCount: Number(r.item_count),
        createdAt: r.created_at,
        loadout: {
          species_id: r.species_id || 'species_classic_green',
          hair_id: r.hair_id,
          hat_id: r.hat_id,
          mask_id: r.mask_id,
          glasses_id: r.glasses_id,
          neck_id: r.neck_id,
          back_id: r.back_id,
          costume_id: r.costume_id,
          legendary_id: r.legendary_id,
          color_preset_id: r.color_preset_id,
          custom_primary: r.custom_primary,
          custom_belly: r.custom_belly,
          custom_accent: r.custom_accent,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
