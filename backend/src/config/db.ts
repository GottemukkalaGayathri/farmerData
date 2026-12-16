import mongoose from 'mongoose';
import { env } from './env';

/** Connects to MongoDB using the configured connection string. */
export async function connectDatabase(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI);
  console.log(`Connected to MongoDB (${mongoose.connection.name})`);
}

/** Gracefully closes the active MongoDB connection. */
export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
