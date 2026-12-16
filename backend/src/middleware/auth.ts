import type { NextFunction, Request, Response } from 'express';
import { findTokenUser, verifyAccessToken } from '../services/auth.service';
import { AppError } from './errorHandler';

function readCookie(req: Request, cookieName: string): string | undefined {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return undefined;
  for (const item of cookieHeader.split(';')) {
    const [name, ...parts] = item.trim().split('=');
    if (name === cookieName) return decodeURIComponent(parts.join('='));
  }
  return undefined;
}

export function readAccessToken(req: Request): string | undefined {
  const authorization = req.header('authorization');
  if (authorization?.startsWith('Bearer ')) return authorization.slice(7);
  return readCookie(req, 'farmersdata_auth');
}

export async function optionalAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = readAccessToken(req);
  if (!token) { next(); return; }
  try {
    const claims = verifyAccessToken(token);
    res.locals.authUser = await findTokenUser(claims.userId, claims.tokenVersion) ?? undefined;
  } catch {
    res.locals.authUser = undefined;
  }
  next();
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = readAccessToken(req);
  if (!token) { next(new AppError('Authentication required.', 401)); return; }
  try {
    const claims = verifyAccessToken(token);
    const user = await findTokenUser(claims.userId, claims.tokenVersion);
    if (!user) { next(new AppError('Your session has expired. Please sign in again.', 401)); return; }
    res.locals.authUser = user;
    next();
  } catch (error) { next(error); }
}

export function requireRole(...roles: Array<'admin' | 'user'>) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.authUser;
    if (!user) { next(new AppError('Authentication required.', 401)); return; }
    if (!roles.includes(user.role)) { next(new AppError('You do not have permission to access this resource.', 403)); return; }
    next();
  };
}

export function requirePasswordChanged(_req: Request, res: Response, next: NextFunction): void {
  if (res.locals.authUser?.mustChangePassword) {
    next(new AppError('Change your initial password before continuing.', 403));
    return;
  }
  next();
}

