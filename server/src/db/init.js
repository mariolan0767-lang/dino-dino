import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSql, query } from './index.js';
import { CATALOG_ITEMS } from '../data/catalog.js';
import { ensureCurrentWeeklyChallenge } from '../services/challenge.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function initializeDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  await execSql(schemaSql);
  console.log('[DB] Schema verified');

  // Seed / sync catalog items idempotently
  let idx = 0;
  for (const item of CATALOG_ITEMS) {
    idx += 1;
    await query(
      `INSERT INTO items (
        id, category, rarity, name_tr, name_en, description_tr, description_en,
        price, unlock_source, visual_key, primary_color, secondary_color, accent_color,
        is_active, sort_order
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE,$14
      )
      ON CONFLICT (id) DO UPDATE SET
        category = EXCLUDED.category,
        rarity = EXCLUDED.rarity,
        name_tr = EXCLUDED.name_tr,
        name_en = EXCLUDED.name_en,
        description_tr = EXCLUDED.description_tr,
        description_en = EXCLUDED.description_en,
        price = EXCLUDED.price,
        unlock_source = EXCLUDED.unlock_source,
        visual_key = EXCLUDED.visual_key,
        primary_color = EXCLUDED.primary_color,
        secondary_color = EXCLUDED.secondary_color,
        accent_color = EXCLUDED.accent_color,
        sort_order = EXCLUDED.sort_order`,
      [
        item.id,
        item.category,
        item.rarity,
        item.name_tr,
        item.name_en,
        item.description_tr,
        item.description_en,
        item.price,
        item.unlock_source,
        item.visual_key,
        item.primary_color,
        item.secondary_color,
        item.accent_color,
        idx,
      ]
    );
  }
  console.log(`[DB] Synced ${CATALOG_ITEMS.length} catalog items`);

  // Ensure this week's Monday challenge exists
  await ensureCurrentWeeklyChallenge();
}
