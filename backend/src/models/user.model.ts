import { Schema, model, type Document } from 'mongoose';

export type UserRole = 'admin' | 'user';

export interface UserDocument extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  isSuperAdmin: boolean;
  mustChangePassword: boolean;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'user'], required: true, default: 'user' },
  isActive: { type: Boolean, required: true, default: true },
  isSuperAdmin: { type: Boolean, required: true, default: false },
  mustChangePassword: { type: Boolean, required: true, default: false },
  tokenVersion: { type: Number, required: true, default: 0 },
}, { timestamps: true, versionKey: false });

export const UserModel = model<UserDocument>('User', userSchema);
