import type { DatabaseSync } from 'node:sqlite';
import { getDb } from './db.ts';

export type EmailProviderId =
  | 'resend'
  | 'sendgrid'
  | 'brevo'
  | 'postmark'
  | 'webhook'
  | 'local_outbox';

export type OrderEmailEventType =
  | 'order_confirmation'
  | 'shipping_update'
  | 'delivery_status';

export interface EmailServiceStatus {
  provider: EmailProviderId;
  label: string;
  configured: boolean;
  fromEmail: string;
}

export interface OrderEmailItemData {
  product_name: string;
  sku?: string;
  variant_label?: string;
  quantity: number;
  line_total: number;
}

export interface OrderEmailOrderData {
  id: number;
  order_number: string;
  recipient: string;
  phone?: string;
  address_json?: string;
  subtotal?: number;
  shipping?: number;
  total: number;
  payment_method?: string;
  payment_gateway?: string;
  payment_status?: string;
  fulfilment_status: string;
  delivery_partner?: string;
  tracking_number?: string;
  tracking_url?: string;
  shipment_status?: string;
  estimated_delivery?: string;
  payment_reference_id?: string;
  payment_method_detail?: string;
}

export interface EmailSendResult {
  sent: boolean;
  provider: EmailProviderId;
  status: 'sent' | 'local_outbox' | 'failed';
  messageId: string;
  logId: number | null;
  error?: string;
}

const PROVIDER_LABELS: Record<EmailProviderId, string> = {
  resend: 'Resend',
  sendgrid: 'SendGrid',
  brevo: 'Brevo',
  postmark: 'Postmark',
  webhook: 'Email Webhook Relay',
  local_outbox: 'Local Outbox (Dev)',
};

const COURIER_LABELS: Record<string, string> = {
  manual: 'Store Dispatch',
  shiprocket: 'Shiprocket',
  delhivery: 'Delhivery',
  bluedart: 'Blue Dart',
  indiapost: 'India Post',
};

const SHIPMENT_LABELS: Record<string, string> = {
  label_created: 'Shipping label created',
  picked_up: 'Picked up by courier',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
};

const PAYMENT_LABELS: Record<string, string> = {
  cod: 'Cash on Delivery (COD)',
  cod_only: 'Cash on Delivery (COD)',
  razorpay: 'Razorpay',
  stripe: 'Stripe',
  cashfree: 'Cashfree Payments',
  upi_manual: 'Direct UPI',
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpsUrl(raw: unknown): string {
  try {
    const u = new URL(String(raw || '').trim());
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function formatInr(amount: unknown): string {
  const num = Number(amount);
  return Number.isFinite(num) ? `₹${num.toLocaleString('en-IN')}` : '₹0';
}

function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 190 && !/[\r\n]/.test(email);
}

function parseSender(rawFrom: string): { name: string; email: string; formatted: string } {
  const cleaned = rawFrom.replace(/[\r\n]/g, '').trim();
  const angleMatch = cleaned.match(/^(.+?)\s*<([^<>]+)>$/);
  if (angleMatch && isValidEmailAddress(angleMatch[2].trim())) {
    const name = angleMatch[1].trim().replace(/^["']|["']$/g, '') || '24 Karat Metals';
    const email = angleMatch[2].trim();
    return { name, email, formatted: `${name} <${email}>` };
  }
  if (isValidEmailAddress(cleaned)) {
    return { name: '24 Karat Metals', email: cleaned, formatted: `24 Karat Metals <${cleaned}>` };
  }
  return {
    name: '24 Karat Metals',
    email: 'orders@24karatmetals.com',
    formatted: '24 Karat Metals <orders@24karatmetals.com>',
  };
}

export function getEmailServiceConfig() {
  const explicit = String(process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();
  const sendgridKey = String(process.env.SENDGRID_API_KEY || '').trim();
  const brevoKey = String(process.env.BREVO_API_KEY || '').trim();
  const postmarkToken = String(process.env.POSTMARK_SERVER_TOKEN || '').trim();
  const webhookUrlRaw = String(process.env.EMAIL_WEBHOOK_URL || '').trim();
  const webhookSecret = String(process.env.EMAIL_WEBHOOK_SECRET || '').trim();
  const appEnv = (process.env.APP_ENV || 'local').toLowerCase();

  let webhookUrl = '';
  try {
    if (webhookUrlRaw) {
      const parsed = new URL(webhookUrlRaw);
      const isLocalLoopback =
        appEnv === 'local' &&
        parsed.protocol === 'http:' &&
        (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
      if (parsed.protocol === 'https:' || isLocalLoopback) {
        webhookUrl = parsed.toString();
      }
    }
  } catch {
    webhookUrl = '';
  }

  let provider: EmailProviderId = 'local_outbox';
  if (explicit === 'resend' && resendKey) provider = 'resend';
  else if (explicit === 'sendgrid' && sendgridKey) provider = 'sendgrid';
  else if (explicit === 'brevo' && brevoKey) provider = 'brevo';
  else if (explicit === 'postmark' && postmarkToken) provider = 'postmark';
  else if (explicit === 'webhook' && webhookUrl) provider = 'webhook';
  else if (!explicit) {
    if (resendKey) provider = 'resend';
    else if (sendgridKey) provider = 'sendgrid';
    else if (brevoKey) provider = 'brevo';
    else if (postmarkToken) provider = 'postmark';
    else if (webhookUrl) provider = 'webhook';
  }

  const sender = parseSender(String(process.env.EMAIL_FROM || ''));
  const replyToRaw = String(process.env.EMAIL_REPLY_TO || '').trim();
  const replyTo = isValidEmailAddress(replyToRaw) ? replyToRaw : sender.email;
  const rawAppUrl = String(process.env.APP_URL || '').trim();
  const appUrl = (
    rawAppUrl && rawAppUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(rawAppUrl)
      ? rawAppUrl
      : 'http://localhost:3000'
  ).replace(/\/+$/, '');

  return {
    appEnv,
    provider,
    label: PROVIDER_LABELS[provider],
    configured: provider !== 'local_outbox',
    sender,
    replyTo,
    appUrl,
    resendKey,
    sendgridKey,
    brevoKey,
    postmarkToken,
    webhookUrl,
    webhookSecret,
  };
}

export function getEmailServiceStatus(): EmailServiceStatus {
  const cfg = getEmailServiceConfig();
  return {
    provider: cfg.provider,
    label: cfg.label,
    configured: cfg.configured,
    fromEmail: cfg.sender.email,
  };
}

function recordDevOutbox(db: DatabaseSync, to: string, subject: string, body: string): void {
  try {
    db.prepare('INSERT INTO dev_outbox (recipient_email, subject, body) VALUES (?, ?, ?)').run(
      to,
      subject,
      body
    );
  } catch {
    // Non-fatal in local preview
  }
}

function recordEmailLog(
  db: DatabaseSync,
  entry: {
    orderId: number | null;
    eventType: string;
    recipientEmail: string;
    subject: string;
    provider: EmailProviderId;
    providerMessageId: string;
    status: 'sent' | 'local_outbox' | 'failed';
    errorMessage: string;
  }
): number | null {
  try {
    const res = db
      .prepare(
        `INSERT INTO email_logs (order_id, event_type, recipient_email, subject, provider, provider_message_id, status, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.orderId,
        entry.eventType,
        entry.recipientEmail,
        entry.subject,
        entry.provider,
        entry.providerMessageId,
        entry.status,
        entry.errorMessage.slice(0, 500)
      );
    return Number(res.lastInsertRowid) || null;
  } catch {
    return null;
  }
}

export async function sendEmailWithProvider(params: {
  db?: DatabaseSync;
  to: string;
  subject: string;
  text: string;
  html?: string;
  orderId?: number | null;
  eventType?: string;
}): Promise<EmailSendResult> {
  const db = params.db || getDb();
  const to = String(params.to || '').trim().toLowerCase();
  const subject = String(params.subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  const text = String(params.text || '').trim();
  const html = params.html ? String(params.html) : undefined;
  const orderId = params.orderId && Number.isInteger(params.orderId) ? params.orderId : null;
  const eventType = String(params.eventType || 'transactional').slice(0, 60);

  if (!isValidEmailAddress(to) || !subject || !text) {
    return {
      sent: false,
      provider: 'local_outbox',
      status: 'failed',
      messageId: '',
      logId: null,
      error: 'Invalid email recipient, subject, or content.',
    };
  }

  const cfg = getEmailServiceConfig();

  if (cfg.appEnv === 'local') {
    recordDevOutbox(db, to, subject, text);
  }

  if (cfg.provider === 'local_outbox') {
    const logId = recordEmailLog(db, {
      orderId,
      eventType,
      recipientEmail: to,
      subject,
      provider: 'local_outbox',
      providerMessageId: '',
      status: 'local_outbox',
      errorMessage: '',
    });
    return {
      sent: cfg.appEnv === 'local',
      provider: 'local_outbox',
      status: 'local_outbox',
      messageId: '',
      logId,
    };
  }

  try {
    let messageId = '';
    let res: globalThis.Response;

    if (cfg.provider === 'resend') {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: cfg.sender.formatted,
          to: [to],
          reply_to: cfg.replyTo,
          subject,
          text,
          ...(html ? { html } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
      if (!res.ok) {
        throw new Error(json?.message || `Resend returned HTTP ${res.status}`);
      }
      messageId = String(json?.id || '');
    } else if (cfg.provider === 'sendgrid') {
      res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.sendgridKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: cfg.sender.email, name: cfg.sender.name },
          reply_to: { email: cfg.replyTo },
          subject,
          content: [
            { type: 'text/plain', value: text },
            ...(html ? [{ type: 'text/html', value: html }] : []),
          ],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(errBody.slice(0, 200) || `SendGrid returned HTTP ${res.status}`);
      }
      messageId = String(res.headers.get('x-message-id') || '');
    } else if (cfg.provider === 'brevo') {
      res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': cfg.brevoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: cfg.sender.name, email: cfg.sender.email },
          to: [{ email: to }],
          replyTo: { email: cfg.replyTo },
          subject,
          textContent: text,
          ...(html ? { htmlContent: html } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json().catch(() => null)) as { messageId?: string; message?: string } | null;
      if (!res.ok) {
        throw new Error(json?.message || `Brevo returned HTTP ${res.status}`);
      }
      messageId = String(json?.messageId || '');
    } else if (cfg.provider === 'postmark') {
      res = await fetch('https://api.postmarkapp.com/email', {
        method: 'POST',
        headers: {
          'X-Postmark-Server-Token': cfg.postmarkToken,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          From: cfg.sender.formatted,
          To: to,
          ReplyTo: cfg.replyTo,
          Subject: subject,
          TextBody: text,
          ...(html ? { HtmlBody: html } : {}),
          MessageStream: 'outbound',
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json().catch(() => null)) as { MessageID?: string; Message?: string } | null;
      if (!res.ok) {
        throw new Error(json?.Message || `Postmark returned HTTP ${res.status}`);
      }
      messageId = String(json?.MessageID || '');
    } else {
      res = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cfg.webhookSecret ? { Authorization: `Bearer ${cfg.webhookSecret}` } : {}),
        },
        body: JSON.stringify({
          eventType,
          orderId,
          from: cfg.sender.formatted,
          replyTo: cfg.replyTo,
          to,
          subject,
          text,
          ...(html ? { html } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json().catch(() => null)) as { id?: string; messageId?: string } | null;
      if (!res.ok) {
        throw new Error(`Email webhook returned HTTP ${res.status}`);
      }
      messageId = String(json?.id || json?.messageId || '');
    }

    const logId = recordEmailLog(db, {
      orderId,
      eventType,
      recipientEmail: to,
      subject,
      provider: cfg.provider,
      providerMessageId: messageId,
      status: 'sent',
      errorMessage: '',
    });

    return {
      sent: true,
      provider: cfg.provider,
      status: 'sent',
      messageId,
      logId,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Email provider request failed';
    const logId = recordEmailLog(db, {
      orderId,
      eventType,
      recipientEmail: to,
      subject,
      provider: cfg.provider,
      providerMessageId: '',
      status: 'failed',
      errorMessage,
    });
    return {
      sent: false,
      provider: cfg.provider,
      status: 'failed',
      messageId: '',
      logId,
      error: errorMessage,
    };
  }
}

export function buildOrderNotificationContent(params: {
  eventType: OrderEmailEventType;
  order: OrderEmailOrderData;
  items?: OrderEmailItemData[];
  recipientEmail?: string;
  appUrl?: string;
}): { subject: string; text: string; html: string } {
  const { eventType, order, items = [] } = params;
  const appUrl = (params.appUrl || getEmailServiceConfig().appUrl).replace(/\/+$/, '');
  const cleanRecipientEmail = String(params.recipientEmail || '').trim().toLowerCase();
  const ordersPageUrl = `${appUrl}/account/orders`;
  const trackOrderUrl =
    `${appUrl}/track-order?order=${encodeURIComponent(order.order_number)}` +
    (cleanRecipientEmail ? `&email=${encodeURIComponent(cleanRecipientEmail)}` : '');
  const courierName = COURIER_LABELS[String(order.delivery_partner || '')] || order.delivery_partner || 'Store Dispatch';
  const paymentName =
    PAYMENT_LABELS[String(order.payment_gateway || order.payment_method || '')] ||
    order.payment_method ||
    'Cash on Delivery';
  const paymentDetail = String(order.payment_method_detail || '').trim();
  const paymentRef = String(order.payment_reference_id || '').trim();
  const paymentStatus = String(order.payment_status || 'pending').toUpperCase();
  const paymentDisplay = paymentDetail
    ? `${paymentName} · ${paymentDetail.toUpperCase()} (${paymentStatus})`
    : `${paymentName} (${paymentStatus})`;
  const trackingNo = String(order.tracking_number || '').trim();
  const trackingHref = safeHttpsUrl(order.tracking_url);
  const etaText =
    order.fulfilment_status === 'delivered'
      ? 'Delivered'
      : order.fulfilment_status === 'cancelled'
        ? 'Cancelled'
        : String(order.estimated_delivery || '').trim() || '3–6 business days';
  const shipLabel =
    SHIPMENT_LABELS[String(order.shipment_status || '')] ||
    (order.fulfilment_status === 'delivered'
      ? 'Delivered'
      : order.fulfilment_status === 'shipped'
        ? 'Shipped & in transit'
        : order.fulfilment_status === 'cancelled'
          ? 'Cancelled'
          : order.fulfilment_status === 'processing'
            ? 'Preparing for dispatch'
            : order.fulfilment_status === 'confirmed'
              ? 'Order confirmed · Queued for dispatch'
              : 'Order placed');

  let addressSummary = '';
  if (order.address_json) {
    try {
      const a = JSON.parse(order.address_json) as {
        line1?: string;
        city?: string;
        state?: string;
        postal_code?: string;
      };
      addressSummary = [a.line1, a.city, a.state, a.postal_code].filter(Boolean).join(', ');
    } catch {
      addressSummary = '';
    }
  }

  let subject = `24 Karat Metals — Order ${order.order_number} update`;
  let headline = `Update for order ${order.order_number}`;
  let lead = `Here is the latest update on your order with 24 Karat Metals.`;

  if (eventType === 'order_confirmation') {
    const isPaid = String(order.payment_status || '').toLowerCase() === 'paid';
    subject = isPaid
      ? `24 Karat Metals — Order ${order.order_number} Confirmed & Payment Receipt`
      : `24 Karat Metals — Order ${order.order_number} Confirmed`;
    headline = isPaid
      ? 'Payment Confirmed — Your Order is Being Prepared'
      : 'Thank You! Your Order Has Been Confirmed';
    lead = isPaid
      ? `We have verified your ${paymentName} payment of ${formatInr(order.total)}. Your order is confirmed for dispatch via ${courierName}, and your live order tracking details are included below.`
      : `We have confirmed your order for ${formatInr(order.total)} (${paymentName}). Your live order tracking details are included below.`;
  } else if (eventType === 'shipping_update') {
    subject = trackingNo
      ? `24 Karat Metals — Shipping update for ${order.order_number} (${shipLabel})`
      : `24 Karat Metals — Order ${order.order_number} status: ${shipLabel}`;
    headline = `Shipping Update: ${shipLabel}`;
    lead = trackingNo
      ? `Your order ${order.order_number} is moving with ${courierName} under tracking number ${trackingNo}.`
      : `Your order ${order.order_number} is now in "${shipLabel}" status with ${courierName}.`;
  } else if (eventType === 'delivery_status') {
    const isCancelled = order.fulfilment_status === 'cancelled';
    subject = isCancelled
      ? `24 Karat Metals — Order ${order.order_number} cancelled`
      : `24 Karat Metals — Order ${order.order_number} has been delivered`;
    headline = isCancelled ? 'Your order has been cancelled' : 'Your order has been delivered';
    lead = isCancelled
      ? `Order ${order.order_number} (${formatInr(order.total)}) has been cancelled and any reserved inventory has been released.`
      : `Your handcrafted 24 Karat Metals order ${order.order_number} has been delivered by ${courierName}. Thank you for shopping with us!`;
  }

  const itemLinesText = items.length
    ? '\nItems Ordered:\n' +
      items
        .map(
          (item) =>
            `- ${item.product_name}${item.variant_label ? ` (${item.variant_label})` : ''} x${item.quantity} — ${formatInr(item.line_total)}`
        )
        .join('\n')
    : '';

  const textParts = [
    `Hello ${order.recipient},`,
    '',
    headline,
    lead,
    '',
    'ORDER SUMMARY',
    `Order Number: ${order.order_number}`,
    `Order Total: ${formatInr(order.total)}`,
    `Payment: ${paymentDisplay}`,
    ...(paymentRef ? [`Payment Reference ID: ${paymentRef}`] : []),
    '',
    'ORDER TRACKING DETAILS',
    `Order Tracking ID: ${order.order_number}`,
    `Current Milestone: ${shipLabel}`,
    `Courier Partner: ${courierName}`,
    `Tracking / AWB Number: ${trackingNo || 'Assigned once parcel is handed over to courier'}`,
    `Estimated Delivery: ${etaText}`,
    `Track Your Order Live: ${trackOrderUrl}`,
    ...(trackingHref ? [`Courier Tracking Portal: ${trackingHref}`] : []),
    ...(addressSummary ? ['', `Delivery Address: ${addressSummary}`] : []),
    ...(itemLinesText ? [itemLinesText] : []),
    '',
    `Order History: ${ordersPageUrl}`,
    '',
    '24 Karat Metals',
  ];

  const itemsHtml = items.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:16px 0;border-top:1px solid #e4e7e2;">
        ${items
          .map(
            (item) => `<tr>
              <td style="padding:10px 0;border-bottom:1px solid #edf0ec;font-size:13px;color:#202820;">
                <strong>${escapeHtml(item.product_name)}</strong>${
                  item.variant_label
                    ? `<div style="font-size:12px;color:#626e66;">${escapeHtml(item.variant_label)}</div>`
                    : ''
                }
                <div style="font-size:12px;color:#626e66;">Qty: ${Number(item.quantity)}</div>
              </td>
              <td align="right" style="padding:10px 0;border-bottom:1px solid #edf0ec;font-size:13px;font-weight:700;color:#173d35;white-space:nowrap;">
                ${escapeHtml(formatInr(item.line_total))}
              </td>
            </tr>`
          )
          .join('')}
      </table>`
    : '';

  const primaryCtaUrl = trackingHref && eventType === 'shipping_update' ? trackingHref : trackOrderUrl;
  const primaryCtaLabel =
    trackingHref && eventType === 'shipping_update' ? 'Track Live Shipment' : 'Track Your Order Live';

  const html = `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f5f4ef;font-family:'DM Sans',Arial,sans-serif;color:#202820;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #dfe5e0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#173d35;padding:20px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:.14em;color:#e8d3a7;font-weight:700;">24 KARAT METALS</div>
        <h1 style="margin:6px 0 0;font-size:21px;line-height:1.3;font-weight:700;color:#ffffff;">${escapeHtml(headline)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Hello ${escapeHtml(order.recipient)},</p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#3d4941;">${escapeHtml(lead)}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8f9f7;border:1px solid #e4e9e4;border-radius:8px;padding:14px;font-size:13px;">
          <tr><td colspan="2" style="padding:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#4f5c54;">Order &amp; Payment Summary</td></tr>
          <tr><td style="padding:4px 0;color:#5f6860;">Order Number</td><td align="right" style="padding:4px 0;font-weight:700;">${escapeHtml(order.order_number)}</td></tr>
          <tr><td style="padding:4px 0;color:#5f6860;">Total</td><td align="right" style="padding:4px 0;font-weight:700;">${escapeHtml(formatInr(order.total))}</td></tr>
          <tr><td style="padding:4px 0;color:#5f6860;">Payment</td><td align="right" style="padding:4px 0;">${escapeHtml(paymentDisplay)}</td></tr>
          ${paymentRef ? `<tr><td style="padding:4px 0;color:#5f6860;">Payment Reference</td><td align="right" style="padding:4px 0;font-weight:600;">${escapeHtml(paymentRef)}</td></tr>` : ''}
        </table>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px;background:#f4f8f5;border:1px solid #cfe0d5;border-radius:8px;padding:14px;font-size:13px;">
          <tr><td colspan="2" style="padding:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#173d35;">Order Tracking Details</td></tr>
          <tr><td style="padding:4px 0;color:#526158;">Tracking ID</td><td align="right" style="padding:4px 0;font-weight:700;color:#173d35;">${escapeHtml(order.order_number)}</td></tr>
          <tr><td style="padding:4px 0;color:#526158;">Shipment Status</td><td align="right" style="padding:4px 0;font-weight:700;color:#173d35;">${escapeHtml(shipLabel)}</td></tr>
          <tr><td style="padding:4px 0;color:#526158;">Courier Partner</td><td align="right" style="padding:4px 0;">${escapeHtml(courierName)}</td></tr>
          <tr><td style="padding:4px 0;color:#526158;">Tracking / AWB</td><td align="right" style="padding:4px 0;font-weight:600;">${escapeHtml(trackingNo || 'Assigned upon dispatch')}</td></tr>
          <tr><td style="padding:4px 0;color:#526158;">Estimated Delivery</td><td align="right" style="padding:4px 0;">${escapeHtml(etaText)}</td></tr>
          <tr><td style="padding:6px 0 0;color:#526158;">Live Tracking Link</td><td align="right" style="padding:6px 0 0;"><a href="${escapeHtml(trackOrderUrl)}" style="color:#173d35;font-weight:700;text-decoration:underline;">Open Tracking Timeline</a></td></tr>
        </table>
        ${itemsHtml}
        ${addressSummary ? `<p style="margin:12px 0 0;font-size:12.5px;color:#5f6860;"><strong>Delivery Address:</strong> ${escapeHtml(addressSummary)}</p>` : ''}
        <div style="margin-top:22px;">
          <a href="${escapeHtml(primaryCtaUrl)}" style="display:inline-block;padding:12px 20px;background:#173d35;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:700;">${escapeHtml(primaryCtaLabel)} →</a>
          <a href="${escapeHtml(ordersPageUrl)}" style="display:inline-block;margin-left:10px;padding:12px 16px;border:1px solid #cbd5ce;color:#173d35;text-decoration:none;border-radius:8px;font-size:13px;font-weight:700;">View Order History</a>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f8f6f0;border-top:1px solid #e4e7e2;font-size:11.5px;color:#6a726b;">
        Sent to ${cleanRecipientEmail ? escapeHtml(cleanRecipientEmail) : 'your account email'} · Order ${escapeHtml(order.order_number)} · 24 Karat Metals
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text: textParts.join('\n'), html };
}

export function hasOrderConfirmationEmailSent(db: DatabaseSync, orderId: number): boolean {
  try {
    const row = db
      .prepare(
        `SELECT id FROM email_logs
         WHERE order_id = ?
           AND event_type = 'order_confirmation'
           AND status IN ('sent', 'local_outbox')
         LIMIT 1`
      )
      .get(orderId);
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function sendOrderNotificationEmail(params: {
  db: DatabaseSync;
  orderId: number;
  eventType: OrderEmailEventType;
  recipientEmail?: string;
  appUrl?: string;
}): Promise<EmailSendResult> {
  const { db, orderId, eventType } = params;
  const row = db
    .prepare(
      `SELECT o.*, u.email AS user_email
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`
    )
    .get(orderId) as (OrderEmailOrderData & { user_email: string }) | undefined;

  if (!row) {
    return {
      sent: false,
      provider: 'local_outbox',
      status: 'failed',
      messageId: '',
      logId: null,
      error: 'Order not found.',
    };
  }

  // Always prefer the authenticated sign-in email stored on the user's account
  const signInEmail = String(row.user_email || params.recipientEmail || '').trim().toLowerCase();
  const items = db
    .prepare('SELECT product_name, sku, variant_label, quantity, line_total FROM order_items WHERE order_id = ?')
    .all(orderId) as unknown as OrderEmailItemData[];

  const latestPayment = db
    .prepare(
      `SELECT gateway_payment_id, method_detail
       FROM payments
       WHERE order_id = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(orderId) as { gateway_payment_id?: string; method_detail?: string } | undefined;

  let estimatedDelivery = '';
  try {
    const settingsRow = db
      .prepare('SELECT integrations_json FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string } | undefined;
    if (settingsRow?.integrations_json) {
      const parsed = JSON.parse(settingsRow.integrations_json) as { estimated_delivery_text?: string };
      estimatedDelivery = String(parsed.estimated_delivery_text || '').trim();
    }
  } catch {
    estimatedDelivery = '';
  }

  const content = buildOrderNotificationContent({
    eventType,
    order: {
      ...row,
      estimated_delivery: estimatedDelivery,
      payment_reference_id: latestPayment?.gateway_payment_id || '',
      payment_method_detail: latestPayment?.method_detail || '',
    },
    items,
    recipientEmail: signInEmail,
    appUrl: params.appUrl,
  });

  return sendEmailWithProvider({
    db,
    to: signInEmail,
    subject: content.subject,
    text: content.text,
    html: content.html,
    orderId,
    eventType,
  });
}

export const VALID_NOTIFY_EVENT_KEYS = [
  'picked_up',
  'in_transit',
  'out_for_delivery',
  'delivered',
] as const;

export type NotifyEventKey = (typeof VALID_NOTIFY_EVENT_KEYS)[number];

const VALID_NOTIFY_EVENT_SET = new Set<string>(VALID_NOTIFY_EVENT_KEYS);

const NOTIFY_MILESTONE_TITLES: Record<NotifyEventKey, string> = {
  picked_up: 'Picked Up by Courier',
  in_transit: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
};

export function sanitizeNotificationEvents(raw: unknown): NotifyEventKey[] {
  const input = Array.isArray(raw) ? raw : [];
  const next: NotifyEventKey[] = [];
  for (const val of input) {
    const k = String(val || '').trim().toLowerCase();
    if (VALID_NOTIFY_EVENT_SET.has(k) && !next.includes(k as NotifyEventKey)) {
      next.push(k as NotifyEventKey);
    }
  }
  return next.length > 0 ? next : ['out_for_delivery'];
}

export function normalizeIndianPhone(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  return '';
}

export function maskPhoneForPublic(phone: unknown): string {
  const clean = normalizeIndianPhone(phone);
  if (!clean) return '';
  return `••••••${clean.slice(-4)}`;
}

export type SmsProviderId = 'twilio' | 'webhook' | 'local_outbox';

export function getSmsServiceConfig() {
  const explicit = String(process.env.SMS_PROVIDER || '').trim().toLowerCase();
  const twilioSid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = String(process.env.TWILIO_FROM_NUMBER || '').trim();
  const webhookUrlRaw = String(process.env.SMS_WEBHOOK_URL || '').trim();
  const webhookSecret = String(process.env.SMS_WEBHOOK_SECRET || '').trim();
  const appEnv = (process.env.APP_ENV || 'local').toLowerCase();

  let webhookUrl = '';
  try {
    if (webhookUrlRaw) {
      const parsed = new URL(webhookUrlRaw);
      const isLocalLoopback =
        appEnv === 'local' &&
        parsed.protocol === 'http:' &&
        (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
      if (parsed.protocol === 'https:' || isLocalLoopback) {
        webhookUrl = parsed.toString();
      }
    }
  } catch {
    webhookUrl = '';
  }

  const twilioReady = Boolean(twilioSid && twilioToken && twilioFrom);
  let provider: SmsProviderId = 'local_outbox';
  if (explicit === 'twilio' && twilioReady) provider = 'twilio';
  else if (explicit === 'webhook' && webhookUrl) provider = 'webhook';
  else if (!explicit) {
    if (twilioReady) provider = 'twilio';
    else if (webhookUrl) provider = 'webhook';
  }

  return {
    appEnv,
    provider,
    configured: provider !== 'local_outbox',
    twilioSid,
    twilioToken,
    twilioFrom,
    webhookUrl,
    webhookSecret,
  };
}

function recordSmsLog(
  db: DatabaseSync,
  entry: {
    orderId: number | null;
    eventType: string;
    recipientPhone: string;
    message: string;
    provider: SmsProviderId;
    providerMessageId: string;
    status: 'sent' | 'local_outbox' | 'failed';
    errorMessage: string;
  }
): number | null {
  try {
    const res = db
      .prepare(
        `INSERT INTO sms_logs (order_id, event_type, recipient_phone, message, provider, provider_message_id, status, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.orderId,
        entry.eventType,
        entry.recipientPhone,
        entry.message.slice(0, 600),
        entry.provider,
        entry.providerMessageId,
        entry.status,
        entry.errorMessage.slice(0, 500)
      );
    return Number(res.lastInsertRowid) || null;
  } catch {
    return null;
  }
}

export async function sendSmsWithProvider(params: {
  db?: DatabaseSync;
  phone: string;
  message: string;
  orderId?: number | null;
  eventType?: string;
}): Promise<{
  sent: boolean;
  provider: SmsProviderId;
  status: 'sent' | 'local_outbox' | 'failed';
  messageId: string;
  logId: number | null;
  error?: string;
}> {
  const db = params.db || getDb();
  const cleanPhone = normalizeIndianPhone(params.phone);
  const message = String(params.message || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 480);
  const orderId = params.orderId && Number.isInteger(params.orderId) ? params.orderId : null;
  const eventType = String(params.eventType || 'shipment_alert').slice(0, 60);

  if (!cleanPhone || !message) {
    return {
      sent: false,
      provider: 'local_outbox',
      status: 'failed',
      messageId: '',
      logId: null,
      error: 'Invalid mobile number or SMS body.',
    };
  }

  const e164Phone = `+91${cleanPhone}`;
  const cfg = getSmsServiceConfig();

  if (cfg.appEnv === 'local') {
    recordDevOutbox(db, e164Phone, `SMS Alert (${eventType})`, message);
  }

  if (cfg.provider === 'local_outbox') {
    const logId = recordSmsLog(db, {
      orderId,
      eventType,
      recipientPhone: e164Phone,
      message,
      provider: 'local_outbox',
      providerMessageId: '',
      status: 'local_outbox',
      errorMessage: '',
    });
    return {
      sent: cfg.appEnv === 'local',
      provider: 'local_outbox',
      status: 'local_outbox',
      messageId: '',
      logId,
    };
  }

  try {
    let messageId = '';
    if (cfg.provider === 'twilio') {
      const form = new URLSearchParams();
      form.set('To', e164Phone);
      form.set('From', cfg.twilioFrom);
      form.set('Body', message);
      const auth = Buffer.from(`${cfg.twilioSid}:${cfg.twilioToken}`).toString('base64');
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
          signal: AbortSignal.timeout(8000),
        }
      );
      const json = (await res.json().catch(() => null)) as { sid?: string; message?: string } | null;
      if (!res.ok) {
        throw new Error(json?.message || `Twilio returned HTTP ${res.status}`);
      }
      messageId = String(json?.sid || '');
    } else {
      const res = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cfg.webhookSecret ? { Authorization: `Bearer ${cfg.webhookSecret}` } : {}),
        },
        body: JSON.stringify({
          eventType,
          orderId,
          to: e164Phone,
          message,
        }),
        signal: AbortSignal.timeout(8000),
      });
      const json = (await res.json().catch(() => null)) as { id?: string; messageId?: string } | null;
      if (!res.ok) {
        throw new Error(`SMS webhook returned HTTP ${res.status}`);
      }
      messageId = String(json?.id || json?.messageId || '');
    }

    const logId = recordSmsLog(db, {
      orderId,
      eventType,
      recipientPhone: e164Phone,
      message,
      provider: cfg.provider,
      providerMessageId: messageId,
      status: 'sent',
      errorMessage: '',
    });

    return {
      sent: true,
      provider: cfg.provider,
      status: 'sent',
      messageId,
      logId,
    };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'SMS provider request failed';
    const logId = recordSmsLog(db, {
      orderId,
      eventType,
      recipientPhone: e164Phone,
      message,
      provider: cfg.provider,
      providerMessageId: '',
      status: 'failed',
      errorMessage,
    });
    return {
      sent: false,
      provider: cfg.provider,
      status: 'failed',
      messageId: '',
      logId,
      error: errorMessage,
    };
  }
}

export async function dispatchSubscribedShipmentAlerts(params: {
  db: DatabaseSync;
  orderId: number;
  milestoneStatus: string;
}): Promise<{
  triggered: boolean;
  emailSent: boolean;
  smsSent: boolean;
  milestone?: NotifyEventKey;
}> {
  const { db, orderId } = params;
  const rawMilestone = String(params.milestoneStatus || '').trim().toLowerCase();
  const normalizedMilestone = rawMilestone === 'shipped' ? 'in_transit' : rawMilestone;

  if (!VALID_NOTIFY_EVENT_SET.has(normalizedMilestone)) {
    return { triggered: false, emailSent: false, smsSent: false };
  }
  const milestone = normalizedMilestone as NotifyEventKey;

  const sub = db
    .prepare(
      `SELECT id, enabled, notify_email, notify_sms, phone, events_json, last_notified_status
       FROM order_notification_subscriptions
       WHERE order_id = ?`
    )
    .get(orderId) as
    | {
        id: number;
        enabled: number;
        notify_email: number;
        notify_sms: number;
        phone: string;
        events_json: string;
        last_notified_status: string;
      }
    | undefined;

  if (!sub || sub.enabled !== 1) {
    return { triggered: false, emailSent: false, smsSent: false };
  }
  if (sub.last_notified_status === milestone) {
    return { triggered: false, emailSent: false, smsSent: false, milestone };
  }

  let subscribedEvents: NotifyEventKey[] = ['out_for_delivery'];
  try {
    subscribedEvents = sanitizeNotificationEvents(JSON.parse(sub.events_json || '[]'));
  } catch {
    subscribedEvents = ['out_for_delivery'];
  }
  if (!subscribedEvents.includes(milestone)) {
    return { triggered: false, emailSent: false, smsSent: false, milestone };
  }

  const orderRow = db
    .prepare(
      `SELECT o.*, u.email AS user_email
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`
    )
    .get(orderId) as (OrderEmailOrderData & { user_email: string }) | undefined;

  if (!orderRow) {
    return { triggered: false, emailSent: false, smsSent: false, milestone };
  }

  // Mark status atomically before sending to guard against concurrent duplicate dispatches
  db.prepare(
    `UPDATE order_notification_subscriptions
     SET last_notified_status = ?, updated_at = datetime('now')
     WHERE order_id = ?`
  ).run(milestone, orderId);

  const milestoneTitle = NOTIFY_MILESTONE_TITLES[milestone];
  const courierName =
    COURIER_LABELS[String(orderRow.delivery_partner || '')] || orderRow.delivery_partner || 'Store Dispatch';
  const trackingNo = String(orderRow.tracking_number || '').trim();
  const appUrl = getEmailServiceConfig().appUrl;
  const trackUrl = `${appUrl}/track-order?order=${encodeURIComponent(orderRow.order_number)}&email=${encodeURIComponent(orderRow.user_email)}`;

  let emailSent = false;
  let smsSent = false;

  if (sub.notify_email === 1 && isValidEmailAddress(orderRow.user_email)) {
    const items = db
      .prepare('SELECT product_name, sku, variant_label, quantity, line_total FROM order_items WHERE order_id = ?')
      .all(orderId) as unknown as OrderEmailItemData[];
    const emailEvent: OrderEmailEventType = milestone === 'delivered' ? 'delivery_status' : 'shipping_update';
    const baseContent = buildOrderNotificationContent({
      eventType: emailEvent,
      order: { ...orderRow, shipment_status: milestone },
      items,
      appUrl,
    });
    const alertSubject = `24 Karat Metals — ${milestoneTitle}: Order ${orderRow.order_number}`;
    const alertText =
      `[Delivery Alert: ${milestoneTitle}]\n` +
      baseContent.text +
      `\n\nLive Tracking Page: ${trackUrl}`;
    const res = await sendEmailWithProvider({
      db,
      to: orderRow.user_email,
      subject: alertSubject,
      text: alertText,
      html: baseContent.html,
      orderId,
      eventType: `notify_${milestone}`,
    });
    emailSent = res.sent;
  }

  if (sub.notify_sms === 1) {
    const targetPhone = normalizeIndianPhone(sub.phone || orderRow.phone || '');
    if (targetPhone) {
      const smsMsg =
        `24 Karat Metals: Order ${orderRow.order_number} is now ${milestoneTitle}` +
        (trackingNo ? ` (AWB ${trackingNo} via ${courierName})` : ` via ${courierName}`) +
        `. Track: ${trackUrl}`;
      const smsRes = await sendSmsWithProvider({
        db,
        phone: targetPhone,
        message: smsMsg,
        orderId,
        eventType: `notify_${milestone}`,
      });
      smsSent = smsRes.sent;
    }
  }

  return {
    triggered: emailSent || smsSent,
    emailSent,
    smsSent,
    milestone,
  };
}

