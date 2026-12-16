
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRouter } from './routes';

/** Creates and configures the Express application instance. */
export function createApp() {
  const app = express();

  const allowedOrigins = env.CORS_ORIGIN
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.set('trust proxy', 1);

  app.use(helmet());

  // CORS configuration
  app.use(cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header (health checks, etc.)
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));

  app.use(express.json());

  // Backend health check
  app.get('/', (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Farmers Data Backend is running successfully',
      status: 'OK'
    });
  });

  // API routes
  app.use('/api', apiRouter);

  // Error handlers (keep these last)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
