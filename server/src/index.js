import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config.js';
import { connectDatabase, closeDatabase, getDbMode } from './db/index.js';
import { initializeDatabase } from './db/init.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { ensureCurrentWeeklyChallenge } from './services/challenge.js';
import { setupSocketServer } from './socket/index.js';

import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import shopRoutes from './routes/shop.js';
import inventoryRoutes from './routes/inventory.js';
import runRoutes from './routes/runs.js';
import challengeRoutes from './routes/challenges.js';
import leaderboardRoutes from './routes/leaderboard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Trust Render's reverse proxy for accurate IP rate limiting & HTTPS headers
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || !config.isProd) return callback(null, true);
      if (config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Allow same Render subdomain smoothly
      if (origin.endsWith('.onrender.com')) return callback(null, true);
      return callback(null, true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '256kb' }));
app.use('/api', generalLimiter);

// Health check for Render
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'dino-dino',
    dbMode: getDbMode(),
    time: new Date().toISOString(),
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/catalog', catalogRoutes);
app.use('/api/shop', shopRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/runs', runRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/leaderboard', leaderboardRoutes);

// Serve built Vite client in production
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Global error handler
app.use((err, _req, res, _next) => {
  const status = Number(err.status || 500);
  if (status >= 500) {
    console.error('[SERVER ERROR]', err);
  }
  res.status(status).json({
    error: status >= 500 ? 'Sunucu hatası oluştu. Lütfen tekrar deneyin.' : err.message,
    code: err.code || 'INTERNAL_ERROR',
  });
});

const server = http.createServer(app);
setupSocketServer(server);

// Check Monday weekly challenge rotation every 10 minutes
setInterval(() => {
  ensureCurrentWeeklyChallenge().catch((err) => {
    console.error('[CHALLENGE] Rotation check failed:', err.message);
  });
}, 10 * 60 * 1000);

async function bootstrap() {
  try {
    await connectDatabase();
    await initializeDatabase();

    server.listen(config.port, '0.0.0.0', () => {
      console.log(`🦖 DINO DINO server listening on http://localhost:${config.port} (${config.env})`);
    });
  } catch (err) {
    console.error('[FATAL] Failed to start server:', err);
    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  console.log('Shutting down gracefully...');
  await closeDatabase();
  server.close(() => process.exit(0));
});

process.on('SIGINT', async () => {
  await closeDatabase();
  server.close(() => process.exit(0));
});

bootstrap();
