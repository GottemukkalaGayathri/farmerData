import { env } from '../config/env';
import { normalizePhone } from './farmer.service';

export type WhatsAppDeliveryStatus = 'sent' | 'not_configured' | 'failed';

interface RegistrationConfirmation {
  name: string;
  phoneNumber: string;
  farmerId: string;
  language: 'en' | 'te';
}

/** Sends an approved WhatsApp template after a farmer has been saved. */
export async function sendRegistrationConfirmation(input: RegistrationConfirmation): Promise<WhatsAppDeliveryStatus> {
  const { WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_REGISTRATION_TEMPLATE_NAME } = env;
  if (!WHATSAPP_ACCESS_TOKEN || !WHATSAPP_PHONE_NUMBER_ID || !WHATSAPP_REGISTRATION_TEMPLATE_NAME) return 'not_configured';

  const languageCode = input.language === 'te' ? env.WHATSAPP_TEMPLATE_LANGUAGE_TE : env.WHATSAPP_TEMPLATE_LANGUAGE_EN;
  const recipient = `91${normalizePhone(input.phoneNumber)}`;
  const endpoint = `https://graph.facebook.com/${env.WHATSAPP_GRAPH_API_VERSION}/${encodeURIComponent(WHATSAPP_PHONE_NUMBER_ID)}/messages`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${WHATSAPP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        type: 'template',
        template: {
          name: WHATSAPP_REGISTRATION_TEMPLATE_NAME,
          language: { code: languageCode },
          components: [{
            type: 'body',
            parameters: [
              { type: 'text', text: input.name },
              { type: 'text', text: input.farmerId },
            ],
          }],
        },
      }),
    });

    if (!response.ok) {
      console.error('WhatsApp registration confirmation was rejected by the provider.', { status: response.status });
      return 'failed';
    }
    return 'sent';
  } catch (error) {
    console.error('WhatsApp registration confirmation could not be sent.', { error: error instanceof Error ? error.name : 'UnknownError' });
    return 'failed';
  }
}
