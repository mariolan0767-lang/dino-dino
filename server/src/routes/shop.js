import express from 'express';
import { z } from 'zod';
import { withTransaction } from '../db/index.js';
import { requireAuth, loadUserFullProfile } from '../middleware/auth.js';
import { actionLimiter } from '../middleware/rateLimit.js';

const router = express.Router();

const buySchema = z.object({
  itemId: z.string().min(1).max(64),
});

router.post('/buy', requireAuth, actionLimiter, async (req, res, next) => {
  try {
    const parsed = buySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Geçersiz ürün ID', code: 'VALIDATION_ERROR' });
    }
    const { itemId } = parsed.data;
    const userId = Number(req.user.id);

    const result = await withTransaction(async (tx) => {
      const { rows: itemRows } = await tx.query(
        `SELECT id, category, rarity, name_tr, name_en, price, unlock_source, is_active
         FROM items WHERE id = $1`,
        [itemId]
      );
      if (!itemRows.length || !itemRows[0].is_active) {
        const err = new Error('Ürün mağazada bulunamadı.');
        err.status = 404;
        throw err;
      }

      const item = itemRows[0];
      if (item.price === null || item.unlock_source === 'box' || item.unlock_source === 'starter') {
        const err = new Error('Bu aksesuar coin ile satılmıyor. Ödül kutusundan veya görevlerden kazanabilirsiniz!');
        err.status = 400;
        throw err;
      }

      const { rows: ownedRows } = await tx.query(
        `SELECT id FROM user_inventory WHERE user_id = $1 AND item_id = $2`,
        [userId, itemId]
      );
      if (ownedRows.length) {
        const err = new Error('Bu aksesuara zaten sahipsiniz!');
        err.status = 409;
        throw err;
      }

      const { rows: userRows } = await tx.query(
        `SELECT coins FROM users WHERE id = $1 FOR UPDATE`,
        [userId]
      );
      const currentCoins = Number(userRows[0].coins);
      const price = Number(item.price);
      if (currentCoins < price) {
        const err = new Error('Yetersiz COIN! Daha fazla oynayarak coin kazanabilirsin.');
        err.status = 400;
        err.code = 'INSUFFICIENT_COINS';
        throw err;
      }

      await tx.query(`UPDATE users SET coins = coins - $1 WHERE id = $2`, [price, userId]);
      await tx.query(
        `INSERT INTO user_inventory (user_id, item_id, source)
         VALUES ($1, $2, 'shop')`,
        [userId, itemId]
      );
      await tx.query(
        `INSERT INTO coin_ledger (user_id, amount, reason, ref_id)
         VALUES ($1, $2, 'shop_purchase', $3)
         ON CONFLICT (user_id, reason, ref_id) DO NOTHING`,
        [userId, -price, itemId]
      );

      return { itemId, price, remainingCoins: currentCoins - price };
    });

    const user = await loadUserFullProfile(userId);
    res.json({ success: true, ...result, user });
  } catch (err) {
    next(err);
  }
});

export default router;
