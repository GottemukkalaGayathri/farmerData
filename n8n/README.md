# Farmer registration WhatsApp workflow

Import [`farmer-registration.workflow.json`](farmer-registration.workflow.json) in n8n (Workflows → Import from File). The workflow sends a WhatsApp Cloud API **template** through an HTTP Request node, then responds to the backend only after the provider returns. This lets the backend record `sent` for an accepted WhatsApp API request, or `failed` for a rejected request/timeout. A provider acceptance is not proof the farmer's handset received the message; delivery receipts require a separate WhatsApp status webhook.

## Configure the webhook

1. Open **Farmer Registration Webhook**. Keep method `POST`, path `farmer-registration`, response mode **Using Respond to Webhook node**, and Header Auth.
2. Create an n8n **Header Auth** credential with header name `X-Webhook-Secret` and value identical to backend `N8N_WEBHOOK_SECRET`. Assign it to the webhook node. Do not put the secret in workflow fields or frontend configuration.
3. Activate the workflow and copy the **Production URL** into backend `N8N_FARMER_WEBHOOK_URL`. The backend POSTs JSON with `event`, `idempotencyKey`, and a `farmer` object.
4. Check that the n8n instance is reachable from the backend server, uses HTTPS, and allows inbound requests from that server.

## Configure the official WhatsApp Cloud API request

1. In **WhatsApp Business Cloud API**, replace `vXX.X` with the current Graph API version supported by your Meta app and replace `REPLACE_WITH_PHONE_NUMBER_ID` with the WhatsApp **Phone Number ID** (not the displayed phone number).
2. Create an n8n HTTP Bearer Auth credential containing the Meta access token, then assign it to this node. Use a Meta system-user token with `whatsapp_business_messaging` permission for production. Never store that token in this repository or send it from React.
3. Set the two template names in the expression to the exact approved names in your WhatsApp Manager. Ensure the language codes (`en_US` and `te`, or the exact codes shown by Meta) match the approved template language variants.
4. Save, activate, and test. The HTTP node retries a provider failure up to three times. Inspect failed executions in n8n; the backend admin directory also records failure and exposes a Retry button. Since a timeout can happen after Meta accepted a message, inspect the n8n execution/WhatsApp delivery status before manually retrying a failure where the outcome is ambiguous.

The workflow validates the event, idempotency-key shape, and language before calling Meta. Registration requests are protected against duplicate records in MongoDB, so a repeated registration request that hits an existing phone, WhatsApp number, or email does not enqueue another notification. An admin retry is a new send attempt; use it after checking an ambiguous provider timeout.

## Create and approve the templates

In Meta Business Manager → WhatsApp Manager → Message templates, create two **Utility** templates and submit them for approval. Use this body variable order because the workflow maps five positional body parameters:

**English** (`farmer_registration_success_en`, language `English (US)` / `en_US`):

```text
Hello {{1}},

Your farmer registration has been successfully completed.
Registered mobile number: {{2}}
Registration ID: {{3}}
Village: {{4}}
District: {{5}}

Thank you for registering with us!
```

**Telugu** (`farmer_registration_success_te`, Telugu / `te`):

```text
నమస్కారం {{1}},

మీ రైతు నమోదు విజయవంతంగా పూర్తయింది.
నమోదైన మొబైల్ నంబర్: {{2}}
రిజిస్ట్రేషన్ ఐడి: {{3}}
గ్రామం: {{4}}
జిల్లా: {{5}}

మాతో నమోదు చేసుకున్నందుకు ధన్యవాదాలు!
```

Meta may request sample values for each placeholder during submission. Use realistic non-personal examples. The recipient must have opted in to WhatsApp messages from your business, and production messaging must follow Meta's current template and messaging policies.

## Delivery status behavior

The farmer record stores `whatsappNotification.status` (`pending`, `sent`, `failed`, or `not_configured`), attempt count, last-attempt time, and a bounded error summary. Existing farmer documents receive safe defaults when read. The admin farmer directory shows the status and allows retry for failed sends. A retry posts to the same n8n workflow with the same registration idempotency key. Do not add a second WhatsApp node/workflow for the same registration event.
