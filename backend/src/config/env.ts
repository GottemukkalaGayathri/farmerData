import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default('mongodb://localhost:27017/farmersdata'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z.enum(['1h', '4h', '8h', '12h', '24h']).default('8h'),
  FARMER_DATA_ACCESS_TOKEN: z.string().min(16).optional(),
  N8N_FARMER_WEBHOOK_URL: z.string().url().optional(),
  N8N_WEBHOOK_SECRET: z.string().min(24).optional(),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && value.JWT_SECRET.toLowerCase().includes('replace-with')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['JWT_SECRET'], message: 'JWT_SECRET must be replaced with a secure random secret.' });
  }
  if (value.NODE_ENV === 'production' && !value.FARMER_DATA_ACCESS_TOKEN) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['FARMER_DATA_ACCESS_TOKEN'], message: 'FARMER_DATA_ACCESS_TOKEN must be configured in production.' });
  }
  if (Boolean(value.N8N_FARMER_WEBHOOK_URL) !== Boolean(value.N8N_WEBHOOK_SECRET)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['N8N_FARMER_WEBHOOK_URL'], message: 'Configure N8N_FARMER_WEBHOOK_URL and N8N_WEBHOOK_SECRET together.' });
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    'Invalid environment configuration:',
    parsed.error.flatten().fieldErrors
  );

  throw new Error('Invalid environment configuration. Check your environment variables.');
}

export const env = parsed.data;
