import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRouter } from './routes';

/** Creates and configures the Express application instance. */
export function createApp() {
  const app = express();
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean);

app.use(cors({
  origin: [
    "https://farmerdatafrontend.onrender.com"
  ],
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Farmers Data Backend is running successfully",
    status: "OK"
  });
});

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: allowedOrigins.length <= 1 ? allowedOrigins[0] : allowedOrigins, credentials: true }));
  app.use(express.json());

  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
