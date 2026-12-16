import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from './errorHandler';
import { timingSafeEqual } from 'node:crypto';

export function requireFarmerDataAccess(_req: Request, _res: Response, next: NextFunction): void {
  if (!env.FARMER_DATA_ACCESS_TOKEN) {
    next(new AppError('Farmer data access is not configured.', 503));
    return;
  }
  const authorization = _req.header('authorization') ?? '';
  const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  const expected = Buffer.from(env.FARMER_DATA_ACCESS_TOKEN);
  const received = Buffer.from(supplied);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    next(new AppError('Authentication required.', 401));
    return;
  }
  next();
}
