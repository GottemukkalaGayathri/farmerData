import { Router } from 'express';
import { z } from 'zod';
import {
  checkDuplicateHandler,
  bulkDeleteAdminFarmersHandler,
  createAdminFarmerHandler,
  createFarmerHandler,
  deleteFarmerHandler,
  deleteAdminFarmerHandler,
  getFarmerByRegistrationIdHandler,
  listFarmersHandler,
  registerFarmerHandler,
  updateAdminFarmerHandler,
  updateFarmerHandler,
  listNotificationStatusesHandler,
  retryNotificationHandler,
} from '../controllers/farmer.controller';
import { validateBody } from '../middleware/validate';
import { requireFarmerDataAccess } from '../middleware/requireFarmerDataAccess';
import { requireAuth, requirePasswordChanged, requireRole } from '../middleware/auth';

const phoneSchema = z.string().trim().transform((value) => value.replace(/\D/g, '')).pipe(z.string().regex(/^\d{10}$/, 'Phone number must contain exactly 10 digits'));
const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address').max(254).optional().or(z.literal(''));
const registerSchema = z.object({
  farmerName: z.string().trim().min(1, 'Farmer name is required').max(120),
  phoneNumber: phoneSchema,
  whatsappNumber: phoneSchema.optional().or(z.literal('')),
  email: emailSchema,
  address: z.object({
    stateId: z.string().trim().min(1), stateName: z.string().trim().min(1),
    districtId: z.string().trim().min(1), districtName: z.string().trim().min(1),
    mandalId: z.string().trim().min(1), mandalName: z.string().trim().min(1),
    village: z.string().trim().min(1, 'Village is required').max(120),
  }).strict(),
  farmingExperience: z.enum(['Existing Farm', 'Planning a New Farm']),
  farmDetails: z.object({
    farmType: z.enum(['Boiler', 'Layer', 'Integration']),
    shedType: z.enum(['Open Shed', 'EC Shed']).optional(),
    capacity: z.number().int().positive('Capacity must be a positive whole number'),
    planningTimeline: z.enum(['Within 1 Month', 'Within 2 Months', 'Within 3 Months', 'Within 6 Months', 'Within 12 Months', 'After 12 Months']).optional(),
  }).strict(),
  confirmationAccepted: z.boolean().refine((value) => value, 'Registration confirmation is required.'),
  notificationLanguage: z.enum(['en', 'te']).default('en'),
  messagingConsent: z.boolean().default(false),
}).strip().superRefine((value, context) => {
  if (value.farmDetails.farmType === 'Boiler' && !value.farmDetails.shedType) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['farmDetails', 'shedType'], message: 'Shed type is required for Boiler farms.' });
  }
  if (value.farmDetails.farmType !== 'Boiler' && value.farmDetails.shedType) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['farmDetails', 'shedType'], message: 'Shed type is only valid for Boiler farms.' });
  }
  if (value.farmingExperience === 'Planning a New Farm' && !value.farmDetails.planningTimeline) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['farmDetails', 'planningTimeline'], message: 'Planning timeline is required for a new farm.' });
  }
  if (value.farmingExperience === 'Existing Farm' && value.farmDetails.planningTimeline) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['farmDetails', 'planningTimeline'], message: 'Planning timeline is not used for an existing farm.' });
  }
});

const createFarmerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  region: z.string().trim().min(1, 'Region is required'),
  farmSizeAcres: z.number().nonnegative('Farm size must be 0 or greater'),
  primaryCrops: z.array(z.string().trim().min(1)).default([]),
  contactPhone: phoneSchema,
});

const updateFarmerSchema = createFarmerSchema.partial();
const bulkDeleteSchema = z.object({ farmerIds: z.array(z.string().trim().min(1).max(40)).min(1).max(500) });
const duplicateQuerySchema = z.object({ phoneNumber: phoneSchema.optional(), whatsappNumber: phoneSchema.optional(), email: emailSchema }).refine((value) => Boolean(value.phoneNumber || value.whatsappNumber || value.email), 'Provide at least one value to check.');

export const farmerRouter = Router();

farmerRouter.post('/register', validateBody(registerSchema), registerFarmerHandler);
farmerRouter.get('/admin/:farmerId/notifications', requireAuth, requireRole('admin'), requirePasswordChanged, listNotificationStatusesHandler);
farmerRouter.post('/admin/:farmerId/notifications/:channel/retry', requireAuth, requireRole('admin'), requirePasswordChanged, (req, res, next) => {
  if (!['sms', 'whatsapp', 'email'].includes(req.params.channel)) { res.status(400).json({ error: 'Unsupported notification channel.' }); return; }
  retryNotificationHandler(req, res, next);
});
farmerRouter.post('/admin', requireAuth, requireRole('admin'), requirePasswordChanged, validateBody(registerSchema), createAdminFarmerHandler);
farmerRouter.patch('/admin/:farmerId', requireAuth, requireRole('admin'), requirePasswordChanged, validateBody(registerSchema), updateAdminFarmerHandler);
farmerRouter.delete('/admin/bulk', requireAuth, requireRole('admin'), requirePasswordChanged, validateBody(bulkDeleteSchema), bulkDeleteAdminFarmersHandler);
farmerRouter.delete('/admin/:farmerId', requireAuth, requireRole('admin'), requirePasswordChanged, deleteAdminFarmerHandler);
farmerRouter.get('/check-duplicate', (req, res, next) => {
  const parsed = duplicateQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const details = parsed.error.issues.reduce<Record<string, string[]>>((all, issue) => { const path = issue.path.join('.') || 'request'; all[path] = [...(all[path] ?? []), issue.message]; return all; }, {});
    res.status(400).json({ error: 'Validation failed', details }); return;
  }
  next();
}, checkDuplicateHandler);
farmerRouter.get('/:farmerId', requireFarmerDataAccess, getFarmerByRegistrationIdHandler);
farmerRouter.get('/', requireAuth, requireRole('admin'), requirePasswordChanged, listFarmersHandler);
farmerRouter.post('/', requireFarmerDataAccess, validateBody(createFarmerSchema), createFarmerHandler);
farmerRouter.patch('/:id', requireFarmerDataAccess, validateBody(updateFarmerSchema), updateFarmerHandler);
farmerRouter.delete('/:id', requireFarmerDataAccess, deleteFarmerHandler);

