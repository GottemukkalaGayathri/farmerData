import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { UserModel } from '../models/user.model';

const initialAdmin = {
  name: 'Super Admin',
  email: 'admin@gmail.com',
  password: 'admin@123',
  role: 'admin' as const,
};

async function seedAdmin(): Promise<void> {
  await connectDatabase();
  const existing = await UserModel.findOne({ email: initialAdmin.email }).select('_id').exec();
  if (existing) {
    await UserModel.updateOne({ _id: existing._id, role: 'admin' }, { $set: { isSuperAdmin: true } }).exec();
    console.log('Super Admin account already exists; no changes made.');
    return;
  }
  const passwordHash = await bcrypt.hash(initialAdmin.password, 12);
  await UserModel.create({
    name: initialAdmin.name,
    email: initialAdmin.email,
    passwordHash,
    role: initialAdmin.role,
    isSuperAdmin: true,
    mustChangePassword: true,
    tokenVersion: 0,
    isActive: true,
  });
  console.log('Initial Super Admin account created. Change its initial password after signing in.');
}

seedAdmin().catch((error: unknown) => {
  console.error('Failed to seed Super Admin:', error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
}).finally(async () => {
  await disconnectDatabase();
});
