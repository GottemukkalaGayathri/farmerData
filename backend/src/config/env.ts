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
  N8N_FARMER_WEBHOOK_URL: z.preprocess((value) => typeof value === 'string' && !value.trim() ? undefined : value, z.string().url().optional()),
  N8N_WEBHOOK_SECRET: z.preprocess((value) => typeof value === 'string' && (!value.trim() || value.toLowerCase().includes('replace-with')) ? undefined : value, z.string().min(24).optional()),
  FAST2SMS_API_KEY: z.string().optional(),
  FAST2SMS_SENDER_ID: z.string().optional(),
  SMTP_HOST: z.preprocess((value) => typeof value === 'string' && !value.trim() ? undefined : value, z.string().optional()),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.preprocess((value) => typeof value === 'string' && !value.trim() ? undefined : value, z.string().optional()),
  SMTP_PASSWORD: z.preprocess((value) => typeof value === 'string' && !value.trim() ? undefined : value, z.string().optional()),
  SMTP_FROM: z.preprocess((value) => typeof value === 'string' && !value.trim() ? undefined : value, z.string().email().optional()),
  NOTIFICATION_RETRY_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),
  NOTIFICATION_MAX_ATTEMPTS: z.coerce.number().int().positive().default(8),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && value.JWT_SECRET.toLowerCase().includes('replace-with')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['JWT_SECRET'], message: 'JWT_SECRET must be replaced with a secure random secret.' });
  }
  if (value.NODE_ENV === 'production' && !value.FARMER_DATA_ACCESS_TOKEN) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['FARMER_DATA_ACCESS_TOKEN'], message: 'FARMER_DATA_ACCESS_TOKEN must be configured in production.' });
  }
  if (Boolean(value.N8N_FARMER_WEBHOOK_URL) !== Boolean(value.N8N_WEBHOOK_SECRET)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['N8N_WEBHOOK_SECRET'], message: 'Configure both n8n webhook URL and secret.' });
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
