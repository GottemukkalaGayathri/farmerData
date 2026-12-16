import { env } from '../config/env';
import { FarmerModel, type NotificationStatus, type RegistrationLanguage } from '../models/farmer.model';

interface RegistrationNotification {
  farmerId: string;
  name: string;
  phoneNumber?: string;
  village: string;
  district: string;
  language: RegistrationLanguage;
}

/** Queue a notification after persistence. n8n owns the WhatsApp Cloud API call. */
export async function enqueueRegistrationConfirmation(input: RegistrationNotification): Promise<NotificationStatus> {
  if (!input.phoneNumber) {
    await saveStatus(input.farmerId, 'skipped');
    return 'skipped';
  }
  const settings = env;
  if (!settings.N8N_FARMER_WEBHOOK_URL || !settings.N8N_WEBHOOK_SECRET) {
    await saveStatus(input.farmerId, 'not_configured');
    return 'not_configured';
  }

  const requestPayload = {
    event: 'farmer.registration.completed',
    idempotencyKey: `farmer-registration:${input.farmerId}`,
    farmer: {
      farmerName: input.name,
      mobileNumber: `91${input.phoneNumber.replace(/\D/g, '')}`,
      registrationId: input.farmerId,
      village: input.village,
      district: input.district,
      language: input.language,
    },
  };

  try {
    const response = await fetch(settings.N8N_FARMER_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Webhook-Secret': settings.N8N_WEBHOOK_SECRET },
      body: JSON.stringify(requestPayload),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const status = response.status;
      console.error('n8n farmer notification webhook rejected the request.', { farmerId: input.farmerId, status });
      await saveStatus(input.farmerId, 'failed', `n8n returned HTTP ${status}`);
      return 'failed';
    }
    await saveStatus(input.farmerId, 'sent');
    return 'sent';
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'UnknownError';
    console.error('Could not submit farmer notification to n8n.', { farmerId: input.farmerId, error: reason });
    await saveStatus(input.farmerId, 'failed', reason);
    return 'failed';
  }
}

async function saveStatus(farmerId: string, status: NotificationStatus, error?: string): Promise<void> {
  try {
    await FarmerModel.updateOne({ farmerId }, {
      $set: {
        'whatsappNotification.status': status,
        'whatsappNotification.lastError': error ? error.slice(0, 500) : null,
      },
      $inc: { 'whatsappNotification.attempts': 1 },
      $currentDate: { 'whatsappNotification.lastAttemptAt': true },
    }).exec();
  } catch (persistError) {
    console.error('Could not save farmer notification status.', { farmerId, error: persistError instanceof Error ? persistError.name : 'UnknownError' });
  }
}
