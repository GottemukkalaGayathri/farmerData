import { Router } from 'express';
import { z } from 'zod';
import { changePasswordHandler, loginHandler, logoutHandler, meHandler } from '../controllers/auth.controller';
import { validateBody } from '../middleware/validate';
import { optionalAuth, requireAuth } from '../middleware/auth';

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) }).strict();
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(200),
}).strict();

export const authRouter = Router();
authRouter.post('/login', validateBody(loginSchema), loginHandler);
authRouter.post('/logout', optionalAuth, logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
authRouter.post('/change-password', requireAuth, validateBody(changePasswordSchema), changePasswordHandler);
