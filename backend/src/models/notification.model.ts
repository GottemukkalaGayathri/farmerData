import { Schema, model, type Document } from 'mongoose';

export type NotificationChannel = 'whatsapp' | 'sms' | 'email';
export type NotificationStatus = 'pending' | 'sent' | 'failed';

export interface NotificationDocument extends Document {
  notificationId: string;
  farmerId: string;
  channel: NotificationChannel;
  recipient: string;
  language: 'en' | 'te';
  status: NotificationStatus;
  attempts: number;
  nextAttemptAt: Date;
  lastError?: string;
  providerMessageId?: string;
  sentAt?: Date;
}

const notificationSchema = new Schema<NotificationDocument>({
  notificationId: { type: String, required: true, unique: true },
  farmerId: { type: String, required: true, index: true },
  channel: { type: String, enum: ['whatsapp', 'sms', 'email'], required: true },
  recipient: { type: String, required: true },
  language: { type: String, enum: ['en', 'te'], required: true },
  status: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: Date.now, index: true },
  lastError: { type: String },
  providerMessageId: { type: String },
  sentAt: { type: Date },
}, { timestamps: true, versionKey: false });

notificationSchema.index({ farmerId: 1, channel: 1 }, { unique: true });

export const NotificationModel = model<NotificationDocument>('FarmerNotification', notificationSchema);
