import { Router } from 'express';
import { dashboardStatsHandler } from '../controllers/admin.controller';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth';

export const dashboardRouter = Router();
dashboardRouter.get('/stats', requireAuth, requireRole('admin'), requirePasswordChanged, dashboardStatsHandler);
