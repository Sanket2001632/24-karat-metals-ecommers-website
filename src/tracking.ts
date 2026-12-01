import type { DatabaseSync } from 'node:sqlite';
import { writeAuditLog } from './auth.ts';
import { dispatchSubscribedShipmentAlerts } from './email.ts';

export interface TrackingTimelineEvent {
  title: string;
  location: string;
  timestamp: string;
  detail: string;
  status_key: string;
}

export interface LiveCarrierTrackingResult {
  live: boolean;
  source: 'shiprocket_api' | 'delhivery_api' | 'bluedart_api' | 'store_sync';
  provider: string;
  provider_label: string;
  awb: string;
  normalized_status:
    | 'pending'
    | 'confirmed'
    | 'processing'
    | 'label_created'
    | 'picked_up'
    | 'in_transit'
    | 'out_for_delivery'
    | 'delivered'
    | 'cancelled';
  status_label: string;
  current_location: string;
  estimated_delivery: string;
  carrier_message: string;
  last_synced_at: string;
  external_tracking_url: string;
  events: TrackingTimelineEvent[];
}

export interface TrackableOrderRecord {
  id: number;
  order_number: string;
  user_id: number;
  fulfilment_status: string;
  payment_status: string;
  delivery_partner: string;
  tracking_number: string;
  tracking_url: string;
  shipment_status: string;
  address_json: string;
  created_at: string;
  updated_at: string;
}

const COURIER_LABELS: Record<string, string> = {
  manual: 'Store Dispatch',
  shiprocket: 'Shiprocket',
  delhivery: 'Delhivery',
  bluedart: 'Blue Dart',
  indiapost: 'India Post',
};

const STATUS_LABELS: Record<string, string> = {
  pending: 'Order Placed',
  confirmed: 'Order Confirmed',
  processing: 'Preparing for Dispatch',
  label_created: 'Shipping Label Created',
  picked_up: 'Picked Up by Courier',
  in_transit: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const SHIPMENT_MILESTONE_RANK: Record<string, number> = {
  label_created: 1,
  picked_up: 2,
  in_transit: 3,
  out_for_delivery: 4,
  delivered: 5,
};

let shiprocketCachedToken = '';
let shiprocketTokenExpiresAt = 0;

function safeHttpsUrl(raw: unknown): string {
  try {
    const u = new URL(String(raw || '').trim());
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

function isValidAwb(awb: string): boolean {
  return /^[A-Za-z0-9._-]{3,80}$/.test(awb);
}

function mapCarrierTextToMilestone(rawStatus: string): LiveCarrierTrackingResult['normalized_status'] {
  const s = String(rawStatus || '').toLowerCase();
  if (!s) return 'in_transit';
  if (s.includes('cancel') || s.includes('rto delivered')) return 'cancelled';
  if (s.includes('delivered') && !s.includes('out for') && !s.includes('undelivered')) return 'delivered';
  if (s.includes('out for delivery') || s.includes('ofd') || s.includes('dispatched for delivery')) {
    return 'out_for_delivery';
  }
  if (
    s.includes('in transit') ||
    s.includes('in-transit') ||
    s.includes('dispatched') ||
    s.includes('reached') ||
    s.includes('hub') ||
    s.includes('bag') ||
    s.includes('shipped')
  ) {
    return 'in_transit';
  }
  if (s.includes('picked up') || s.includes('pickup') || s.includes('collected')) {
    return 'picked_up';
  }
  if (s.includes('manifest') || s.includes('label') || s.includes('awb') || s.includes('created')) {
    return 'label_created';
  }
  return 'in_transit';
}

function formatDestinationCity(addressJson: string): string {
  try {
    const a = JSON.parse(addressJson || '{}') as { city?: string; state?: string };
    return [a.city, a.state].filter(Boolean).join(', ');
  } catch {
    return '';
  }
}

function toIsoTimestamp(raw: unknown): string {
  const str = String(raw || '').trim();
  if (!str) return '';
  if (str.includes('T')) return str;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
    return str.replace(' ', 'T') + 'Z';
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? str : d.toISOString();
}

async function getShiprocketToken(): Promise<string> {
  const email = String(process.env.SHIPROCKET_API_EMAIL || '').trim();
  const password = String(process.env.SHIPROCKET_API_PASSWORD || '').trim();
  if (!email || !password) return '';

  if (shiprocketCachedToken && Date.now() < shiprocketTokenExpiresAt - 60_000) {
    return shiprocketCachedToken;
  }

  const res = await fetch('https://apiv2.shiprocket.in/v1/external/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(7000),
  });
  const json = (await res.json().catch(() => null)) as { token?: string } | null;
  if (!res.ok || !json?.token) {
    throw new Error(`Shiprocket auth failed (HTTP ${res.status})`);
  }
  shiprocketCachedToken = String(json.token);
  shiprocketTokenExpiresAt = Date.now() + 8 * 24 * 60 * 60 * 1000;
  return shiprocketCachedToken;
}

async function queryShiprocketTracking(
  awb: string,
  fallbackUrl: string,
  fallbackEta: string
): Promise<Partial<LiveCarrierTrackingResult> | null> {
  const token = await getShiprocketToken();
  if (!token) return null;

  const res = await fetch(
    `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${encodeURIComponent(awb)}`,
    {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    }
  );
  if (res.status === 401) {
    shiprocketCachedToken = '';
    shiprocketTokenExpiresAt = 0;
  }
  if (!res.ok) {
    throw new Error(`Shiprocket API returned HTTP ${res.status}`);
  }

  const json = (await res.json().catch(() => null)) as {
    tracking_data?: {
      track_status?: number;
      error?: string;
      track_url?: string;
      etd?: string;
      shipment_track?: Array<{
        current_status?: string;
        destination?: string;
        origin?: string;
        courier_name?: string;
        edd?: string;
      }>;
      shipment_track_activities?: Array<{
        date?: string;
        status?: string;
        activity?: string;
        location?: string;
        'sr-status-label'?: string;
      }>;
    };
  } | null;

  const td = json?.tracking_data;
  if (!td || td.error) return null;

  const head = td.shipment_track?.[0] || {};
  const activities = Array.isArray(td.shipment_track_activities) ? td.shipment_track_activities : [];
  const rawStatus = String(head.current_status || activities[0]?.['sr-status-label'] || activities[0]?.activity || '');
  if (!rawStatus && activities.length === 0) return null;

  const normalized = mapCarrierTextToMilestone(rawStatus);
  const events: TrackingTimelineEvent[] = activities.map((act) => {
    const title = String(act['sr-status-label'] || act.activity || act.status || 'Shipment update');
    return {
      title,
      location: String(act.location || ''),
      timestamp: toIsoTimestamp(act.date),
      detail: String(act.activity || act.status || ''),
      status_key: mapCarrierTextToMilestone(title),
    };
  });

  return {
    live: true,
    source: 'shiprocket_api',
    normalized_status: normalized,
    status_label: rawStatus || STATUS_LABELS[normalized],
    current_location: String(events[0]?.location || head.origin || head.destination || ''),
    estimated_delivery: String(head.edd || td.etd || fallbackEta),
    carrier_message: head.courier_name
      ? `Live scan synced via Shiprocket (${head.courier_name})`
      : 'Live scan synced from Shiprocket API',
    external_tracking_url: safeHttpsUrl(td.track_url) || fallbackUrl,
    events,
  };
}

async function queryDelhiveryTracking(
  awb: string,
  fallbackUrl: string,
  fallbackEta: string
): Promise<Partial<LiveCarrierTrackingResult> | null> {
  const token = String(process.env.DELHIVERY_API_TOKEN || '').trim();
  if (!token) return null;

  const res = await fetch(
    `https://track.delhivery.com/api/v1/packages/json/?waybill=${encodeURIComponent(awb)}`,
    {
      headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    }
  );
  if (!res.ok) {
    throw new Error(`Delhivery API returned HTTP ${res.status}`);
  }

  const json = (await res.json().catch(() => null)) as {
    ShipmentData?: Array<{
      Shipment?: {
        Status?: { Status?: string; StatusLocation?: string; StatusDateTime?: string; Instructions?: string };
        ExpectedDeliveryDate?: string;
        Origin?: string;
        Destination?: string;
        Scans?: Array<{
          ScanDetail?: {
            Scan?: string;
            ScanDateTime?: string;
            ScannedLocation?: string;
            Instructions?: string;
          };
        }>;
      };
    }>;
  } | null;

  const shipment = json?.ShipmentData?.[0]?.Shipment;
  if (!shipment) return null;

  const rawStatus = String(shipment.Status?.Status || '');
  const scans = Array.isArray(shipment.Scans) ? shipment.Scans : [];
  if (!rawStatus && scans.length === 0) return null;

  const normalized = mapCarrierTextToMilestone(rawStatus);
  const events: TrackingTimelineEvent[] = scans
    .map((entry) => entry?.ScanDetail)
    .filter((d): d is NonNullable<typeof d> => Boolean(d))
    .map((d) => {
      const title = String(d.Scan || 'Parcel scan');
      return {
        title,
        location: String(d.ScannedLocation || ''),
        timestamp: toIsoTimestamp(d.ScanDateTime),
        detail: String(d.Instructions || ''),
        status_key: mapCarrierTextToMilestone(title),
      };
    })
    .reverse();

  return {
    live: true,
    source: 'delhivery_api',
    normalized_status: normalized,
    status_label: rawStatus || STATUS_LABELS[normalized],
    current_location: String(shipment.Status?.StatusLocation || events[0]?.location || ''),
    estimated_delivery: String(shipment.ExpectedDeliveryDate || fallbackEta),
    carrier_message: 'Live scan synced from Delhivery API',
    external_tracking_url: fallbackUrl || `https://www.delhivery.com/track/package/${encodeURIComponent(awb)}`,
    events,
  };
}

async function queryBlueDartTracking(
  awb: string,
  fallbackUrl: string,
  fallbackEta: string
): Promise<Partial<LiveCarrierTrackingResult> | null> {
  const apiKey = String(process.env.BLUEDART_API_KEY || '').trim();
  const apiSecret = String(process.env.BLUEDART_API_SECRET || '').trim();
  if (!apiKey || !apiSecret) return null;

  const url =
    `https://apigateway.bluedart.com/in/transportation/tracking/v1/shipment` +
    `?handler=tnt&action=custawbquery&awb=awb&numbers=${encodeURIComponent(awb)}` +
    `&format=json&lickey=${encodeURIComponent(apiSecret)}&loginid=${encodeURIComponent(apiKey)}&verno=1.3&scan=1`;

  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      ClientID: apiKey,
      clientSecret: apiSecret,
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Blue Dart API returned HTTP ${res.status}`);
  }

  const json = (await res.json().catch(() => null)) as {
    ShipmentData?: {
      Shipment?: Array<{
        Status?: string;
        StatusType?: string;
        Origin?: string;
        Destination?: string;
        ExpectedDeliveryDate?: string;
        Scans?: {
          ScanDetail?: Array<{
            Scan?: string;
            ScanDate?: string;
            ScanTime?: string;
            ScannedLocation?: string;
          }>;
        };
      }>;
    };
  } | null;

  const shipment = json?.ShipmentData?.Shipment?.[0];
  if (!shipment) return null;

  const rawStatus = String(shipment.Status || shipment.StatusType || '');
  const scans = Array.isArray(shipment.Scans?.ScanDetail) ? shipment.Scans!.ScanDetail! : [];
  if (!rawStatus && scans.length === 0) return null;

  const normalized = mapCarrierTextToMilestone(rawStatus);
  const events: TrackingTimelineEvent[] = scans.map((d) => {
    const title = String(d.Scan || 'Hub update');
    return {
      title,
      location: String(d.ScannedLocation || ''),
      timestamp: toIsoTimestamp(`${d.ScanDate || ''} ${d.ScanTime || ''}`.trim()),
      detail: '',
      status_key: mapCarrierTextToMilestone(title),
    };
  });

  return {
    live: true,
    source: 'bluedart_api',
    normalized_status: normalized,
    status_label: rawStatus || STATUS_LABELS[normalized],
    current_location: String(events[0]?.location || shipment.Origin || ''),
    estimated_delivery: String(shipment.ExpectedDeliveryDate || fallbackEta),
    carrier_message: 'Live scan synced from Blue Dart API',
    external_tracking_url: fallbackUrl,
    events,
  };
}

function buildStoreFallbackTimeline(
  db: DatabaseSync,
  order: TrackableOrderRecord
): { normalized: LiveCarrierTrackingResult['normalized_status']; events: TrackingTimelineEvent[] } {
  const dest = formatDestinationCity(order.address_json);
  const partnerLabel = COURIER_LABELS[order.delivery_partner] || 'Store Dispatch';
  const events: TrackingTimelineEvent[] = [
    {
      title: 'Order Placed',
      location: '24 Karat Metals Studio',
      timestamp: toIsoTimestamp(order.created_at),
      detail: `Order ${order.order_number} received and recorded.`,
      status_key: 'pending',
    },
  ];

  const auditRows = db
    .prepare(
      `SELECT action, metadata_json, created_at
       FROM audit_logs
       WHERE entity_type = 'order' AND entity_id = ?
         AND action IN ('payment.verified', 'payment.webhook_captured', 'order.status_changed', 'order.tracking_updated')
       ORDER BY id ASC`
    )
    .all(order.id) as Array<{ action: string; metadata_json: string; created_at: string }>;

  for (const row of auditRows) {
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(row.metadata_json || '{}') as Record<string, unknown>;
    } catch {
      meta = {};
    }
    const ts = toIsoTimestamp(row.created_at);
    if (row.action === 'payment.verified' || row.action === 'payment.webhook_captured') {
      events.push({
        title: 'Payment Verified & Order Confirmed',
        location: 'Online Payment Gateway',
        timestamp: ts,
        detail:
          row.action === 'payment.webhook_captured'
            ? 'Payment verified automatically via gateway webhook.'
            : 'Payment signature verified and queued for preparation.',
        status_key: 'confirmed',
      });
    } else if (row.action === 'order.status_changed' || row.action === 'order.tracking_updated') {
      const toStatus = String(meta.to || '');
      const shipStatus = String(meta.shipment_status || '');
      const awb = String(meta.tracking_number || '');
      const key =
        shipStatus && STATUS_LABELS[shipStatus]
          ? shipStatus
          : toStatus && STATUS_LABELS[toStatus]
            ? toStatus
            : 'processing';
      const title = STATUS_LABELS[key] || 'Fulfilment Update';
      const detailParts: string[] = [];
      if (awb) detailParts.push(`AWB ${awb}`);
      if (partnerLabel) detailParts.push(`Courier: ${partnerLabel}`);
      events.push({
        title,
        location: key === 'delivered' ? dest || 'Delivery Address' : '24 Karat Metals Fulfilment Hub',
        timestamp: ts,
        detail: detailParts.join(' · ') || `Status updated to ${title}.`,
        status_key: key,
      });
    }
  }

  let normalized: LiveCarrierTrackingResult['normalized_status'] = 'pending';
  if (order.fulfilment_status === 'cancelled') normalized = 'cancelled';
  else if (order.fulfilment_status === 'delivered' || order.shipment_status === 'delivered') {
    normalized = 'delivered';
  } else if (order.shipment_status && STATUS_LABELS[order.shipment_status]) {
    normalized = order.shipment_status as LiveCarrierTrackingResult['normalized_status'];
  } else if (order.fulfilment_status === 'shipped') {
    normalized = 'in_transit';
  } else if (order.fulfilment_status === 'processing') {
    normalized = 'processing';
  } else if (order.fulfilment_status === 'confirmed') {
    normalized = 'confirmed';
  }

  if (events.length === 1 && normalized !== 'pending') {
    events.push({
      title: STATUS_LABELS[normalized] || 'Order Update',
      location: normalized === 'delivered' ? dest || 'Customer Address' : 'Fulfilment Hub',
      timestamp: toIsoTimestamp(order.updated_at || order.created_at),
      detail: order.tracking_number
        ? `Assigned to ${partnerLabel} (AWB: ${order.tracking_number}).`
        : `Handled by ${partnerLabel}.`,
      status_key: normalized,
    });
  }

  return { normalized, events: events.reverse() };
}

export async function fetchLiveCarrierTracking(params: {
  db: DatabaseSync;
  order: TrackableOrderRecord;
  estimatedDeliveryText?: string;
}): Promise<LiveCarrierTrackingResult> {
  const { db, order } = params;
  const partner = String(order.delivery_partner || 'manual').trim().toLowerCase() || 'manual';
  const partnerLabel = COURIER_LABELS[partner] || 'Store Dispatch';
  const awb = String(order.tracking_number || '').trim();
  const fallbackUrl = safeHttpsUrl(order.tracking_url);
  const etaFallback = String(params.estimatedDeliveryText || '3–6 business days').trim();
  const dest = formatDestinationCity(order.address_json);
  const nowIso = new Date().toISOString();

  let livePartial: Partial<LiveCarrierTrackingResult> | null = null;
  let carrierErrorNote = '';

  if (awb && isValidAwb(awb) && order.fulfilment_status !== 'cancelled') {
    try {
      if (partner === 'shiprocket') {
        livePartial = await queryShiprocketTracking(awb, fallbackUrl, etaFallback);
      } else if (partner === 'delhivery') {
        livePartial = await queryDelhiveryTracking(awb, fallbackUrl, etaFallback);
      } else if (partner === 'bluedart') {
        livePartial = await queryBlueDartTracking(awb, fallbackUrl, etaFallback);
      }
    } catch (err) {
      carrierErrorNote = err instanceof Error ? err.message : 'Carrier API temporarily unavailable';
    }
  }

  if (livePartial && livePartial.live) {
    const nextStatus = livePartial.normalized_status || 'in_transit';
    const currentRank = SHIPMENT_MILESTONE_RANK[String(order.shipment_status || '')] || 0;
    const nextRank = SHIPMENT_MILESTONE_RANK[nextStatus] || 0;

    if (nextRank > currentRank) {
      const nextFulfilment =
        nextStatus === 'delivered'
          ? 'delivered'
          : order.fulfilment_status === 'pending' || order.fulfilment_status === 'confirmed' || order.fulfilment_status === 'processing'
            ? 'shipped'
            : order.fulfilment_status;

      db.prepare(
        `UPDATE orders
         SET shipment_status = ?,
             fulfilment_status = ?,
             tracking_url = CASE WHEN ? != '' AND tracking_url = '' THEN ? ELSE tracking_url END,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        nextStatus,
        nextFulfilment,
        livePartial.external_tracking_url || '',
        livePartial.external_tracking_url || '',
        order.id
      );

      writeAuditLog(null, 'order.carrier_synced', 'order', order.id, {
        provider: partner,
        awb,
        shipment_status: nextStatus,
        fulfilment_status: nextFulfilment,
      });

      void dispatchSubscribedShipmentAlerts({
        db,
        orderId: order.id,
        milestoneStatus: nextStatus,
      });
    }

    return {
      live: true,
      source: livePartial.source || 'store_sync',
      provider: partner,
      provider_label: partnerLabel,
      awb,
      normalized_status: nextStatus,
      status_label: livePartial.status_label || STATUS_LABELS[nextStatus],
      current_location: livePartial.current_location || dest || partnerLabel,
      estimated_delivery: livePartial.estimated_delivery || etaFallback,
      carrier_message: livePartial.carrier_message || `Live updates synced via ${partnerLabel}`,
      last_synced_at: nowIso,
      external_tracking_url: livePartial.external_tracking_url || fallbackUrl,
      events: livePartial.events || [],
    };
  }

  const fallback = buildStoreFallbackTimeline(db, order);
  const configuredCarrier =
    (partner === 'shiprocket' && Boolean(process.env.SHIPROCKET_API_EMAIL && process.env.SHIPROCKET_API_PASSWORD)) ||
    (partner === 'delhivery' && Boolean(process.env.DELHIVERY_API_TOKEN)) ||
    (partner === 'bluedart' && Boolean(process.env.BLUEDART_API_KEY && process.env.BLUEDART_API_SECRET));

  let carrierMessage = `Tracking synced with ${partnerLabel} fulfilment milestones.`;
  if (!awb && order.fulfilment_status !== 'cancelled' && order.fulfilment_status !== 'delivered') {
    carrierMessage = `Awaiting AWB assignment from ${partnerLabel}. Live carrier scans will stream here automatically once dispatched.`;
  } else if (awb && !configuredCarrier && partner !== 'manual') {
    carrierMessage = `AWB ${awb} is assigned with ${partnerLabel}. Add ${partnerLabel} API credentials in Admin Panel to stream live hub scans.`;
  } else if (carrierErrorNote) {
    carrierMessage = `Showing latest store-synced milestones (${partnerLabel} API sync pending: ${carrierErrorNote}).`;
  }

  return {
    live: false,
    source: 'store_sync',
    provider: partner,
    provider_label: partnerLabel,
    awb,
    normalized_status: fallback.normalized,
    status_label: STATUS_LABELS[fallback.normalized] || 'Order Placed',
    current_location:
      fallback.normalized === 'delivered'
        ? dest || 'Delivered'
        : fallback.events[0]?.location || '24 Karat Metals Fulfilment Hub',
    estimated_delivery: order.fulfilment_status === 'delivered' ? 'Delivered' : etaFallback,
    carrier_message: carrierMessage,
    last_synced_at: nowIso,
    external_tracking_url: fallbackUrl,
    events: fallback.events,
  };
}
