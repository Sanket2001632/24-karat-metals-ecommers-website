import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { DatabaseSync } from 'node:sqlite';
import { writeAuditLog } from './auth.ts';
import { hasOrderConfirmationEmailSent, sendOrderNotificationEmail } from './email.ts';

export type SendMailFn = (to: string, subject: string, body: string) => void;

export interface PaymentOrderEvent {
  type: 'payment.webhook_captured' | 'payment.verified' | 'payment.failed';
  orderId: number;
  orderNumber: string;
  paymentId: string;
  total: number;
  methodDetail: string;
  source: 'webhook' | 'client';
  timestamp: string;
  reason?: string;
}

const paymentEvents = new EventEmitter();
paymentEvents.setMaxListeners(200);

export function onPaymentOrderEvent(
  orderId: number,
  listener: (event: PaymentOrderEvent) => void
): () => void {
  const channel = `order:${orderId}`;
  paymentEvents.on(channel, listener);
  return () => {
    paymentEvents.off(channel, listener);
  };
}

function emitPaymentOrderEvent(event: PaymentOrderEvent): void {
  paymentEvents.emit(`order:${event.orderId}`, event);
}

export function getOrderPaymentSnapshot(db: DatabaseSync, orderId: number, userId: number) {
  const order = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(orderId, userId) as Record<string, unknown> | undefined;
  if (!order) return null;

  const items = db
    .prepare(
      `SELECT oi.id, oi.product_id, oi.product_name, oi.sku, oi.variant_label, oi.unit_price, oi.quantity, oi.line_total
       FROM order_items oi
       WHERE oi.order_id = ?`
    )
    .all(orderId);

  const payment = db
    .prepare(
      `SELECT id, provider, amount, currency, status, gateway_order_id, gateway_payment_id, method_detail, metadata_json, verified_at
       FROM payments
       WHERE order_id = ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(orderId) as Record<string, unknown> | undefined;

  let webhookConfirmed = false;
  if (payment?.metadata_json) {
    try {
      const meta = JSON.parse(String(payment.metadata_json)) as { webhook_event?: string };
      if (meta.webhook_event === 'payment.captured' || meta.webhook_event === 'order.paid') {
        webhookConfirmed = true;
      }
    } catch {
      webhookConfirmed = false;
    }
  }
  if (!webhookConfirmed) {
    const auditRow = db
      .prepare(
        `SELECT id FROM audit_logs
         WHERE entity_type = 'order' AND entity_id = ? AND action = 'payment.webhook_captured'
         LIMIT 1`
      )
      .get(orderId);
    webhookConfirmed = Boolean(auditRow);
  }

  let address: Record<string, unknown> = {};
  try {
    address = JSON.parse(String(order.address_json || '{}')) as Record<string, unknown>;
  } catch {
    address = {};
  }

  const userRow = db.prepare('SELECT email FROM users WHERE id = ?').get(userId) as { email?: string } | undefined;

  return {
    order: { ...order, address, customer_email: userRow?.email || '' },
    items,
    payment: payment
      ? {
          provider: payment.provider,
          amount: payment.amount,
          currency: payment.currency,
          status: payment.status,
          gateway_order_id: payment.gateway_order_id,
          gateway_payment_id: payment.gateway_payment_id,
          method_detail: payment.method_detail,
          verified_at: payment.verified_at,
        }
      : null,
    webhook_confirmed: webhookConfirmed,
  };
}

export interface RazorpayEnvConfig {
  provider: string;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  mode: 'test' | 'live';
  configured: boolean;
  webhookConfigured: boolean;
}

export function getRazorpayEnvConfig(): RazorpayEnvConfig {
  const provider = String(process.env.PAYMENT_GATEWAY_PROVIDER || '').trim().toLowerCase() || 'cod_only';
  const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = String(process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const mode: 'test' | 'live' = keyId.startsWith('rzp_live_') ? 'live' : 'test';
  return {
    provider,
    keyId,
    keySecret,
    webhookSecret,
    mode,
    configured: Boolean(keyId && keySecret),
    webhookConfigured: Boolean(webhookSecret),
  };
}

export class CommercePaymentError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const VALID_PREFERRED_METHODS = new Set(['upi', 'card', 'netbanking', 'wallet']);

export interface InitiateRazorpayParams {
  db: DatabaseSync;
  userId: number;
  userEmail: string;
  orderId: number;
  preferredMethod?: string;
}

export async function initiateRazorpayPayment({
  db,
  userId,
  userEmail,
  orderId,
  preferredMethod = '',
}: InitiateRazorpayParams) {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new CommercePaymentError(400, 'VALIDATION_ERROR', 'Valid order ID is required.');
  }

  const envCfg = getRazorpayEnvConfig();
  if (!envCfg.configured) {
    throw new CommercePaymentError(
      503,
      'GATEWAY_NOT_CONFIGURED',
      'Razorpay credentials are not configured on the server.'
    );
  }

  const normalizedPreferred = String(preferredMethod || '').trim().toLowerCase();
  const methodHint = VALID_PREFERRED_METHODS.has(normalizedPreferred) ? normalizedPreferred : '';

  const order = db
    .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
    .get(orderId, userId) as
    | {
        id: number;
        order_number: string;
        recipient: string;
        phone: string;
        total: number;
        payment_status: string;
        fulfilment_status: string;
      }
    | undefined;

  if (!order) {
    throw new CommercePaymentError(404, 'NOT_FOUND', 'Order not found.');
  }
  if (order.fulfilment_status === 'cancelled') {
    throw new CommercePaymentError(409, 'ORDER_CANCELLED', 'Cancelled orders cannot be paid.');
  }
  if (order.payment_status === 'paid') {
    throw new CommercePaymentError(409, 'ALREADY_PAID', 'This order has already been paid.');
  }

  const amountPaise = Math.round(Number(order.total) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    throw new CommercePaymentError(400, 'VALIDATION_ERROR', 'Order amount is below minimum payable amount.');
  }

  const existingPay = db
    .prepare('SELECT id, gateway_order_id, status FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1')
    .get(order.id) as { id: number; gateway_order_id: string; status: string } | undefined;

  if (existingPay?.gateway_order_id && existingPay.status === 'pending') {
    if (methodHint) {
      db.prepare('UPDATE payments SET method_detail = ? WHERE id = ?').run(methodHint, existingPay.id);
    }
    return {
      key_id: envCfg.keyId,
      razorpay_order_id: existingPay.gateway_order_id,
      amount: amountPaise,
      currency: 'INR',
      order_id: order.id,
      order_number: order.order_number,
      mode: envCfg.mode,
      preferred_method: methodHint,
      customer: {
        name: order.recipient,
        email: userEmail,
        contact: order.phone,
      },
    };
  }

  let rzpRes: globalThis.Response;
  try {
    const authHeader = 'Basic ' + Buffer.from(`${envCfg.keyId}:${envCfg.keySecret}`).toString('base64');
    rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.order_number.slice(0, 40),
        notes: {
          order_id: String(order.id),
          order_number: order.order_number,
          customer_email: userEmail,
          ...(methodHint ? { preferred_method: methodHint } : {}),
        },
      }),
    });
  } catch {
    throw new CommercePaymentError(
      502,
      'GATEWAY_UNREACHABLE',
      'Unable to reach Razorpay servers. Please try again.'
    );
  }

  const rzpJson = (await rzpRes.json().catch(() => null)) as
    | { id?: string; amount?: number; currency?: string; error?: { description?: string } }
    | null;

  if (!rzpRes.ok || !rzpJson?.id) {
    const desc = rzpJson?.error?.description || `Razorpay API returned status ${rzpRes.status}.`;
    throw new CommercePaymentError(502, 'GATEWAY_ERROR', `Could not initialize Razorpay order: ${desc}`);
  }

  if (existingPay) {
    db.prepare(
      `UPDATE payments
       SET provider = 'razorpay', status = 'pending', gateway_order_id = ?, method_detail = ?
       WHERE id = ?`
    ).run(rzpJson.id, methodHint, existingPay.id);
  } else {
    db.prepare(
      `INSERT INTO payments (order_id, provider, amount, currency, status, gateway_order_id, method_detail)
       VALUES (?, 'razorpay', ?, 'INR', 'pending', ?, ?)`
    ).run(order.id, order.total, rzpJson.id, methodHint);
  }

  writeAuditLog(userId, 'payment.razorpay_order_created', 'order', order.id, {
    order_number: order.order_number,
    razorpay_order_id: rzpJson.id,
    amount_paise: amountPaise,
  });

  return {
    key_id: envCfg.keyId,
    razorpay_order_id: rzpJson.id,
    amount: Number(rzpJson.amount) || amountPaise,
    currency: rzpJson.currency || 'INR',
    order_id: order.id,
    order_number: order.order_number,
    mode: envCfg.mode,
    preferred_method: methodHint,
    customer: {
      name: order.recipient,
      email: userEmail,
      contact: order.phone,
    },
  };
}

export interface VerifyRazorpayParams {
  db: DatabaseSync;
  userId: number;
  userEmail: string;
  orderId: number;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  methodDetail?: string;
  appUrl?: string;
  sendEmail?: SendMailFn;
}

export async function verifyRazorpayPaymentSignature({
  db,
  userId,
  userEmail,
  orderId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  methodDetail = '',
  appUrl,
  sendEmail,
}: VerifyRazorpayParams) {
  const rzpOrderId = String(razorpayOrderId || '').trim();
  const rzpPaymentId = String(razorpayPaymentId || '').trim();
  const rzpSignature = String(razorpaySignature || '').trim();
  const cleanMethod = String(methodDetail || '').trim().slice(0, 60);

  if (!Number.isInteger(orderId) || orderId <= 0 || !rzpOrderId || !rzpPaymentId || !rzpSignature) {
    throw new CommercePaymentError(400, 'VALIDATION_ERROR', 'Missing Razorpay verification fields.');
  }

  const envCfg = getRazorpayEnvConfig();
  if (!envCfg.keySecret) {
    throw new CommercePaymentError(
      503,
      'GATEWAY_NOT_CONFIGURED',
      'Razorpay secret is not configured on the server.'
    );
  }

  const order = db
    .prepare(
      `SELECT o.id, o.user_id, o.order_number, o.total, o.fulfilment_status, o.payment_status, u.email AS user_email
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ? AND o.user_id = ?`
    )
    .get(orderId, userId) as
    | {
        id: number;
        user_id: number;
        order_number: string;
        total: number;
        fulfilment_status: string;
        payment_status: string;
        user_email: string;
      }
    | undefined;
  if (!order) {
    throw new CommercePaymentError(404, 'NOT_FOUND', 'Order not found.');
  }

  const signInEmail = String(order.user_email || userEmail || '').trim().toLowerCase();

  const payRow = db
    .prepare('SELECT id, gateway_order_id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1')
    .get(order.id) as { id: number; gateway_order_id: string } | undefined;

  if (!payRow || payRow.gateway_order_id !== rzpOrderId) {
    throw new CommercePaymentError(400, 'ORDER_MISMATCH', 'Razorpay order ID does not match this order.');
  }

  const expectedSig = crypto
    .createHmac('sha256', envCfg.keySecret)
    .update(`${rzpOrderId}|${rzpPaymentId}`)
    .digest('hex');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(rzpSignature, 'utf8');
  const valid = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!valid) {
    db.prepare(`UPDATE payments SET status = 'failed' WHERE id = ?`).run(payRow.id);
    writeAuditLog(userId, 'payment.verification_failed', 'order', order.id, {
      order_number: order.order_number,
      razorpay_order_id: rzpOrderId,
      razorpay_payment_id: rzpPaymentId,
    });
    throw new CommercePaymentError(400, 'PAYMENT_SIGNATURE_INVALID', 'Payment signature verification failed.');
  }

  const wasAlreadyPaid = order.payment_status === 'paid';

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE payments
       SET provider = 'razorpay',
           status = 'paid',
           gateway_payment_id = ?,
           gateway_signature = ?,
           method_detail = CASE WHEN ? != '' THEN ? ELSE method_detail END,
           verified_at = COALESCE(verified_at, datetime('now'))
       WHERE id = ?`
    ).run(rzpPaymentId, rzpSignature, cleanMethod, cleanMethod, payRow.id);

    db.prepare(
      `UPDATE orders
       SET payment_method = 'razorpay',
           payment_gateway = 'razorpay',
           payment_status = 'paid',
           fulfilment_status = CASE WHEN fulfilment_status = 'pending' THEN 'confirmed' ELSE fulfilment_status END,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(order.id);

    if (!wasAlreadyPaid) {
      writeAuditLog(userId, 'payment.verified', 'order', order.id, {
        order_number: order.order_number,
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: rzpPaymentId,
      });
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updatedOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id);
  if (!wasAlreadyPaid) {
    emitPaymentOrderEvent({
      type: 'payment.verified',
      orderId: order.id,
      orderNumber: order.order_number,
      paymentId: rzpPaymentId,
      total: Number(order.total),
      methodDetail: cleanMethod,
      source: 'client',
      timestamp: new Date().toISOString(),
    });
  }

  let confirmationEmailSent = hasOrderConfirmationEmailSent(db, order.id);
  if (sendEmail && !wasAlreadyPaid) {
    sendEmail(
      signInEmail,
      `24 Karat Metals — Order ${order.order_number} Confirmed & Payment Receipt`,
      `We verified your Razorpay payment (${rzpPaymentId}) of ₹${order.total}. Your order is confirmed.`
    );
    confirmationEmailSent = true;
  } else if (!sendEmail && !confirmationEmailSent) {
    try {
      const mailRes = await sendOrderNotificationEmail({
        db,
        orderId: order.id,
        eventType: 'order_confirmation',
        recipientEmail: signInEmail,
        appUrl,
      });
      confirmationEmailSent = mailRes.sent;
    } catch {
      confirmationEmailSent = false;
    }
  }

  return {
    verified: true,
    already_paid: wasAlreadyPaid,
    payment_id: rzpPaymentId,
    confirmation_email_sent: confirmationEmailSent,
    confirmation_email_recipient: signInEmail,
    order: updatedOrder,
  };
}

export function recordRazorpayFailure(db: DatabaseSync, userId: number, orderId: number, reason: string) {
  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw new CommercePaymentError(400, 'VALIDATION_ERROR', 'Valid order ID is required.');
  }
  const cleanReason = String(reason || 'Payment cancelled or declined').slice(0, 200);
  const order = db
    .prepare('SELECT id, payment_status FROM orders WHERE id = ? AND user_id = ?')
    .get(orderId, userId) as { id: number; payment_status: string } | undefined;
  if (!order) {
    throw new CommercePaymentError(404, 'NOT_FOUND', 'Order not found.');
  }
  if (order.payment_status === 'paid') {
    return { recorded: false };
  }
  db.prepare(`UPDATE payments SET status = 'failed', metadata_json = ? WHERE order_id = ?`).run(
    JSON.stringify({ failure_reason: cleanReason }),
    order.id
  );
  db.prepare(`UPDATE orders SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ? AND payment_status != 'paid'`).run(
    order.id
  );
  return { recorded: true };
}

export interface ProcessWebhookParams {
  db: DatabaseSync;
  rawBody: Buffer;
  signatureHeader: string;
  appUrl?: string;
  sendEmail?: SendMailFn;
}

export async function processRazorpayWebhook({
  db,
  rawBody,
  signatureHeader,
  appUrl,
  sendEmail,
}: ProcessWebhookParams) {
  const envCfg = getRazorpayEnvConfig();
  if (!envCfg.webhookSecret) {
    throw new CommercePaymentError(
      503,
      'WEBHOOK_NOT_CONFIGURED',
      'Payment webhook secret is not configured on the server.'
    );
  }

  const sig = String(signatureHeader || '').trim();
  if (!sig || !rawBody || rawBody.length === 0) {
    throw new CommercePaymentError(401, 'WEBHOOK_SIGNATURE_MISSING', 'Missing webhook signature or payload.');
  }

  const expectedSig = crypto
    .createHmac('sha256', envCfg.webhookSecret)
    .update(rawBody)
    .digest('hex');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new CommercePaymentError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Invalid Razorpay webhook signature.');
  }

  let eventPayload: Record<string, unknown>;
  try {
    eventPayload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new CommercePaymentError(400, 'INVALID_JSON', 'Invalid webhook JSON payload.');
  }

  const eventName = String(eventPayload.event || '').trim();
  const payloadObj = (eventPayload.payload || {}) as Record<string, unknown>;
  const paymentEntity = ((payloadObj.payment as Record<string, unknown> | undefined)?.entity || {}) as Record<string, unknown>;
  const orderEntity = ((payloadObj.order as Record<string, unknown> | undefined)?.entity || {}) as Record<string, unknown>;

  const rzpOrderId = String(paymentEntity.order_id || orderEntity.id || '').trim();
  const rzpPaymentId = String(paymentEntity.id || '').trim();
  const methodDetail = String(paymentEntity.method || '').trim().slice(0, 60);

  if (!rzpOrderId) {
    return { received: true, ignored: true, event: eventName };
  }

  const payRow = db
    .prepare('SELECT id, order_id, status FROM payments WHERE gateway_order_id = ? ORDER BY id DESC LIMIT 1')
    .get(rzpOrderId) as { id: number; order_id: number; status: string } | undefined;

  if (!payRow) {
    return { received: true, ignored: true, event: eventName };
  }

  const order = db
    .prepare(
      `SELECT o.id, o.user_id, o.order_number, o.total, o.payment_status, o.fulfilment_status, u.email
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.id = ?`
    )
    .get(payRow.order_id) as
    | {
        id: number;
        user_id: number;
        order_number: string;
        total: number;
        payment_status: string;
        fulfilment_status: string;
        email: string;
      }
    | undefined;

  if (!order) {
    return { received: true, ignored: true, event: eventName };
  }

  if (eventName === 'payment.captured' || eventName === 'order.paid') {
    if (order.payment_status === 'paid') {
      db.prepare(
        `UPDATE payments
         SET gateway_payment_id = CASE WHEN gateway_payment_id = '' AND ? != '' THEN ? ELSE gateway_payment_id END,
             method_detail = CASE WHEN method_detail = '' AND ? != '' THEN ? ELSE method_detail END,
             metadata_json = ?
         WHERE id = ?`
      ).run(
        rzpPaymentId,
        rzpPaymentId,
        methodDetail,
        methodDetail,
        JSON.stringify({ webhook_event: eventName, payment_id: rzpPaymentId, verified_via: 'webhook' }),
        payRow.id
      );

      writeAuditLog(order.user_id, 'payment.webhook_captured', 'order', order.id, {
        event: eventName,
        order_number: order.order_number,
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: rzpPaymentId,
        idempotent: true,
      });

      emitPaymentOrderEvent({
        type: 'payment.webhook_captured',
        orderId: order.id,
        orderNumber: order.order_number,
        paymentId: rzpPaymentId || rzpOrderId,
        total: Number(order.total),
        methodDetail,
        source: 'webhook',
        timestamp: new Date().toISOString(),
      });

      if (!sendEmail && !hasOrderConfirmationEmailSent(db, order.id)) {
        try {
          await sendOrderNotificationEmail({
            db,
            orderId: order.id,
            eventType: 'order_confirmation',
            recipientEmail: order.email,
            appUrl,
          });
        } catch {
          // Non-fatal
        }
      }

      return { received: true, idempotent: true, event: eventName, order_id: order.id, order_number: order.order_number };
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE payments
         SET provider = 'razorpay',
             status = 'paid',
             gateway_payment_id = CASE WHEN ? != '' THEN ? ELSE gateway_payment_id END,
             method_detail = CASE WHEN ? != '' THEN ? ELSE method_detail END,
             metadata_json = ?,
             verified_at = COALESCE(verified_at, datetime('now'))
         WHERE id = ?`
      ).run(
        rzpPaymentId,
        rzpPaymentId,
        methodDetail,
        methodDetail,
        JSON.stringify({ webhook_event: eventName, payment_id: rzpPaymentId, verified_via: 'webhook' }),
        payRow.id
      );

      db.prepare(
        `UPDATE orders
         SET payment_method = 'razorpay',
             payment_gateway = 'razorpay',
             payment_status = 'paid',
             fulfilment_status = CASE WHEN fulfilment_status = 'pending' THEN 'confirmed' ELSE fulfilment_status END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(order.id);

      writeAuditLog(order.user_id, 'payment.webhook_captured', 'order', order.id, {
        event: eventName,
        order_number: order.order_number,
        razorpay_order_id: rzpOrderId,
        razorpay_payment_id: rzpPaymentId,
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    emitPaymentOrderEvent({
      type: 'payment.webhook_captured',
      orderId: order.id,
      orderNumber: order.order_number,
      paymentId: rzpPaymentId || rzpOrderId,
      total: Number(order.total),
      methodDetail,
      source: 'webhook',
      timestamp: new Date().toISOString(),
    });

    if (sendEmail) {
      sendEmail(
        order.email,
        `24 Karat Metals — Order ${order.order_number} Confirmed & Payment Receipt`,
        `Your Razorpay payment (${rzpPaymentId || rzpOrderId}) of ₹${order.total} has been confirmed via webhook.`
      );
    } else if (!hasOrderConfirmationEmailSent(db, order.id)) {
      try {
        await sendOrderNotificationEmail({
          db,
          orderId: order.id,
          eventType: 'order_confirmation',
          recipientEmail: order.email,
          appUrl,
        });
      } catch {
        // Non-fatal
      }
    }

    return { received: true, processed: true, event: eventName, order_id: order.id, order_number: order.order_number };
  }

  if (eventName === 'payment.failed') {
    if (order.payment_status !== 'paid') {
      const errDesc = String(paymentEntity.error_description || paymentEntity.error_reason || 'Payment failed').slice(0, 200);
      db.prepare(`UPDATE payments SET status = 'failed', metadata_json = ? WHERE id = ?`).run(
        JSON.stringify({ webhook_event: eventName, failure_reason: errDesc }),
        payRow.id
      );
      db.prepare(`UPDATE orders SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ? AND payment_status != 'paid'`).run(
        order.id
      );
      writeAuditLog(order.user_id, 'payment.webhook_failed', 'order', order.id, {
        event: eventName,
        order_number: order.order_number,
        razorpay_order_id: rzpOrderId,
        reason: errDesc,
      });
      emitPaymentOrderEvent({
        type: 'payment.failed',
        orderId: order.id,
        orderNumber: order.order_number,
        paymentId: rzpPaymentId || rzpOrderId,
        total: Number(order.total),
        methodDetail,
        source: 'webhook',
        timestamp: new Date().toISOString(),
        reason: errDesc,
      });
    }
    return { received: true, processed: true, event: eventName, order_number: order.order_number };
  }

  return { received: true, ignored: true, event: eventName };
}
