import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import * as farmerService from '../services/farmer.service';
import type { CreateFarmerInput, UpdateFarmerInput } from '../types/farmer.types';
import { checkDuplicates, createRegistration, deleteRegistrations, getFarmerByFarmerId, getRegistrationNotification, updateRegistration, type FarmerRegistrationInput } from '../services/farmer.service';
import { enqueueFarmerNotifications } from '../services/notification.service';
import { NotificationModel } from '../models/notification.model';

/** Lists all farmers, with optional `region` query filtering. */
export async function listFarmersHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const region = typeof req.query.region === 'string' ? req.query.region.trim() : undefined;
    const farmers = await farmerService.listFarmers(region || undefined);
    res.json({ data: farmers });
  } catch (err) {
    next(err);
  }
}

export async function getFarmerByRegistrationIdHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const farmer = await getFarmerByFarmerId(req.params.farmerId);
    if (!farmer) throw new AppError('Farmer not found', 404);
    res.json({ success: true, data: farmer });
  } catch (err) { next(err); }
}

export async function checkDuplicateHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json({ data: await checkDuplicates({ phoneNumber: String(req.query.phoneNumber ?? ''), whatsappNumber: String(req.query.whatsappNumber ?? ''), email: String(req.query.email ?? '') }) });
  } catch (err) { next(err); }
}

export async function registerFarmerHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = req.body as FarmerRegistrationInput;
    const farmer = await createRegistration(input);
    try {
      if (input.messagingConsent || farmer.email) await enqueueFarmerNotifications({ farmerId: farmer.farmerId, name: farmer.name, phoneNumber: farmer.phoneNumber, whatsappNumber: farmer.whatsappNumber, email: farmer.email, village: farmer.address.village, district: farmer.address.districtName, language: input.notificationLanguage ?? 'en' });
    } catch (error) {
      // Messaging must not turn a persisted registration into a failed request.
      console.error(`Could not queue farmer notifications (${farmer.farmerId}):`, error instanceof Error ? error.message : error);
    }
    res.status(201).json({
      success: true,
      farmerId: farmer.farmerId,
      message: 'Farmer registration completed successfully.',
    });
  } catch (err) { next(err); }
}

export async function listNotificationStatusesHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const farmer = await getRegistrationNotification(req.params.farmerId);
    if (!farmer) { res.status(404).json({ error: 'Farmer not found.' }); return; }
    const notifications = await NotificationModel.find({ farmerId: req.params.farmerId }).select('channel status attempts lastError sentAt updatedAt').lean().exec();
    res.json({ data: { farmer, notifications } });
  } catch (error) { next(error); }
}

export async function retryNotificationHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const notification = await NotificationModel.findOneAndUpdate({ farmerId: req.params.farmerId, channel: req.params.channel, status: 'failed' }, { $set: { status: 'pending', attempts: 0, nextAttemptAt: new Date(), lastError: undefined } }, { new: true }).exec();
    if (!notification) { res.status(404).json({ error: 'Failed notification not found.' }); return; }
    res.json({ success: true, message: 'Notification queued for retry.' });
  } catch (error) { next(error); }
}

export async function createAdminFarmerHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const farmer = await createRegistration(req.body as FarmerRegistrationInput, 'Admin');
    res.status(201).json({ success: true, farmerId: farmer.farmerId, message: 'Farmer record created successfully.' });
  } catch (err) { next(err); }
}

export async function updateAdminFarmerHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const farmer = await updateRegistration(req.params.farmerId, req.body as FarmerRegistrationInput);
    if (!farmer) throw new AppError('Farmer not found', 404);
    res.json({ success: true, farmerId: farmer.farmerId, message: 'Farmer record updated successfully.' });
  } catch (err) { next(err); }
}

export async function deleteAdminFarmerHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deletedCount = await deleteRegistrations([req.params.farmerId]);
    if (!deletedCount) throw new AppError('Farmer not found', 404);
    res.status(204).send();
  } catch (err) { next(err); }
}

export async function bulkDeleteAdminFarmersHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deletedCount = await deleteRegistrations(req.body.farmerIds as string[]);
    res.json({ success: true, deletedCount, message: `${deletedCount} farmer record(s) deleted.` });
  } catch (err) { next(err); }
}

/** Creates a new farmer record. */
export async function createFarmerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const farmer = await farmerService.createFarmer(req.body as CreateFarmerInput);
    res.status(201).json({ data: { farmerId: farmer.farmerId, name: farmer.name, region: farmer.address.stateName, farmSizeAcres: farmer.farmDetails.capacity, primaryCrops: [], createdAt: farmer.createdAt, updatedAt: farmer.updatedAt } });
  } catch (err) {
    next(err);
  }
}

/** Updates an existing farmer record by ID. */
export async function updateFarmerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const farmer = await farmerService.updateFarmer(
      req.params.id,
      req.body as UpdateFarmerInput
    );
    if (!farmer) {
      throw new AppError('Farmer not found', 404);
    }
    res.json({ data: { farmerId: farmer.farmerId, name: farmer.name, region: farmer.address.stateName, farmSizeAcres: farmer.farmDetails.capacity, primaryCrops: [], createdAt: farmer.createdAt, updatedAt: farmer.updatedAt } });
  } catch (err) {
    next(err);
  }
}

/** Deletes a farmer record by ID. */
export async function deleteFarmerHandler(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const farmer = await farmerService.deleteFarmer(req.params.id);
    if (!farmer) {
      throw new AppError('Farmer not found', 404);
    }
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}
