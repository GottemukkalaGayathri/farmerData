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
  WHATSAPP_ACCESS_TOKEN: z.string().min(1).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().min(1).optional(),
  WHATSAPP_REGISTRATION_TEMPLATE_NAME: z.string().min(1).optional(),
  WHATSAPP_GRAPH_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default('v27.0'),
  WHATSAPP_TEMPLATE_LANGUAGE_EN: z.string().min(2).default('en_US'),
  WHATSAPP_TEMPLATE_LANGUAGE_TE: z.string().min(2).default('te'),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && value.JWT_SECRET.toLowerCase().includes('replace-with')) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['JWT_SECRET'], message: 'JWT_SECRET must be replaced with a secure random secret.' });
  }
  if (value.NODE_ENV === 'production' && !value.FARMER_DATA_ACCESS_TOKEN) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['FARMER_DATA_ACCESS_TOKEN'], message: 'FARMER_DATA_ACCESS_TOKEN must be configured in production.' });
  }
  const whatsappSettings = [value.WHATSAPP_ACCESS_TOKEN, value.WHATSAPP_PHONE_NUMBER_ID, value.WHATSAPP_REGISTRATION_TEMPLATE_NAME];
  if (whatsappSettings.some(Boolean) && !whatsappSettings.every(Boolean)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['WHATSAPP_ACCESS_TOKEN'], message: 'Configure WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, and WHATSAPP_REGISTRATION_TEMPLATE_NAME together.' });
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
