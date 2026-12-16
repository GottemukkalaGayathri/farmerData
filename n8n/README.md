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

## FarmersData integration notes

The backend enqueues notifications in MongoDB only after public farmer registration commits. WhatsApp is submitted to the n8n production webhook and SMS is sent through the Fast2SMS API configuration. The notification collection tracks each delivery (`pending`, `sent`, or `failed`), attempts and a bounded provider error. Public registration succeeds even if a provider is unavailable; the backend worker retries pending jobs with exponential backoff. A unique farmer/channel index prevents duplicate jobs on request retries. The admin-only endpoints `GET /api/farmers/admin/:farmerId/notifications` and `POST /api/farmers/admin/:farmerId/notifications/:channel/retry` read status and queue a failed send again.

Add the following to `backend/.env` as appropriate:

```dotenv
N8N_FARMER_WEBHOOK_URL=https://your-n8n.example/webhook/farmer-registration
N8N_WEBHOOK_SECRET=<random shared secret, at least 24 characters>
FAST2SMS_API_KEY=<Fast2SMS API key>
FAST2SMS_SENDER_ID=<DLT approved sender ID>
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=<SMTP username>
SMTP_PASSWORD=<SMTP password>
SMTP_FROM=FarmersData <noreply@example.com>
NOTIFICATION_RETRY_INTERVAL_MS=60000
NOTIFICATION_MAX_ATTEMPTS=8
```

Leave FAST2SMS_API_KEY unset to disable SMS. For WhatsApp only, configure both n8n variables. Generate a unique secret and set the same value in n8n's Header Auth credential; the backend sends it as `X-Webhook-Secret`. Set `N8N_FARMER_WEBHOOK_URL` to the exact production webhook URL after activating the workflow. The registration language selection (`en` or `te`) is stored on the farmer and passed to the matching approved WhatsApp template. `farmer-registration-success-en` / `farmer-registration-success-te` names and `en_US` / `te` language codes in the import need to match the approved template names/codes configured in Meta.

SMS confirmations use the same five fields in English or Telugu. Fast2SMS credentials stay on the backend. Fast2SMS delivery status callbacks are not configured; the status indicates provider acceptance.

### Meta and Fast2SMS setup

1. Create/configure a Meta Business app, WhatsApp Business Account, and sender phone number. Add a permanent system-user access token with `whatsapp_business_messaging` permission to the n8n WhatsApp API credential; the Phone Number ID is distinct from the displayed number.
2. In WhatsApp Manager, create and obtain approval for two Utility templates. Use body variables in this order: farmer name, registered mobile, registration ID, village, district. Use the English and Telugu copy in the template section above and match the exact names and language codes in the workflow.
3. In n8n, import the workflow JSON, configure its Header Auth secret and WhatsApp credential, confirm its template names/language codes, and activate the workflow. Run a test registration with opted-in numbers. Check backend notification statuses, n8n executions, and Fast2SMS reports.
4. In Fast2SMS, create an API key, configure DLT entity/template and sender details as required for Indian transactional SMS, then set FAST2SMS_API_KEY and the approved sender ID in backend environment variables.
5. Deploy backend and frontend, configure secrets in the backend secret manager (never Vite variables), ensure backend can reach n8n, and configure public HTTPS callback URLs. Restart the backend after changing environment values. Do not send to farmers without the applicable messaging opt-in.



Email confirmations are queued for registrations with an email address, even when SMS/WhatsApp consent is not selected. Configure SMTP values in the backend environment; email uses the selected English/Telugu language and includes the registration ID, phone, village, and district. Email delivery has separate mail status and retry records. Use your mail provider's SMTP host, credentials, and verified sender address; do not put them in frontend variables.

