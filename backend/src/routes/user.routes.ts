import { Router } from 'express';
import { z } from 'zod';
import { createUserHandler, deleteUserHandler, getUserHandler, listUsersHandler, updateUserHandler, updateUserStatusHandler } from '../controllers/user.controller';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const passwordSchema = z.string().min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .regex(/[a-z]/, 'Password must include a lowercase letter.')
  .regex(/[A-Z]/, 'Password must include an uppercase letter.')
  .regex(/\d/, 'Password must include a number.')
  .regex(/[^A-Za-z0-9]/, 'Password must include a symbol.');

const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const roleSchema = z.enum(['admin', 'user']);
const createSchema = z.object({
  name: z.string().trim().min(1, 'Full name is required.').max(120),
  email: emailSchema,
  password: passwordSchema,
  role: roleSchema,
}).strict();
const updateSchema = z.object({
  name: z.string().trim().min(1, 'Full name is required.').max(120),
  email: emailSchema,
  role: roleSchema,
  isActive: z.boolean(),
}).strict();
const statusSchema = z.object({ status: z.enum(['active', 'inactive']) }).strict();
const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().max(120).default(''),
}).strict();

export const userRouter = Router();
userRouter.use(requireAuth, requireRole('admin'), requirePasswordChanged);
userRouter.get('/', (req, res, next) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten().fieldErrors });
    return;
  }
  res.locals.userListQuery = parsed.data;
  next();
}, listUsersHandler);
userRouter.get('/:id', getUserHandler);
userRouter.post('/', validateBody(createSchema), createUserHandler);
userRouter.put('/:id', validateBody(updateSchema), updateUserHandler);
userRouter.patch('/:id/status', validateBody(statusSchema), updateUserStatusHandler);
userRouter.delete('/:id', deleteUserHandler);
