import { createHash } from 'node:crypto';
import { env } from '../config/env';
import { NotificationModel, type NotificationDocument } from '../models/notification.model';
import { FarmerModel } from '../models/farmer.model';
import nodemailer from 'nodemailer';
import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';

interface FarmerNotificationData {
  farmerId: string;
  name: string;
  phoneNumber: string;
  whatsappNumber?: string;
  village: string;
  district: string;
  language: 'en' | 'te';
  email?: string;
}

let workerStarted = false;
let workerBusy = false;

function e164Indian(number: string): string {
  const digits = number.replace(/\D/g, '');
  return digits.length === 10 ? `+91${digits}` : `+${digits}`;
}

export async function enqueueFarmerNotifications(farmer: FarmerNotificationData): Promise<void> {
  const records = [
    ...(env.N8N_FARMER_WEBHOOK_URL ? [{ channel: 'whatsapp' as const, recipient: e164Indian(farmer.whatsappNumber || farmer.phoneNumber) }] : []),
    ...(env.FAST2SMS_API_KEY ? [{ channel: 'sms' as const, recipient: e164Indian(farmer.phoneNumber) }] : []),
    ...(env.SMTP_HOST && farmer.email ? [{ channel: 'email' as const, recipient: farmer.email }] : []),
  ];
  await Promise.all(records.map(({ channel, recipient }) => {
    const notificationId = createHash('sha256').update(`${farmer.farmerId}:${channel}`).digest('hex');
    return NotificationModel.updateOne({ farmerId: farmer.farmerId, channel }, {
      $setOnInsert: { notificationId, farmerId: farmer.farmerId, channel, recipient, language: farmer.language, status: 'pending', attempts: 0, nextAttemptAt: new Date() },
    }, { upsert: true }).exec();
  }));
}

async function sendWhatsApp(job: NotificationDocument): Promise<string | undefined> {
  const farmer = await FarmerModel.findOne({ farmerId: job.farmerId }).lean().exec();
  if (!farmer || !env.N8N_FARMER_WEBHOOK_URL || !env.N8N_WEBHOOK_SECRET) throw new Error('WhatsApp notification configuration or farmer record is unavailable.');
  const response = await fetch(env.N8N_FARMER_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-webhook-secret': env.N8N_WEBHOOK_SECRET, 'idempotency-key': job.notificationId },
    body: JSON.stringify({ event: 'farmer.registration.completed', idempotencyKey: `farmer-registration:${farmer.farmerId}`, farmer: { farmerName: farmer.name, mobileNumber: job.recipient.replace(/\D/g, ''), registrationId: farmer.farmerId, village: farmer.address.village, district: farmer.address.districtName, language: job.language } }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`n8n webhook returned HTTP ${response.status}.`);
  const result = await response.json().catch(() => ({})) as { success?: boolean; providerMessageId?: string; error?: string };
  if (result.success === false) throw new Error(result.error || 'n8n reported WhatsApp send failure.');
  return result.providerMessageId ?? undefined;
}

function xmlEscape(value: string): string { return value.replace(/[<>&"']/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[char]!); }

async function sendSms(job: NotificationDocument): Promise<string | undefined> {
  if (!env.FAST2SMS_API_KEY) throw new Error('Fast2SMS configuration is unavailable.');
  const farmer = await FarmerModel.findOne({ farmerId: job.farmerId }).lean().exec();
  if (!farmer) throw new Error('Farmer record is unavailable.');
  const message = job.language === 'te'
    ? `నమస్కారం ${farmer.name}, మీ రైతు నమోదు విజయవంతమైంది. రిజిస్ట్రేషన్ ఐడి: ${farmer.farmerId}. గ్రామం: ${farmer.address.village}. జిల్లా: ${farmer.address.districtName}. మాతో నమోదు చేసుకున్నందుకు ధన్యవాదాలు!`
    : `Hello ${farmer.name}, your farmer registration is complete. Registration ID: ${farmer.farmerId}. Village: ${farmer.address.village}. District: ${farmer.address.districtName}. Thank you!`;
  const response = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: { authorization: env.FAST2SMS_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ route: 'dlt', sender_id: env.FAST2SMS_SENDER_ID, message, variables_values: `${farmer.name}|${job.recipient.replace(/^\+/, '')}|${farmer.farmerId}|${farmer.address.village}|${farmer.address.districtName}`, flash: 0, numbers: job.recipient.replace(/^\+91/, '') }),
    signal: AbortSignal.timeout(12_000),
  });
  const result = await response.json() as { return?: boolean; message?: string; request_id?: string };
  if (!response.ok || result.return === false) throw new Error(`Fast2SMS returned HTTP ${response.status}: ${result.message || 'message send failed'}`);
  return result.request_id;
}

async function sendEmail(job: NotificationDocument): Promise<string | undefined> {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD || !env.SMTP_FROM) throw new Error('SMTP email configuration is unavailable.');
  const farmer = await FarmerModel.findOne({ farmerId: job.farmerId }).lean().exec();
  if (!farmer?.email) throw new Error('Farmer email address is unavailable.');
  const details = job.language === 'te'
    ? { greeting: `నమస్కారం ${farmer.name},`, title: 'రైతు నమోదు విజయవంతమైంది', intro: 'మీ నమోదు విజయవంతంగా పూర్తయింది. EC Poultry Farm Equipment పై మీ ఆసక్తికి ధన్యవాదాలు. నాణ్యమైన పౌల్ట్రీ పరికరాలు మరియు పరిష్కారాలతో మీకు సహకరించడానికి మేము సిద్ధంగా ఉన్నాము.', explore: 'మా పౌల్ట్రీ పరికరాలను పరిశీలించండి', support: 'ఉత్పత్తుల సమాచారం, ధరలు లేదా ఇతర ప్రశ్నలకు మా బృందం సహాయం చేస్తుంది.', thanks: 'EC Poultry Farm Equipment ను ఎంచుకున్నందుకు ధన్యవాదాలు!', signoff: 'శుభాకాంక్షలతో, Team EC Poultry Farm Equipment', tagline: 'పౌల్ట్రీ వ్యవసాయ పరిష్కారాల్లో మీ నమ్మకమైన భాగస్వామి', reg: 'రిజిస్ట్రేషన్ ఐడి', mobile: 'మొబైల్ నంబర్', village: 'గ్రామం', district: 'జిల్లా' }
    : { greeting: `Dear ${farmer.name},`, title: 'Your farmer registration is confirmed', intro: 'Greetings from EC Poultry Farm Equipment! We are delighted to confirm that your registration has been completed successfully. Thank you for your interest and trust. We look forward to supporting you with quality poultry farming equipment and solutions.', explore: 'Explore our poultry farming equipment', support: 'Our team will be pleased to assist with product information, pricing, and any enquiries.', thanks: 'Thank you for choosing EC Poultry Farm Equipment!', signoff: 'Best regards, Team EC Poultry Farm Equipment', tagline: 'Your trusted partner in poultry farming solutions', reg: 'Registration ID', mobile: 'Registered mobile number', village: 'Village', district: 'District' };
  const subject = job.language === 'te' ? 'EC Poultry Farm Equipment — నమోదు విజయవంతమైంది' : 'Registration confirmed | EC Poultry Farm Equipment';
  const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
  const candidates = [
    resolve(process.cwd(), 'frontend', 'public', 'images', 'invitations.png'),
    resolve(process.cwd(), '..', 'frontend', 'public', 'images', 'invitations.png'),
    resolve(__dirname, '..', '..', '..', '..', 'frontend', 'public', 'images', 'invitations.png'),
  ];
  let imagePath = candidates[0];
  for (const candidate of candidates) {
    try { await access(candidate); imagePath = candidate; break; } catch { /* Try next known project location. */ }
  }
  const invitation = await readFile(imagePath);
  const text = `${details.greeting}\n\n${details.intro}\n\n${details.explore}\nPlease see the attached invitation showcasing our poultry farming equipment.\n\n${details.support}\n\n${details.thanks}\n\n${details.reg}: ${farmer.farmerId}\n${details.mobile}: ${farmer.phoneNumber}\n${details.village}: ${farmer.address.village}\n${details.district}: ${farmer.address.districtName}\n\n${details.signoff}\n${details.tagline}`;
  const html = `<!doctype html><html><body style="margin:0;background:#f2f5f3;font-family:Arial,Helvetica,sans-serif;color:#26352d"><div style="max-width:640px;margin:28px auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 8px 28px rgba(25,60,40,.10)"><div style="background:#145b3a;padding:25px 32px;color:#fff"><div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#c7e5d3">EC Poultry Farm Equipment</div><h1 style="font-size:25px;margin:12px 0 0">${safe(details.title)}</h1></div><div style="padding:30px 32px"><p style="font-size:17px;font-weight:600">${safe(details.greeting)}</p><p style="line-height:1.7">${safe(details.intro)}</p><div style="background:#f0f7f2;border-left:4px solid #d7a743;border-radius:5px;padding:17px 20px;margin:24px 0"><strong style="color:#145b3a">${safe(details.reg)}:</strong> ${safe(farmer.farmerId)}<br><strong style="color:#145b3a">${safe(details.mobile)}:</strong> ${safe(farmer.phoneNumber)}<br><strong style="color:#145b3a">${safe(details.village)}:</strong> ${safe(farmer.address.village)}<br><strong style="color:#145b3a">${safe(details.district)}:</strong> ${safe(farmer.address.districtName)}</div><h2 style="font-size:18px;color:#145b3a">${safe(details.explore)}</h2><p style="line-height:1.7">${safe(details.support)} Please find our equipment invitation attached for your reference.</p><p style="line-height:1.7;font-weight:600">${safe(details.thanks)}</p><p style="margin-top:28px;line-height:1.6">${safe(details.signoff)}<br><em style="color:#68776d">${safe(details.tagline)}</em></p></div><div style="background:#e8efe9;padding:14px 32px;text-align:center;color:#607166;font-size:12px">EC Poultry Farm Equipment · Supporting better poultry farming</div></div></body></html>`;
  const transporter = nodemailer.createTransport({ host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_SECURE === 'true', auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }, connectionTimeout: 12_000, greetingTimeout: 12_000, socketTimeout: 12_000 });
  const result = await transporter.sendMail({ from: env.SMTP_FROM, to: job.recipient, subject, text, html, attachments: [{ filename: 'EC-Poultry-Farm-Equipment-Invitation.png', content: invitation, contentType: 'image/png', cid: 'equipment-invitation' }] });
  return result.messageId;
}

async function deliver(job: NotificationDocument): Promise<void> {
  try {
    const providerMessageId = job.channel === 'whatsapp' ? await sendWhatsApp(job) : job.channel === 'sms' ? await sendSms(job) : await sendEmail(job);
    await NotificationModel.updateOne({ _id: job._id, status: 'pending' }, { $set: { status: 'sent', sentAt: new Date(), ...(providerMessageId ? { providerMessageId } : {}), lastError: undefined } }).exec();
    console.info(`Farmer ${job.channel} notification sent (${job.notificationId}).`);
  } catch (error) {
    const attempts = job.attempts + 1;
    const status = attempts >= env.NOTIFICATION_MAX_ATTEMPTS ? 'failed' : 'pending';
    const delay = Math.min(60 * 60_000, 30_000 * (2 ** Math.min(attempts - 1, 7)));
    const message = error instanceof Error ? error.message.slice(0, 500) : 'Unknown provider error';
    await NotificationModel.updateOne({ _id: job._id, status: 'pending' }, { $set: { status, attempts, lastError: message, nextAttemptAt: new Date(Date.now() + delay) } }).exec();
    console.error(`Farmer ${job.channel} notification ${status} (${job.notificationId}): ${message}`);
  }
}

async function processJobs(): Promise<void> {
  if (workerBusy) return;
  workerBusy = true;
  try {
    const jobs = await NotificationModel.find({ status: 'pending', nextAttemptAt: { $lte: new Date() } }).sort({ createdAt: 1 }).limit(10).exec();
    for (const job of jobs) {
      const locked = await NotificationModel.updateOne({ _id: job._id, status: 'pending', attempts: job.attempts, nextAttemptAt: { $lte: new Date() } }, { $inc: { attempts: 0 }, $set: { nextAttemptAt: new Date(Date.now() + 5 * 60_000) } }).exec();
      if (locked.modifiedCount) await deliver(job);
    }
  } catch (error) {
    console.error('Notification queue processing failed:', error instanceof Error ? error.message : error);
  } finally { workerBusy = false; }
}

export function startNotificationWorker(): void {
  if (!workerStarted) {
    workerStarted = true;
    setInterval(() => void processJobs(), env.NOTIFICATION_RETRY_INTERVAL_MS).unref();
  }
  void processJobs();
}

