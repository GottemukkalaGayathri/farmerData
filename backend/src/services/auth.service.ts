import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { UserModel, type UserDocument } from '../models/user.model';

const BCRYPT_ROUNDS = 12;
const JWT_ISSUER = 'farmersdata';
const JWT_AUDIENCE = 'farmersdata-admin';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserDocument['role'];
  mustChangePassword: boolean;
  isActive: boolean;
  isSuperAdmin: boolean;
}

export function toSafeUser(user: UserDocument): SafeUser {
  return { id: user.id, name: user.name, email: user.email, role: user.role, mustChangePassword: user.mustChangePassword, isActive: user.isActive, isSuperAdmin: user.isSuperAdmin };
}

export function signAccessToken(user: UserDocument): string {
  return jwt.sign({ ver: user.tokenVersion }, env.JWT_SECRET, {
    subject: user.id,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): { userId: string; tokenVersion: number } {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { issuer: JWT_ISSUER, audience: JWT_AUDIENCE });
    if (typeof payload === 'string' || typeof payload.sub !== 'string' || typeof payload.ver !== 'number') {
      throw new Error('Invalid access token payload');
    }
    return { userId: payload.sub, tokenVersion: payload.ver };
  } catch {
    throw new AppError('Authentication required.', 401);
  }
}

export async function authenticate(email: string, password: string): Promise<{ user: UserDocument; token: string }> {
  const user = await UserModel.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash').exec();
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError('Invalid email or password.', 401);
  }
  return { user, token: signAccessToken(user) };
}

export async function findTokenUser(userId: string, tokenVersion: number): Promise<UserDocument | null> {
  const user = await UserModel.findById(userId).exec();
  if (!user || !user.isActive || user.tokenVersion !== tokenVersion) return null;
  return user;
}

export async function changePassword(user: UserDocument, currentPassword: string, newPassword: string): Promise<UserDocument> {
  const fullUser = await UserModel.findById(user.id).select('+passwordHash').exec();
  if (!fullUser || !fullUser.isActive) throw new AppError('Account is unavailable.', 401);
  if (!(await bcrypt.compare(currentPassword, fullUser.passwordHash))) {
    throw new AppError('Current password is incorrect.', 400);
  }
  if (await bcrypt.compare(newPassword, fullUser.passwordHash)) {
    throw new AppError('Choose a new password you have not used before.', 400);
  }
  fullUser.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  fullUser.mustChangePassword = false;
  fullUser.tokenVersion += 1;
  await fullUser.save();
  return fullUser;
}

