import type { NextFunction, Request, Response } from 'express';
import { FarmerModel } from '../models/farmer.model';
import { UserModel } from '../models/user.model';

export async function adminDashboardHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const totalFarmers = await FarmerModel.countDocuments({}).exec();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: { totalFarmers } });
  } catch (error) { next(error); }
}

export async function dashboardStatsHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const [totalRegisteredFarmers, totalUsers, totalAdmins, totalSelfRegistrations] = await Promise.all([
      FarmerModel.countDocuments({}).exec(),
      UserModel.countDocuments({}).exec(),
      UserModel.countDocuments({ role: 'admin' }).exec(),
      FarmerModel.countDocuments({ addedBy: 'Self' }).exec(),
    ]);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ data: { totalRegisteredFarmers, totalUsers, totalAdmins, totalSelfRegistrations } });
  } catch (error) { next(error); }
}
