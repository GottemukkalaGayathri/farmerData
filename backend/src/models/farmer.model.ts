import { Schema, model, type Document } from 'mongoose';

export type FarmType = 'Boiler' | 'Layer' | 'Integration';
export type FarmingExperience = 'Existing Farm' | 'Planning a New Farm';
export type RegistrationLanguage = 'en' | 'te';
export type NotificationStatus = 'pending' | 'sent' | 'failed' | 'not_configured' | 'skipped';

export interface FarmerDocument extends Document {
  farmerId: string;
  name: string;
  phoneNumber: string;
  whatsappNumber?: string;
  contactPhone?: string;
  region?: string;
  farmSizeAcres?: number;
  primaryCrops?: string[];
  email?: string;
  address: {
    stateId: string;
    stateName: string;
    districtId: string;
    districtName: string;
    mandalId: string;
    mandalName: string;
    village: string;
  };
  farmingExperience: FarmingExperience;
  farmDetails: {
    farmType: FarmType;
    shedType?: 'Open Shed' | 'EC Shed';
    capacity: number;
    planningTimeline?: string;
  };
  confirmationAccepted: boolean;
  preferredLanguage: RegistrationLanguage;
  whatsappNotification: {
    status: NotificationStatus;
    attempts: number;
    lastAttemptAt?: Date;
    lastError?: string;
  };
  addedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const addressSchema = new Schema({
  stateId: { type: String, required: true, trim: true },
  stateName: { type: String, required: true, trim: true },
  districtId: { type: String, required: true, trim: true },
  districtName: { type: String, required: true, trim: true },
  mandalId: { type: String, required: true, trim: true },
  mandalName: { type: String, required: true, trim: true },
  village: { type: String, required: true, trim: true },
}, { _id: false });

const farmDetailsSchema = new Schema({
  farmType: { type: String, enum: ['Boiler', 'Layer', 'Integration'], required: true },
  shedType: { type: String, enum: ['Open Shed', 'EC Shed'] },
  capacity: { type: Number, required: true, min: 1, validate: { validator: Number.isInteger, message: 'Capacity must be a positive whole number' } },
  planningTimeline: { type: String, enum: ['Within 1 Month', 'Within 2 Months', 'Within 3 Months', 'Within 6 Months', 'Within 12 Months', 'After 12 Months'] },
}, { _id: false });

const farmerSchema = new Schema<FarmerDocument>({
  farmerId: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  phoneNumber: { type: String, required: true, trim: true },
  whatsappNumber: { type: String, trim: true },
  contactPhone: { type: String, trim: true },
  region: { type: String, trim: true },
  farmSizeAcres: { type: Number, min: 0 },
  primaryCrops: { type: [String], default: undefined },
  email: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  address: { type: addressSchema, required: true },
  farmingExperience: { type: String, enum: ['Existing Farm', 'Planning a New Farm'], required: true },
  farmDetails: { type: farmDetailsSchema, required: true },
  confirmationAccepted: { type: Boolean, required: true, validate: { validator: (value: boolean) => value === true, message: 'Confirmation is required' } },
  preferredLanguage: { type: String, enum: ['en', 'te'], default: 'en' },
  whatsappNotification: {
    status: { type: String, enum: ['pending', 'sent', 'failed', 'not_configured', 'skipped'], default: 'not_configured' },
    attempts: { type: Number, default: 0 },
    lastAttemptAt: { type: Date },
    lastError: { type: String, maxlength: 500 },
  },
  addedBy: { type: String, required: true, default: 'Self', immutable: true },
}, {
  timestamps: true,
  versionKey: false,
  toJSON: { transform: (_doc, ret: Record<string, unknown>) => { delete ret.__v; return ret; } },
});

farmerSchema.index({ phoneNumber: 1 }, { unique: true, sparse: true, name: 'farmer_phone_unique' });
farmerSchema.index({ whatsappNumber: 1 }, { unique: true, sparse: true, name: 'farmer_whatsapp_unique' });

export const FarmerModel = model<FarmerDocument>('Farmer', farmerSchema);
