import express from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { requireAuth, loadUserFullProfile } from '../middleware/auth.js';
import { actionLimiter } from '../middleware/rateLimit.js';

const router = express.Router();

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable()
  .optional();

const loadoutSchema = z.object({
  species_id: z.string().min(1).max(64).optional(),
  hair_id: z.string().max(64).nullable().optional(),
  hat_id: z.string().max(64).nullable().optional(),
  mask_id: z.string().max(64).nullable().optional(),
  glasses_id: z.string().max(64).nullable().optional(),
  neck_id: z.string().max(64).nullable().optional(),
  back_id: z.string().max(64).nullable().optional(),
  costume_id: z.string().max(64).nullable().optional(),
  legendary_id: z.string().max(64).nullable().optional(),
  color_preset_id: z.string().max(64).nullable().optional(),
  custom_primary: hexColor,
  custom_belly: hexColor,
  custom_accent: hexColor,
});

const SLOT_CATEGORY_MAP = {
  species_id: 'species',
  hair_id: 'hair',
  hat_id: 'hat',
  mask_id: 'mask',
  glasses_id: 'glasses',
  neck_id: 'neck',
  back_id: 'back',
  costume_id: 'costume',
  legendary_id: 'legendary',
  color_preset_id: 'color',
};

router.put('/loadout', requireAuth, actionLimiter, async (req, res, next) => {
  try {
    const parsed = loadoutSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Geçersiz kombinasyon verisi', code: 'VALIDATION_ERROR' });
    }
    const userId = Number(req.user.id);
    const data = parsed.data;

    // Fetch owned items & catalog categories to prevent equipping unowned items!
    const { rows: ownedRows } = await query(
      `SELECT ui.item_id, i.category
       FROM user_inventory ui
       JOIN items i ON i.id = ui.item_id
       WHERE ui.user_id = $1`,
      [userId]
    );
    const ownedMap = new Map(ownedRows.map((r) => [r.item_id, r.category]));

    const updates = {};
    for (const [slotKey, expectedCategory] of Object.entries(SLOT_CATEGORY_MAP)) {
      if (!(slotKey in data)) continue;
      const val = data[slotKey];
      if (val === null || val === '') {
        if (slotKey === 'species_id') continue; // Must always have a species
        updates[slotKey] = null;
        continue;
      }
      if (!ownedMap.has(val) || ownedMap.get(val) !== expectedCategory) {
        return res.status(403).json({
          error: 'Sahip olmadığınız veya kategoriyle eşleşmeyen bir aksesuar seçildi.',
          code: 'ITEM_NOT_OWNED',
        });
      }
      updates[slotKey] = val;
    }

    if ('custom_primary' in data) updates.custom_primary = data.custom_primary || null;
    if ('custom_belly' in data) updates.custom_belly = data.custom_belly || null;
    if ('custom_accent' in data) updates.custom_accent = data.custom_accent || null;

    // Fetch current loadout then merge
    const { rows: curRows } = await query(`SELECT * FROM user_loadout WHERE user_id = $1`, [userId]);
    const current = curRows[0] || {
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

    const next = { ...current, ...updates };
    await query(
      `INSERT INTO user_loadout (
        user_id, species_id, hair_id, hat_id, mask_id, glasses_id, neck_id,
        back_id, costume_id, legendary_id, color_preset_id,
        custom_primary, custom_belly, custom_accent, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        species_id = EXCLUDED.species_id,
        hair_id = EXCLUDED.hair_id,
        hat_id = EXCLUDED.hat_id,
        mask_id = EXCLUDED.mask_id,
        glasses_id = EXCLUDED.glasses_id,
        neck_id = EXCLUDED.neck_id,
        back_id = EXCLUDED.back_id,
        costume_id = EXCLUDED.costume_id,
        legendary_id = EXCLUDED.legendary_id,
        color_preset_id = EXCLUDED.color_preset_id,
        custom_primary = EXCLUDED.custom_primary,
        custom_belly = EXCLUDED.custom_belly,
        custom_accent = EXCLUDED.custom_accent,
        updated_at = NOW()`,
      [
        userId,
        next.species_id || 'species_classic_green',
        next.hair_id,
        next.hat_id,
        next.mask_id,
        next.glasses_id,
        next.neck_id,
        next.back_id,
        next.costume_id,
        next.legendary_id,
        next.color_preset_id,
        next.custom_primary,
        next.custom_belly,
        next.custom_accent,
      ]
    );

    const user = await loadUserFullProfile(userId);
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

export default router;
