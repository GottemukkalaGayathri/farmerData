import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env';

/** Custom application error carrying an HTTP status code. */
export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}

/** Handles unmatched routes with a 404 JSON error. */
export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

/** Centralized Express error-handling middleware. */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({ error: `Invalid identifier for field "${err.path}"` });
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err && err.code === 11000) {
    const keyPattern = 'keyPattern' in err ? err.keyPattern as Record<string, unknown> : {};
    const field = keyPattern.phoneNumber ? 'phone number' : keyPattern.whatsappNumber ? 'WhatsApp number' : keyPattern.email ? 'email address' : 'registration details';
    res.status(409).json({ error: `This ${field} is already registered.` });
    return;
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  if (env.NODE_ENV !== 'production') {
    console.error(err);
  }

  res.status(500).json({
    error: env.NODE_ENV === 'production' ? 'Internal server error' : message,
  });
}
