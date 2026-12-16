import { randomBytes } from 'node:crypto';
import { FarmerModel, type FarmerDocument, type FarmType, type FarmingExperience } from '../models/farmer.model';
import { AppError } from '../middleware/errorHandler';
import type { CreateFarmerInput, UpdateFarmerInput } from '../types/farmer.types';
import locationDirectory from '../../../frontend/public/indiaLocations.json';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizePhone(value: string): string {
  return value.trim().replace(/\D/g, '');
}

export function normalizeEmail(value?: string): string | undefined {
  const normalized = value?.trim().toLowerCase();
  return normalized || undefined;
}

/** Admin-only farmer directory fields; the route is protected by the admin session. */
export interface FarmerSummary {
  farmerId: string;
  name: string;
  phoneNumber: string;
  whatsappNumber: string;
  email?: string;
  region: string;
  stateId: string;
  districtId: string;
  mandalId: string;
  district: string;
  mandal: string;
  village: string;
  farmingExperience: FarmingExperience;
  farmType: FarmType;
  shedType?: 'Open Shed' | 'EC Shed';
  capacity: number;
  planningTimeline?: string;
  addedBy: string;
  farmSizeAcres: number;
  primaryCrops: string[];
  createdAt: Date;
  updatedAt: Date;
  whatsappNotification: { status: string; attempts: number; lastAttemptAt?: Date };
}

export async function listFarmers(region?: string): Promise<FarmerSummary[]> {
  const filter = region ? { $or: [
    { 'address.stateName': new RegExp(`^${escapeRegex(region)}$`, 'i') },
    { 'address.districtName': new RegExp(`^${escapeRegex(region)}$`, 'i') },
  ] } : {};
  const farmers = await FarmerModel.find(filter).select('farmerId name phoneNumber whatsappNumber email createdAt updatedAt region farmSizeAcres primaryCrops addedBy farmingExperience address.stateId address.stateName address.districtId address.districtName address.mandalId address.mandalName address.village farmDetails.farmType farmDetails.shedType farmDetails.capacity farmDetails.planningTimeline whatsappNotification').sort({ createdAt: -1 }).lean().exec();
  return farmers.map((farmer) => ({
    farmerId: farmer.farmerId || String(farmer._id),
    name: farmer.name,
    phoneNumber: farmer.phoneNumber || farmer.contactPhone || '',
    whatsappNumber: farmer.whatsappNumber || '',
    ...(farmer.email ? { email: farmer.email } : {}),
    region: farmer.address?.stateName || farmer.region || '',
    stateId: farmer.address?.stateId || '',
    district: farmer.address?.districtName || '',
    districtId: farmer.address?.districtId || '',
    mandal: farmer.address?.mandalName || '',
    mandalId: farmer.address?.mandalId || '',
    village: farmer.address?.village || '',
    farmingExperience: farmer.farmingExperience,
    farmType: farmer.farmDetails?.farmType || 'Layer',
    shedType: farmer.farmDetails?.shedType,
    capacity: farmer.farmDetails?.capacity ?? farmer.farmSizeAcres ?? 0,
    planningTimeline: farmer.farmDetails?.planningTimeline,
    addedBy: farmer.addedBy || 'Admin',
    farmSizeAcres: farmer.farmDetails?.capacity ?? farmer.farmSizeAcres ?? 0,
    primaryCrops: farmer.primaryCrops ?? [],
    createdAt: farmer.createdAt,
    updatedAt: farmer.updatedAt,
    whatsappNotification: farmer.whatsappNotification ?? { status: 'not_configured', attempts: 0 },
  }));
}

export async function getFarmerByFarmerId(farmerId: string): Promise<FarmerDocument | null> {
  return FarmerModel.findOne({ farmerId: farmerId.trim().toUpperCase() }).exec();
}

export async function checkDuplicates(input: { phoneNumber?: string; whatsappNumber?: string; email?: string }, excludeFarmerId?: string): Promise<{ phoneNumber: boolean; whatsappNumber: boolean; email: boolean }> {
  const phoneNumber = input.phoneNumber ? normalizePhone(input.phoneNumber) : undefined;
  const whatsappNumber = input.whatsappNumber ? normalizePhone(input.whatsappNumber) : undefined;
  const email = normalizeEmail(input.email);
  const clauses: Record<string, unknown>[] = [];
  if (phoneNumber) clauses.push({ $or: [{ phoneNumber }, { contactPhone: phoneNumber }, { whatsappNumber: phoneNumber }] });
  if (whatsappNumber) clauses.push({ $or: [{ phoneNumber: whatsappNumber }, { contactPhone: whatsappNumber }, { whatsappNumber }] });
  if (email) clauses.push({ email });
  if (!clauses.length) return { phoneNumber: false, whatsappNumber: false, email: false };
  const found = await FarmerModel.find({ $or: clauses, ...(excludeFarmerId ? { farmerId: { $ne: excludeFarmerId } } : {}) }).select('phoneNumber whatsappNumber email contactPhone').lean().exec();
  return {
    phoneNumber: Boolean(phoneNumber && found.some((farmer) => farmer.phoneNumber === phoneNumber || farmer.contactPhone === phoneNumber || farmer.whatsappNumber === phoneNumber)),
    whatsappNumber: Boolean(whatsappNumber && found.some((farmer) => farmer.phoneNumber === whatsappNumber || farmer.contactPhone === whatsappNumber || farmer.whatsappNumber === whatsappNumber)),
    email: Boolean(email && found.some((farmer) => farmer.email === email)),
  };
}

export interface FarmerRegistrationInput {
  farmerName: string;
  phoneNumber: string;
  whatsappNumber?: string;
  email?: string;
  address: { stateId: string; stateName: string; districtId: string; districtName: string; mandalId: string; mandalName: string; village: string };
  farmingExperience: FarmingExperience;
  farmDetails: { farmType: FarmType; shedType?: 'Open Shed' | 'EC Shed'; capacity: number; planningTimeline?: string };
  confirmationAccepted: true;
  preferredLanguage?: 'en' | 'te';
}

function validateAddress(address: FarmerRegistrationInput['address']): void {
  const directory = locationDirectory as unknown as {
    states: Array<{ id: string; name: string; districtIds: string[] }>;
    districts: Array<{ id: string; name: string; stateId: string }>;
    blocks: Array<{ id: string; name: string; districtId: string }>;
  };
  const state = directory.states.find((item) => item.id === address.stateId);
  const district = directory.districts.find((item) => item.id === address.districtId && item.stateId === address.stateId);
  const mandal = directory.blocks.find((item) => item.id === address.mandalId && item.districtId === address.districtId);
  if (!state || !district || !mandal || !state.districtIds.includes(district.id) ||
      state.name !== address.stateName || district.name !== address.districtName || mandal.name !== address.mandalName) {
    throw new AppError('Selected state, district, or mandal does not match the location directory.', 400);
  }
}

function duplicateError(keyPattern?: Record<string, unknown>): AppError {
  if (keyPattern?.phoneNumber) return new AppError('This phone number is already registered.', 409);
  if (keyPattern?.whatsappNumber) return new AppError('This WhatsApp number is already registered.', 409);
  if (keyPattern?.email) return new AppError('This email address is already registered.', 409);
  return new AppError('A farmer registration with these details already exists.', 409);
}

export async function createRegistration(input: FarmerRegistrationInput, addedBy: 'Self' | 'Admin' = 'Self'): Promise<FarmerDocument> {
  const phoneNumber = normalizePhone(input.phoneNumber);
  const whatsappNumber = input.whatsappNumber ? normalizePhone(input.whatsappNumber) : undefined;
  const email = normalizeEmail(input.email);
  if (!/^\d{10}$/.test(phoneNumber)) throw new AppError('Phone number must contain exactly 10 digits.', 400);
  if (whatsappNumber && !/^\d{10}$/.test(whatsappNumber)) throw new AppError('WhatsApp number must contain exactly 10 digits.', 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('Enter a valid email address.', 400);
  if (!Number.isSafeInteger(input.farmDetails.capacity) || input.farmDetails.capacity <= 0) throw new AppError('Capacity must be a positive whole number.', 400);
  if (input.farmDetails.farmType === 'Boiler' && !input.farmDetails.shedType) throw new AppError('Shed type is required for Boiler farms.', 400);
  if (input.farmDetails.farmType !== 'Boiler' && input.farmDetails.shedType) throw new AppError('Shed type is only valid for Boiler farms.', 400);
  if (input.farmingExperience === 'Existing Farm' && input.farmDetails.planningTimeline) throw new AppError('Planning timeline is only valid for a planned farm.', 400);
  if (input.farmingExperience === 'Planning a New Farm' && !input.farmDetails.planningTimeline) throw new AppError('Planning timeline is required for a new farm.', 400);
  if (input.confirmationAccepted !== true) throw new AppError('Registration confirmation is required.', 400);
  validateAddress(input.address);

  const duplicates = await checkDuplicates({ phoneNumber, whatsappNumber, email });
  if (duplicates.phoneNumber) throw new AppError('This phone number is already registered.', 409);
  if (duplicates.whatsappNumber) throw new AppError('This WhatsApp number is already registered.', 409);
  if (duplicates.email) throw new AppError('This email address is already registered.', 409);

  const farmerId = `FR-${new Date().getUTCFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
  try {
    return await FarmerModel.create({
      farmerId,
      name: input.farmerName.trim(),
      phoneNumber,
      ...(whatsappNumber ? { whatsappNumber } : {}),
      ...(email ? { email } : {}),
      contactPhone: phoneNumber,
      address: input.address,
      farmingExperience: input.farmingExperience,
      farmDetails: input.farmDetails,
      confirmationAccepted: true,
      preferredLanguage: input.preferredLanguage ?? 'en',
      whatsappNotification: { status: whatsappNumber ? 'pending' : 'skipped', attempts: 0 },
      addedBy,
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      const keyPattern = 'keyPattern' in error ? error.keyPattern as Record<string, unknown> | undefined : undefined;
      throw duplicateError(keyPattern);
    }
    throw error;
  }
}

export async function updateRegistration(farmerId: string, input: FarmerRegistrationInput): Promise<FarmerDocument | null> {
  const farmer = await FarmerModel.findOne({ farmerId: farmerId.trim().toUpperCase() }).exec();
  if (!farmer) return null;
  const phoneNumber = normalizePhone(input.phoneNumber);
  const whatsappNumber = input.whatsappNumber ? normalizePhone(input.whatsappNumber) : undefined;
  const email = normalizeEmail(input.email);
  if (!/^\d{10}$/.test(phoneNumber)) throw new AppError('Phone number must contain exactly 10 digits.', 400);
  if (whatsappNumber && !/^\d{10}$/.test(whatsappNumber)) throw new AppError('WhatsApp number must contain exactly 10 digits.', 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError('Enter a valid email address.', 400);
  if (!Number.isSafeInteger(input.farmDetails.capacity) || input.farmDetails.capacity <= 0) throw new AppError('Capacity must be a positive whole number.', 400);
  if (input.farmDetails.farmType === 'Boiler' && !input.farmDetails.shedType) throw new AppError('Shed type is required for Boiler farms.', 400);
  if (input.farmDetails.farmType !== 'Boiler' && input.farmDetails.shedType) throw new AppError('Shed type is only valid for Boiler farms.', 400);
  if (input.farmingExperience === 'Existing Farm' && input.farmDetails.planningTimeline) throw new AppError('Planning timeline is only valid for a planned farm.', 400);
  if (input.farmingExperience === 'Planning a New Farm' && !input.farmDetails.planningTimeline) throw new AppError('Planning timeline is required for a new farm.', 400);
  if (input.confirmationAccepted !== true) throw new AppError('Registration confirmation is required.', 400);
  validateAddress(input.address);

  const duplicates = await checkDuplicates({ phoneNumber, whatsappNumber, email }, farmer.farmerId);
  if (duplicates.phoneNumber) throw new AppError('This phone number is already registered.', 409);
  if (duplicates.whatsappNumber) throw new AppError('This WhatsApp number is already registered.', 409);
  if (duplicates.email) throw new AppError('This email address is already registered.', 409);

  farmer.name = input.farmerName.trim();
  farmer.phoneNumber = phoneNumber;
  farmer.contactPhone = phoneNumber;
  farmer.whatsappNumber = whatsappNumber;
  farmer.email = email;
  farmer.address = input.address;
  farmer.farmingExperience = input.farmingExperience;
  farmer.farmDetails = input.farmDetails;
  farmer.preferredLanguage = input.preferredLanguage ?? farmer.preferredLanguage ?? 'en';
  try {
    return await farmer.save();
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      const keyPattern = 'keyPattern' in error ? error.keyPattern as Record<string, unknown> | undefined : undefined;
      throw duplicateError(keyPattern);
    }
    throw error;
  }
}

export async function deleteRegistrations(farmerIds: string[]): Promise<number> {
  const result = await FarmerModel.deleteMany({ farmerId: { $in: farmerIds.map((id) => id.trim().toUpperCase()) } }).exec();
  return result.deletedCount;
}

export async function getRegistrationNotification(farmerId: string): Promise<{ farmerId: string; name: string; phoneNumber?: string; village: string; district: string; language: 'en' | 'te'; status: string } | null> {
  const farmer = await FarmerModel.findOne({ farmerId: farmerId.trim().toUpperCase() }).select('farmerId name whatsappNumber address.village address.districtName preferredLanguage whatsappNotification.status').lean().exec();
  if (!farmer) return null;
  return { farmerId: farmer.farmerId, name: farmer.name, phoneNumber: farmer.whatsappNumber, village: farmer.address.village, district: farmer.address.districtName, language: farmer.preferredLanguage ?? 'en', status: farmer.whatsappNotification?.status ?? 'not_configured' };
}

/** Legacy creation remains for dashboard compatibility; new public registration uses createRegistration. */
export async function createFarmer(input: CreateFarmerInput): Promise<FarmerDocument> {
  return FarmerModel.create({ ...input, farmerId: `FR-${new Date().getUTCFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`, phoneNumber: input.contactPhone, whatsappNumber: input.contactPhone, address: { stateId: 'legacy', stateName: input.region, districtId: 'legacy', districtName: input.region, mandalId: 'legacy', mandalName: input.region, village: input.region }, farmingExperience: 'Existing Farm', farmDetails: { farmType: 'Layer', capacity: Math.max(1, Math.round(input.farmSizeAcres)), }, confirmationAccepted: true, addedBy: 'Admin' });
}

export async function updateFarmer(id: string, input: UpdateFarmerInput): Promise<FarmerDocument | null> {
  return FarmerModel.findByIdAndUpdate(id, input, { new: true, runValidators: true }).exec();
}

export async function deleteFarmer(id: string): Promise<FarmerDocument | null> {
  return FarmerModel.findByIdAndDelete(id).exec();
}
