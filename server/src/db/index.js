import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { config } from '../config.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let dbMode = 'postgres';
let pool = null;
let pglite = null;

function shouldUseSsl(url) {
  if (config.pgSsl === 'false') return false;
  if (config.pgSsl === 'true') return { rejectUnauthorized: false };
  // auto: enable SSL for remote hosts (e.g. Render Postgres)
  if (!url) return false;
  if (url.includes('localhost') || url.includes('127.0.0.1')) return false;
  return { rejectUnauthorized: false };
}

export async function connectDatabase() {
  if (config.databaseUrl) {
    dbMode = 'postgres';
    pool = new Pool({
      connectionString: config.databaseUrl,
      ssl: shouldUseSsl(config.databaseUrl),
      max: 15,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    pool.on('error', (err) => {
      console.error('[DB] Unexpected PostgreSQL pool error:', err.message);
    });
    await pool.query('SELECT 1');
    console.log('[DB] Connected to PostgreSQL via DATABASE_URL');
    return;
  }

  // Fallback for zero-config local development/testing: REAL PostgreSQL via PGlite persisted on disk
  dbMode = 'pglite';
  const dataDir = path.resolve(__dirname, '../../data/pgdata');
  fs.mkdirSync(dataDir, { recursive: true });
  pglite = new PGlite(dataDir);
  await pglite.waitReady;
  console.log(`[DB] DATABASE_URL not set — running persistent embedded PostgreSQL (PGlite) at ${dataDir}`);
  if (config.isProd) {
    console.warn('[DB WARNING] Production should use Render PostgreSQL via DATABASE_URL! Local PGlite is ephemeral on Render free tier.');
  }
}

export function getDbMode() {
  return dbMode;
}

export async function query(text, params = []) {
  if (dbMode === 'postgres') {
    return pool.query(text, params);
  }
  const result = await pglite.query(text, params);
  return {
    rows: result.rows || [],
    rowCount: result.affectedRows ?? (result.rows ? result.rows.length : 0),
  };
}

export async function execSql(sql) {
  if (dbMode === 'postgres') {
    return pool.query(sql);
  }
  return pglite.exec(sql);
}

export async function withTransaction(fn) {
  if (dbMode === 'postgres') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const res = await fn({
        query: (text, params = []) => client.query(text, params),
      });
      await client.query('COMMIT');
      return res;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // PGlite transaction
  return pglite.transaction(async (tx) => {
    return fn({
      query: async (text, params = []) => {
        const result = await tx.query(text, params);
        return {
          rows: result.rows || [],
          rowCount: result.affectedRows ?? (result.rows ? result.rows.length : 0),
        };
      },
    });
  });
}

export async function closeDatabase() {
  if (pool) await pool.end();
  if (pglite) await pglite.close();
}
