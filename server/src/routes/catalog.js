import express from 'express';
import { query } from '../db/index.js';
import { CATEGORIES, RARITIES, REWARD_BOX_DROP_RATES } from '../data/catalog.js';

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, category, rarity, name_tr, name_en, description_tr, description_en,
              price, unlock_source, visual_key, primary_color, secondary_color, accent_color, sort_order
       FROM items
       WHERE is_active = TRUE
       ORDER BY sort_order ASC`
    );
    res.json({
      categories: CATEGORIES,
      rarities: RARITIES,
      dropRates: REWARD_BOX_DROP_RATES,
      items: rows,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
