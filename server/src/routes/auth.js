import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { STARTER_ITEM_IDS } from '../data/catalog.js';
import { requireAuth, signAuthToken, loadUserFullProfile } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';

const router = express.Router();

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Kullanıcı adı en az 3 karakter olmalı')
    .max(20, 'Kullanıcı adı en fazla 20 karakter olabilir')
    .regex(/^[a-zA-Z0-9_çğıöşüÇĞİÖŞÜ-]+$/, 'Kullanıcı adı yalnızca harf, rakam, _ ve - içerebilir'),
  email: z.string().trim().email('Geçerli bir e-posta girin').optional().or(z.literal('')),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalı').max(72),
  language: z.enum(['tr', 'en']).optional(),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Kullanıcı adı veya e-posta gerekli'),
  password: z.string().min(1, 'Şifre gerekli'),
});

const profileUpdateSchema = z.object({
  language: z.enum(['tr', 'en']).optional(),
  username: z
    .string()
    .trim()
    .min(3)
    .max(20)
    .regex(/^[a-zA-Z0-9_çğıöşüÇĞİÖŞÜ-]+$/)
    .optional(),
});

router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message, code: 'VALIDATION_ERROR' });
    }
    const { username, password, language } = parsed.data;
    const email = parsed.data.email ? parsed.data.email.toLowerCase() : null;
    const usernameLower = username.toLowerCase();

    const passwordHash = await bcrypt.hash(password, 11);

    const newUserId = await withTransaction(async (tx) => {
      const { rows: dupRows } = await tx.query(
        `SELECT id FROM users WHERE username_lower = $1 OR ($2::text IS NOT NULL AND email = $2)`,
        [usernameLower, email]
      );
      if (dupRows.length) {
        const err = new Error('Bu kullanıcı adı veya e-posta zaten kullanılıyor.');
        err.status = 409;
        err.code = 'USER_EXISTS';
        throw err;
      }

      const { rows } = await tx.query(
        `INSERT INTO users (username, username_lower, email, password_hash, language, coins)
         VALUES ($1, $2, $3, $4, $5, 150)
         RETURNING id`,
        [username, usernameLower, email, passwordHash, language || 'tr']
      );
      const userId = Number(rows[0].id);

      // Grant starter items
      for (const itemId of STARTER_ITEM_IDS) {
        await tx.query(
          `INSERT INTO user_inventory (user_id, item_id, source)
           VALUES ($1, $2, 'starter')
           ON CONFLICT (user_id, item_id) DO NOTHING`,
          [userId, itemId]
        );
      }

      await tx.query(
        `INSERT INTO user_loadout (user_id, species_id)
         VALUES ($1, 'species_classic_green')
         ON CONFLICT (user_id) DO NOTHING`,
        [userId]
      );

      await tx.query(
        `INSERT INTO coin_ledger (user_id, amount, reason, ref_id)
         VALUES ($1, 150, 'welcome_bonus', 'initial')
         ON CONFLICT (user_id, reason, ref_id) DO NOTHING`,
        [userId]
      );

      return userId;
    });

    const profile = await loadUserFullProfile(newUserId);
    const token = signAuthToken(profile);
    res.status(201).json({ token, user: profile });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0].message, code: 'VALIDATION_ERROR' });
    }
    const identifier = parsed.data.username.toLowerCase();
    const { rows } = await query(
      `SELECT id, username, password_hash FROM users WHERE username_lower = $1 OR email = $1`,
      [identifier]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.', code: 'INVALID_CREDENTIALS' });
    }

    const ok = await bcrypt.compare(parsed.data.password, rows[0].password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.', code: 'INVALID_CREDENTIALS' });
    }

    await query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [rows[0].id]);
    const profile = await loadUserFullProfile(Number(rows[0].id));
    const token = signAuthToken(profile);
    res.json({ token, user: profile });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const profile = await loadUserFullProfile(Number(req.user.id));
    res.json({ user: profile });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Geçersiz profil bilgisi', code: 'VALIDATION_ERROR' });
    }
    const { language, username } = parsed.data;
    if (language) {
      await query(`UPDATE users SET language = $1 WHERE id = $2`, [language, req.user.id]);
    }
    if (username && username.toLowerCase() !== req.user.username.toLowerCase()) {
      const { rows } = await query(
        `SELECT id FROM users WHERE username_lower = $1 AND id <> $2`,
        [username.toLowerCase(), req.user.id]
      );
      if (rows.length) {
        return res.status(409).json({ error: 'Bu kullanıcı adı zaten alınmış.', code: 'USERNAME_TAKEN' });
      }
      await query(`UPDATE users SET username = $1, username_lower = $2 WHERE id = $3`, [
        username,
        username.toLowerCase(),
        req.user.id,
      ]);
    }
    const profile = await loadUserFullProfile(Number(req.user.id));
    res.json({ user: profile });
  } catch (err) {
    next(err);
  }
});

export default router;
