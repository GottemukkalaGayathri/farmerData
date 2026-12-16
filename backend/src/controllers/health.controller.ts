import type { Request, Response } from 'express';
import mongoose from 'mongoose';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/** Returns service and database connectivity status. */
export function getHealth(_req: Request, res: Response): void {
  const readyState = mongoose.connection.readyState;
  res.json({
    status: 'ok',
    database: READY_STATE_LABELS[readyState] ?? 'unknown',
    timestamp: new Date().toISOString(),
  });
}
