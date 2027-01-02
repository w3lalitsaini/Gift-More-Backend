import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';

interface SendEmailInput {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text?: string;
}

export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeSafeHttpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe fallback
  }
  return 'https://wa.me/918233277125';
}

export function isEmailProviderConfigured(): boolean {
  const hasSmtp = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
  const hasBrevo = Boolean(env.BREVO_API_KEY);
  return hasSmtp || hasBrevo;
}

function getNodemailerTransport() {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD) {
    return null;
  }

  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASSWORD,
    },
  });
}

export async function sendEmail(input: SendEmailInput): Promise<void> {
  if (!isEmailProviderConfigured()) {
    throw new AppError(
      'Email delivery service is not configured.',
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }

  const transport = getNodemailerTransport();
  if (transport) {
    await transport.sendMail({
      from: `"${env.SMTP_FROM_NAME}" <${env.SMTP_FROM_EMAIL}>`,
      to: input.toName ? `"${input.toName}" <${input.to}>` : input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
    return;
  }

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender: {
        name: env.SMTP_FROM_NAME,
        email: env.SMTP_FROM_EMAIL,
      },
      to: [
        {
          email: input.to,
          ...(input.toName ? { name: input.toName } : {}),
        },
      ],
      subject: input.subject,
      htmlContent: input.html,
      ...(input.text ? { textContent: input.text } : {}),
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errorBody.slice(0, 200)}`);
  }
}

function wrapEmailLayout(escapedTitle: string, bodyHtml: string): string {
  return `
    <div style="background:#FAF6F0;padding:24px;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#241D1A;">
      <div style="max-width:560px;margin:0 auto;background:#FFFDF9;border:1px solid #E6DDD0;border-radius:12px;padding:28px;">
        <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#9E4F5B;font-weight:600;">
          Gift &amp; more • Ranoli, Sikar
        </p>
        <h1 style="margin:0 0 16px;font-size:24px;color:#241D1A;">${escapedTitle}</h1>
        ${bodyHtml}
        <hr style="border:none;border-top:1px solid #E6DDD0;margin:24px 0 16px;" />
        <p style="margin:0;font-size:12px;color:#665851;">
          Nemji Market, Ranoli, Sikar, Rajasthan • WhatsApp: +91 8233277125
        </p>
      </div>
    </div>
  `;
}

export function buildOrderConfirmationEmailHtml(params: {
  customerName: string;
  orderNumber: string;
  totalAmount: number;
  items: Array<{ nameSnapshot: string; quantity: number; lineTotal: number }>;
  whatsappUrl: string;
}): string {
  const safeName = escapeHtml(params.customerName);
  const safeOrderNumber = escapeHtml(params.orderNumber);
  const safeWaUrl = escapeHtml(sanitizeSafeHttpUrl(params.whatsappUrl));

  const itemsHtml = params.items
    .map(
      (i) =>
        `<li style="margin:4px 0;">${escapeHtml(i.nameSnapshot)} &times; ${Number(i.quantity)} — <strong>Rs. ${Number(i.lineTotal)}</strong></li>`
    )
    .join('');

  return wrapEmailLayout(
    `Order Confirmed: ${safeOrderNumber}`,
    `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
        Hi ${safeName}, thank you for shopping with <strong>Gift &amp; more</strong>! Your Cash on Delivery order has been received.
      </p>
      <ul style="padding-left:18px;margin:0 0 16px;font-size:14px;">${itemsHtml}</ul>
      <p style="margin:0 0 16px;font-size:15px;">
        <strong>Total Payable on Delivery (COD): Rs. ${Number(params.totalAmount)}</strong>
      </p>
      <a href="${safeWaUrl}" style="display:inline-block;background:#3F6E4C;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;">
        Confirm on WhatsApp
      </a>
    `
  );
}

export async function sendOrderConfirmationEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  totalAmount: number;
  items: Array<{ nameSnapshot: string; quantity: number; lineTotal: number }>;
  whatsappUrl: string;
}): Promise<void> {
  const html = buildOrderConfirmationEmailHtml(params);
  await sendEmail({
    to: params.to,
    toName: params.customerName,
    subject: `Order ${params.orderNumber} Confirmed — Gift & more`,
    html,
  });
}

export async function sendOrderStatusEmail(params: {
  to: string;
  customerName: string;
  orderNumber: string;
  status: string;
  note?: string;
}): Promise<void> {
  const safeName = escapeHtml(params.customerName);
  const safeOrderNumber = escapeHtml(params.orderNumber);
  const safeStatus = escapeHtml(params.status.replace(/_/g, ' '));
  const safeNote = params.note ? escapeHtml(params.note) : '';

  const html = wrapEmailLayout(
    `Order Update: ${safeOrderNumber}`,
    `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
        Hi ${safeName}, your order <strong>${safeOrderNumber}</strong> status is now:
        <strong style="color:#9E4F5B;text-transform:uppercase;">${safeStatus}</strong>.
      </p>
      ${safeNote ? `<p style="margin:0 0 12px;font-size:14px;color:#665851;">Note: ${safeNote}</p>` : ''}
    `
  );

  await sendEmail({
    to: params.to,
    toName: params.customerName,
    subject: `Order ${params.orderNumber} is now ${params.status.replace(/_/g, ' ')}`,
    html,
  });
}

export async function sendAdminNewOrderEmail(params: {
  orderNumber: string;
  customerName: string;
  phone: string;
  totalAmount: number;
  city: string;
}): Promise<void> {
  const recipient = env.ADMIN_NOTIFICATION_EMAIL || env.ADMIN_SEED_EMAIL;
  if (!recipient) return;

  const safeOrderNumber = escapeHtml(params.orderNumber);
  const html = wrapEmailLayout(
    `New COD Order: ${safeOrderNumber}`,
    `
      <p style="margin:0 0 8px;font-size:14px;"><strong>Customer:</strong> ${escapeHtml(params.customerName)} (${escapeHtml(params.phone)})</p>
      <p style="margin:0 0 8px;font-size:14px;"><strong>City:</strong> ${escapeHtml(params.city)}</p>
      <p style="margin:0 0 8px;font-size:14px;"><strong>COD Total:</strong> Rs. ${Number(params.totalAmount)}</p>
    `
  );

  await sendEmail({
    to: recipient,
    subject: `[New COD Order] ${params.orderNumber} — Rs. ${params.totalAmount}`,
    html,
  });
}

export async function sendAdminNewCustomRequestEmail(params: {
  requestNumber: string;
  customerName: string;
  phone: string;
  giftType: string;
}): Promise<void> {
  const recipient = env.ADMIN_NOTIFICATION_EMAIL || env.ADMIN_SEED_EMAIL;
  if (!recipient) return;

  const safeRequestNumber = escapeHtml(params.requestNumber);
  const html = wrapEmailLayout(
    `New Custom Gift Request: ${safeRequestNumber}`,
    `
      <p style="margin:0 0 8px;font-size:14px;"><strong>Customer:</strong> ${escapeHtml(params.customerName)} (${escapeHtml(params.phone)})</p>
      <p style="margin:0 0 8px;font-size:14px;"><strong>Gift Type:</strong> ${escapeHtml(params.giftType)}</p>
    `
  );

  await sendEmail({
    to: recipient,
    subject: `[Custom Gift Request] ${params.requestNumber} — ${params.giftType}`,
    html,
  });
}

export async function sendAdminPasswordResetOtpEmail(params: {
  to: string;
  adminName: string;
  otp: string;
}): Promise<void> {
  const safeName = escapeHtml(params.adminName);
  const safeOtp = escapeHtml(params.otp);
  const html = wrapEmailLayout(
    'Admin Password Reset Code',
    `
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
        Hi ${safeName}, use the verification code below to reset your Gift &amp; more admin password. It expires in 15 minutes.
      </p>
      <p style="margin:16px 0;font-size:28px;font-weight:700;letter-spacing:0.2em;color:#9E4F5B;">
        ${safeOtp}
      </p>
      <p style="margin:0;font-size:12px;color:#665851;">
        If you did not request this reset, you can safely ignore this email.
      </p>
    `
  );

  await sendEmail({
    to: params.to,
    toName: params.adminName,
    subject: 'Gift & more Admin Password Reset Code',
    html,
    text: `Your Gift & more admin password reset code is: ${params.otp} (valid for 15 minutes).`,
  });
}
