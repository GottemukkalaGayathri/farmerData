import type { NextFunction, Request, Response } from 'express';
import { UserModel } from '../models/user.model';
import { authenticate, changePassword, signAccessToken, toSafeUser } from '../services/auth.service';
import { AppError } from '../middleware/errorHandler';
import { env } from '../config/env';

const COOKIE_NAME = 'farmersdata_auth';
const isProduction = env.NODE_ENV === 'production';
const COOKIE_BASE_OPTIONS = {
  httpOnly: true,
  secure: isProduction,
  sameSite: (isProduction ? 'none' : 'lax') as 'none' | 'lax',
  path: '/api',
};
const COOKIE_OPTIONS = {
  ...COOKIE_BASE_OPTIONS,
  maxAge: Number(env.JWT_EXPIRES_IN.slice(0, -1)) * 60 * 60 * 1000,
};

export async function loginHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { user, token } = await authenticate(req.body.email, req.body.password);
    res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, user: toSafeUser(user) });
  } catch (error) { next(error); }
}

export async function logoutHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authUser;
    if (user) await UserModel.updateOne({ _id: user._id, tokenVersion: user.tokenVersion }, { $inc: { tokenVersion: 1 } }).exec();
    res.clearCookie(COOKIE_NAME, COOKIE_BASE_OPTIONS);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, message: 'You have been logged out.' });
  } catch (error) { next(error); }
}

export function meHandler(_req: Request, res: Response): void {
  const user = res.locals.authUser;
  if (!user) throw new AppError('Authentication required.', 401);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ user: toSafeUser(user) });
}

export async function changePasswordHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = res.locals.authUser;
    if (!user) throw new AppError('Authentication required.', 401);
    const updatedUser = await changePassword(user, req.body.currentPassword, req.body.newPassword);
    res.cookie(COOKIE_NAME, signAccessToken(updatedUser), COOKIE_OPTIONS);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, user: toSafeUser(updatedUser), message: 'Password changed successfully.' });
  } catch (error) { next(error); }
}
