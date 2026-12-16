import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import * as farmerService from '../services/farmer.service';
import type { CreateFarmerInput, UpdateFarmerInput } from '../types/farmer.types';
import { checkDuplicates, createRegistration, deleteRegistrations, getFarmerByFarmerId, getRegistrationNotification, updateRegistration, type FarmerRegistrationInput } from '../services/farmer.service';
import { enqueueRegistrationConfirmation } from '../services/whatsapp.service';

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
    const whatsappStatus = await enqueueRegistrationConfirmation({
      name: farmer.name,
      phoneNumber: farmer.whatsappNumber,
      farmerId: farmer.farmerId,
      village: farmer.address.village,
      district: farmer.address.districtName,
      language: farmer.preferredLanguage,
    });
    res.status(201).json({
      success: true,
      farmerId: farmer.farmerId,
      message: 'Farmer registration completed successfully.',
      whatsappConfirmation: { status: whatsappStatus },
    });
  } catch (err) { next(err); }
}

export async function createAdminFarmerHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const farmer = await createRegistration(req.body as FarmerRegistrationInput, 'Admin');
    await enqueueRegistrationConfirmation({ name: farmer.name, phoneNumber: farmer.whatsappNumber, farmerId: farmer.farmerId, village: farmer.address.village, district: farmer.address.districtName, language: farmer.preferredLanguage });
    res.status(201).json({ success: true, farmerId: farmer.farmerId, message: 'Farmer record created successfully.' });
  } catch (err) { next(err); }
}

export async function retryFarmerNotificationHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const notification = await getRegistrationNotification(req.params.farmerId);
    if (!notification) throw new AppError('Farmer not found', 404);
    if (notification.status === 'sent') throw new AppError('This farmer notification is already marked as sent.', 409);
    const status = await enqueueRegistrationConfirmation(notification);
    res.json({ success: true, status });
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
