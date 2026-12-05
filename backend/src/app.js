import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { checkDatabase } from './services/family.service.js';
import { asyncHandler, AppError, errorHandler } from './middleware/errorHandler.js';
import { listForCaste } from './controllers/gotras.controller.js';
import authRoutes from './routes/auth.routes.js';
import auditRoutes from './routes/audit.routes.js';
import castesRoutes from './routes/castes.routes.js';
import gotrasRoutes from './routes/gotras.routes.js';
import peopleRoutes from './routes/people.routes.js';
import statsRoutes from './routes/stats.routes.js';

function allowedOrigins() {
  return String(process.env.FRONTEND_ORIGIN || '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);
}

function createApp() {
  const app = express();
  const origins = allowedOrigins();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      const error = new Error('Origin is not in FRONTEND_ORIGIN');
      error.code = 'CORS_ORIGIN_DENIED';
      return callback(error);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 600,
  }));
  app.use(express.json({ limit: '64kb', strict: true }));

  app.get('/api/health', asyncHandler(async (req, res) => {
    try {
      await checkDatabase();
    } catch (error) {
      console.error('Health check could not reach PostgreSQL:', error.message);
      throw new AppError(503, 'DATABASE_UNAVAILABLE', 'The database is currently unavailable.');
    }
    res.json({ data: { status: 'ok' } });
  }));
  app.use('/api/auth', authRoutes);
  app.get('/api/castes/:casteId/gotras', asyncHandler(listForCaste));
  app.use('/api/castes', castesRoutes);
  app.use('/api/gotras', gotrasRoutes);
  app.use('/api/people', peopleRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/audit', auditRoutes);

  app.use((req, res, next) => next(new AppError(404, 'NOT_FOUND', 'API route not found.')));
  app.use(errorHandler);
  return app;
}

export { createApp };
