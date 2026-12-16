import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import * as userService from '../services/user.service';
import type { UserRole } from '../models/user.model';

export async function listUsersHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = res.locals.userListQuery as { page: number; limit: number; search: string } | undefined;
    const page = query?.page ?? 1;
    const limit = query?.limit ?? 10;
    const search = query?.search ?? '';
    const result = await userService.listUsers({ page, limit, search });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: result.users, pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages } });
  } catch (error) { next(error); }
}

export async function getUserHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: await userService.getUser(req.params.id) });
  } catch (error) { next(error); }
}

export async function createUserHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await userService.createUser({ name: req.body.name, email: req.body.email, password: req.body.password, role: req.body.role as UserRole });
    res.status(201).json({ data: user });
  } catch (error) { next(error); }
}

export async function updateUserHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await userService.updateUser(req.params.id, { name: req.body.name, email: req.body.email, role: req.body.role as UserRole, isActive: req.body.isActive });
    res.json({ data: user });
  } catch (error) { next(error); }
}

export async function updateUserStatusHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actorId = res.locals.authUser?.id;
    if (!actorId) throw new AppError('Authentication required.', 401);
    res.json({ data: await userService.setUserStatus(req.params.id, req.body.status, actorId) });
  } catch (error) { next(error); }
}

export async function deleteUserHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actorId = res.locals.authUser?.id;
    if (!actorId) throw new AppError('Authentication required.', 401);
    await userService.deleteUser(req.params.id, actorId);
    res.json({ success: true, message: 'User deleted.' });
  } catch (error) { next(error); }
}
