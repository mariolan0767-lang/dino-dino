import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

function getSecret(envName, fallbackLabel) {
  const val = process.env[envName];
  if (val && val.trim().length >= 16) return val.trim();
  if (isProd) {
    console.warn(`[SECURITY WARNING] ${envName} is missing or too short in production. Generating ephemeral secret (sessions will reset on restart). Please set ${envName} in Render Environment Variables!`);
  }
  return crypto.createHash('sha256').update(`dino-dino-${fallbackLabel}-dev-secret`).digest('hex');
}

export const config = {
  env: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 3001),
  databaseUrl: process.env.DATABASE_URL || '',
  pgSsl: process.env.PGSSL || 'auto',
  jwtSecret: getSecret('JWT_SECRET', 'jwt'),
  runSigningSecret: getSecret('RUN_SIGNING_SECRET', 'run-signing'),
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3001')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtExpiresIn: '14d',
};
