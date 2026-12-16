import { Router } from 'express';
import { adminDashboardHandler } from '../controllers/admin.controller';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth';

export const adminRouter = Router();
adminRouter.get('/dashboard', requireAuth, requireRole('admin'), requirePasswordChanged, adminDashboardHandler);
