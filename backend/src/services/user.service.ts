import bcrypt from 'bcryptjs';
import { AppError } from '../middleware/errorHandler';
import { UserModel, type UserDocument, type UserRole } from '../models/user.model';

const BCRYPT_ROUNDS = 12;

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: 'active' | 'inactive';
  isSuperAdmin: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserInput {
  name: string;
  email: string;
  role: UserRole;
}

function toManagedUser(user: UserDocument): ManagedUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.isActive ? 'active' : 'inactive',
    isSuperAdmin: user.isSuperAdmin,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listUsers(options: { page: number; limit: number; search: string }): Promise<{ users: ManagedUser[]; total: number; page: number; limit: number; totalPages: number }> {
  const search = options.search.trim();
  const filter = search ? {
    $or: [
      { name: new RegExp(escapeRegex(search), 'i') },
      { email: new RegExp(escapeRegex(search), 'i') },
    ],
  } : {};
  const [records, total] = await Promise.all([
    UserModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip((options.page - 1) * options.limit).limit(options.limit).exec(),
    UserModel.countDocuments(filter).exec(),
  ]);
  return { users: records.map(toManagedUser), total, page: options.page, limit: options.limit, totalPages: Math.ceil(total / options.limit) };
}

export async function getUser(id: string): Promise<ManagedUser> {
  const user = await UserModel.findById(id).exec();
  if (!user) throw new AppError('User not found.', 404);
  return toManagedUser(user);
}

async function assertUniqueEmail(email: string, excludeId?: string): Promise<void> {
  const existing = await UserModel.findOne({ email: email.trim().toLowerCase(), ...(excludeId ? { _id: { $ne: excludeId } } : {}) }).select('_id').exec();
  if (existing) throw new AppError('A user with this email address already exists.', 409);
}

export async function createUser(input: UserInput & { password: string }): Promise<ManagedUser> {
  const email = input.email.trim().toLowerCase();
  await assertUniqueEmail(email);
  try {
    const user = await UserModel.create({
      name: input.name.trim(),
      email,
      passwordHash: await bcrypt.hash(input.password, BCRYPT_ROUNDS),
      role: input.role,
      isActive: true,
      isSuperAdmin: false,
      mustChangePassword: true,
      tokenVersion: 0,
    });
    return toManagedUser(user);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      throw new AppError('A user with this email address already exists.', 409);
    }
    throw error;
  }
}

async function ensureSuperAdminRemainsActive(user: UserDocument): Promise<void> {
  if (!user.isSuperAdmin || !user.isActive) return;
  const activeSuperAdmins = await UserModel.countDocuments({ isSuperAdmin: true, role: 'admin', isActive: true }).exec();
  if (activeSuperAdmins <= 1) throw new AppError('The last active Super Admin cannot be deactivated or deleted.', 409);
}

export async function updateUser(id: string, input: UserInput & { isActive: boolean }): Promise<ManagedUser> {
  const user = await UserModel.findById(id).exec();
  if (!user) throw new AppError('User not found.', 404);
  const email = input.email.trim().toLowerCase();
  await assertUniqueEmail(email, id);
  if (user.isSuperAdmin && input.role !== 'admin') {
    throw new AppError('The Super Admin role cannot be changed.', 409);
  }
  if (user.isSuperAdmin && user.isActive && !input.isActive) await ensureSuperAdminRemainsActive(user);
  if (!input.isActive && id === user.id) throw new AppError('You cannot deactivate your own account.', 409);

  const sessionChanged = user.role !== input.role || user.isActive !== input.isActive;
  user.name = input.name.trim();
  user.email = email;
  user.role = input.role;
  user.isActive = input.isActive;
  if (sessionChanged) user.tokenVersion += 1;
  try {
    await user.save();
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      throw new AppError('A user with this email address already exists.', 409);
    }
    throw error;
  }
  return toManagedUser(user);
}

export async function setUserStatus(id: string, status: 'active' | 'inactive', actorId: string): Promise<ManagedUser> {
  const user = await UserModel.findById(id).exec();
  if (!user) throw new AppError('User not found.', 404);
  const isActive = status === 'active';
  if (!isActive && id === actorId) throw new AppError('You cannot deactivate your own account.', 409);
  if (user.isSuperAdmin && user.isActive && !isActive) await ensureSuperAdminRemainsActive(user);
  if (user.isActive !== isActive) {
    user.isActive = isActive;
    user.tokenVersion += 1;
    await user.save();
  }
  return toManagedUser(user);
}

export async function deleteUser(id: string, actorId: string): Promise<void> {
  if (id === actorId) throw new AppError('You cannot delete the account you are currently using.', 409);
  const user = await UserModel.findById(id).exec();
  if (!user) throw new AppError('User not found.', 404);
  if (user.isSuperAdmin && user.isActive) await ensureSuperAdminRemainsActive(user);
  await user.deleteOne();
}
