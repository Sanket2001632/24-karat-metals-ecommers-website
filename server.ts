import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import type { Request, Response } from 'express';
import multer from 'multer';
import {
  attachSession,
  checkRateLimit,
  clearSessionCookie,
  hashPassword,
  hashToken,
  isSessionSecretConfigured,
  requireAdmin,
  requireAuth,
  requireCsrf,
  rotateSessionUser,
  verifyPassword,
  writeAuditLog,
  type RequestWithAuth,
} from './src/auth.ts';
import { getDb, initDb, slugify } from './src/db.ts';
import {
  CommercePaymentError,
  getOrderPaymentSnapshot,
  getRazorpayEnvConfig,
  initiateRazorpayPayment,
  onPaymentOrderEvent,
  processRazorpayWebhook,
  recordRazorpayFailure,
  verifyRazorpayPaymentSignature,
} from './src/commerce.ts';
import {
  dispatchSubscribedShipmentAlerts,
  getEmailServiceStatus,
  maskPhoneForPublic,
  normalizeIndianPhone,
  sanitizeNotificationEvents,
  sendEmailWithProvider,
  sendOrderNotificationEmail,
} from './src/email.ts';
import { fetchLiveCarrierTracking, type TrackableOrderRecord } from './src/tracking.ts';

const PORT = Number(process.env.PORT) || 3000;
const APP_ENV = (process.env.APP_ENV || 'local').toLowerCase();
const AUTH_EMAIL_VERIFICATION =
  APP_ENV !== 'local' || String(process.env.AUTH_EMAIL_VERIFICATION || 'false').toLowerCase() === 'true';

type StoreThemeConfig = {
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  accent_soft: string;
  page_bg: string;
  surface_bg: string;
  text_color: string;
  muted_color: string;
  heading_color: string;
  header_bg: string;
  header_text: string;
  nav_bg: string;
  nav_text: string;
  banner_bg: string;
  banner_art_bg: string;
  banner_text: string;
  story_bg: string;
  story_text: string;
  footer_bg: string;
  footer_text: string;
  display_font: string;
  body_font: string;
  body_size: string;
  heading_weight: string;
  product_image_ratio: string;
  product_image_fit: string;
  hero_image_ratio: string;
  banner_image_ratio: string;
  category_image_ratio: string;
  logo_path: string;
  logo_alt: string;
  logo_image_ratio: string;
  logo_image_fit: string;
};

const VALID_DISPLAY_FONTS = new Set([
  'Playfair Display',
  'Cormorant Garamond',
  'Cinzel',
  'Lora',
  'DM Sans',
]);
const VALID_BODY_FONTS = new Set([
  'DM Sans',
  'Plus Jakarta Sans',
  'Inter',
  'Manrope',
  'Lora',
]);
const VALID_BODY_SIZES = new Set(['13px', '14px', '15px']);
const VALID_HEADING_WEIGHTS = new Set(['500', '600', '700']);
const VALID_PRODUCT_RATIOS = new Set(['1 / 1', '4 / 5', '3 / 4', '4 / 3', '3 / 2']);
const VALID_IMAGE_FITS = new Set(['cover', 'contain']);
const VALID_HERO_RATIOS = new Set(['16 / 9', '16 / 10', '4 / 3', '1 / 1', '4 / 5']);
const VALID_BANNER_RATIOS = new Set(['21 / 9', '16 / 9', '16 / 10', '4 / 3', '3 / 2']);
const VALID_CATEGORY_RATIOS = new Set(['16 / 10', '4 / 3', '1 / 1', '4 / 5']);
const VALID_LOGO_RATIOS = new Set(['3 / 1', '4 / 1', '5 / 2', '2 / 1', '16 / 9', '4 / 3', '1 / 1']);
const DEFAULT_LOGO_PATH = '/assets/aistudio/24_Karat_metals__1__c142ce5d.png';
const DEFAULT_LOGO_ALT = '24 Karat Metals';

const DEFAULT_IMAGE_LAYOUT_CONFIG = {
  product_image_ratio: '1 / 1',
  product_image_fit: 'cover',
  hero_image_ratio: '4 / 3',
  banner_image_ratio: '16 / 9',
  category_image_ratio: '16 / 10',
  logo_path: DEFAULT_LOGO_PATH,
  logo_alt: DEFAULT_LOGO_ALT,
  logo_image_ratio: '3 / 1',
  logo_image_fit: 'contain',
};

const THEME_COLOR_KEYS: Array<keyof StoreThemeConfig> = [
  'primary_color',
  'secondary_color',
  'accent_color',
  'accent_soft',
  'page_bg',
  'surface_bg',
  'text_color',
  'muted_color',
  'heading_color',
  'header_bg',
  'header_text',
  'nav_bg',
  'nav_text',
  'banner_bg',
  'banner_art_bg',
  'banner_text',
  'story_bg',
  'story_text',
  'footer_bg',
  'footer_text',
];

const STORE_THEME_PRESETS: Record<string, StoreThemeConfig> = {
  heritage: {
    primary_color: '#173d35',
    secondary_color: '#214d43',
    accent_color: '#bd8b43',
    accent_soft: '#f3d67b',
    page_bg: '#ffffff',
    surface_bg: '#f8f6f0',
    text_color: '#202820',
    muted_color: '#697169',
    heading_color: '#263a30',
    header_bg: '#13332c',
    header_text: '#f8f5ec',
    nav_bg: '#f7f8f7',
    nav_text: '#26352d',
    banner_bg: '#f3f5f1',
    banner_art_bg: '#ebe4d2',
    banner_text: '#263a30',
    story_bg: '#173d35',
    story_text: '#ffffff',
    footer_bg: '#f5f3ec',
    footer_text: '#202820',
    display_font: 'Playfair Display',
    body_font: 'DM Sans',
    body_size: '14px',
    heading_weight: '600',
    ...DEFAULT_IMAGE_LAYOUT_CONFIG,
  },
  'temple-gold': {
    primary_color: '#5a3418',
    secondary_color: '#734522',
    accent_color: '#c6923a',
    accent_soft: '#f2d992',
    page_bg: '#fdfaf3',
    surface_bg: '#f8f1e2',
    text_color: '#2d2016',
    muted_color: '#756250',
    heading_color: '#472812',
    header_bg: '#3b2210',
    header_text: '#fdf6e7',
    nav_bg: '#f3ead6',
    nav_text: '#472812',
    banner_bg: '#f4ead4',
    banner_art_bg: '#e8d5b0',
    banner_text: '#3b2210',
    story_bg: '#3b2210',
    story_text: '#fdf6e7',
    footer_bg: '#2b180b',
    footer_text: '#f5ead3',
    display_font: 'Cinzel',
    body_font: 'Plus Jakarta Sans',
    body_size: '14px',
    heading_weight: '600',
    ...DEFAULT_IMAGE_LAYOUT_CONFIG,
  },
  'sindoor-crimson': {
    primary_color: '#6b1d28',
    secondary_color: '#882836',
    accent_color: '#d4a24c',
    accent_soft: '#f4dc9c',
    page_bg: '#fffaf7',
    surface_bg: '#faf0eb',
    text_color: '#2e1d20',
    muted_color: '#7a5d62',
    heading_color: '#5a1620',
    header_bg: '#581620',
    header_text: '#fff6ee',
    nav_bg: '#f7ebe5',
    nav_text: '#581620',
    banner_bg: '#f6e8e1',
    banner_art_bg: '#ebd2c5',
    banner_text: '#4c131b',
    story_bg: '#581620',
    story_text: '#fff6ee',
    footer_bg: '#421017',
    footer_text: '#f9ebe4',
    display_font: 'Cormorant Garamond',
    body_font: 'DM Sans',
    body_size: '14px',
    heading_weight: '600',
    ...DEFAULT_IMAGE_LAYOUT_CONFIG,
  },
  'peacock-bronze': {
    primary_color: '#11464d',
    secondary_color: '#1a5c65',
    accent_color: '#b86b35',
    accent_soft: '#efd2a8',
    page_bg: '#fafcfd',
    surface_bg: '#eef5f5',
    text_color: '#1b2b2e',
    muted_color: '#5d7174',
    heading_color: '#0e3a40',
    header_bg: '#0f3c42',
    header_text: '#f4fbfb',
    nav_bg: '#e8f1f2',
    nav_text: '#11464d',
    banner_bg: '#e9f2f2',
    banner_art_bg: '#d4e5e5',
    banner_text: '#0e3a40',
    story_bg: '#0f3c42',
    story_text: '#f4fbfb',
    footer_bg: '#0b2d32',
    footer_text: '#e6f2f2',
    display_font: 'Playfair Display',
    body_font: 'Inter',
    body_size: '14px',
    heading_weight: '600',
    ...DEFAULT_IMAGE_LAYOUT_CONFIG,
  },
  indigo: {
    primary_color: '#263654',
    secondary_color: '#344b70',
    accent_color: '#bd9554',
    accent_soft: '#ead8b4',
    page_bg: '#fcfcfe',
    surface_bg: '#f2f4f8',
    text_color: '#1f2735',
    muted_color: '#636d7f',
    heading_color: '#1e2c45',
    header_bg: '#1c283e',
    header_text: '#f6f8fc',
    nav_bg: '#eef1f6',
    nav_text: '#22314d',
    banner_bg: '#edf0f6',
    banner_art_bg: '#dce2ee',
    banner_text: '#1e2c45',
    story_bg: '#1c283e',
    story_text: '#f6f8fc',
    footer_bg: '#151e30',
    footer_text: '#e8ecf4',
    display_font: 'Lora',
    body_font: 'Plus Jakarta Sans',
    body_size: '14px',
    heading_weight: '600',
    ...DEFAULT_IMAGE_LAYOUT_CONFIG,
  },
  terracotta: {
    primary_color: '#713f32',
    secondary_color: '#8a5140',
    accent_color: '#bc8750',
    accent_soft: '#ead0ae',
    page_bg: '#fffdf9',
    surface_bg: '#f8f0e7',
    text_color: '#30241d',
    muted_color: '#7a6558',
    heading_color: '#5a3025',
    header_bg: '#593025',
    header_text: '#fdf6ee',
    nav_bg: '#f4e8dc',
    nav_text: '#5a3025',
    banner_bg: '#f4e7da',
    banner_art_bg: '#e6d0bc',
    banner_text: '#4f291f',
    story_bg: '#593025',
    story_text: '#fdf6ee',
    footer_bg: '#422219',
    footer_text: '#f6eadd',
    display_font: 'Cormorant Garamond',
    body_font: 'Manrope',
    body_size: '14px',
    heading_weight: '600',
    ...DEFAULT_IMAGE_LAYOUT_CONFIG,
  },
};

const VALID_THEMES = new Set([...Object.keys(STORE_THEME_PRESETS), 'custom']);

type TrustStripItem = {
  icon: string;
  title: string;
  subtitle: string;
};

const DEFAULT_TRUST_STRIP: TrustStripItem[] = [
  { icon: '✧', title: 'Timeless craftsmanship', subtitle: 'Made to be treasured' },
  { icon: '◇', title: 'Copper & brass', subtitle: 'Distinctive metal finishes' },
  { icon: '↗', title: 'Easy, secure shopping', subtitle: 'A smoother way to shop' },
  { icon: '♡', title: 'Gifting made special', subtitle: 'For every meaningful moment' },
];

function resolveTrustStrip(rawJson: string | null | undefined): TrustStripItem[] {
  let parsed: unknown[] = [];
  if (rawJson) {
    try {
      const data = JSON.parse(rawJson);
      if (Array.isArray(data)) parsed = data;
    } catch {
      parsed = [];
    }
  }
  return DEFAULT_TRUST_STRIP.map((def, idx) => {
    const raw = parsed[idx] && typeof parsed[idx] === 'object' ? (parsed[idx] as Record<string, unknown>) : {};
    const icon = typeof raw.icon === 'string' && raw.icon.trim() ? raw.icon.trim().slice(0, 8) : def.icon;
    const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 80) : def.title;
    const subtitle = typeof raw.subtitle === 'string' ? raw.subtitle.trim().slice(0, 120) : def.subtitle;
    return { icon, title, subtitle };
  });
}

function parseTrustStripInput(
  raw: unknown,
  current: TrustStripItem[]
): { valid: true; value: TrustStripItem[] } | { valid: false; error: string } {
  if (!Array.isArray(raw) || raw.length !== DEFAULT_TRUST_STRIP.length) {
    return { valid: false, error: 'Please provide all 4 storefront highlight cards.' };
  }
  const items: TrustStripItem[] = [];
  for (let idx = 0; idx < DEFAULT_TRUST_STRIP.length; idx++) {
    const entry = raw[idx];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { valid: false, error: `Highlight card #${idx + 1} has an invalid format.` };
    }
    const obj = entry as Record<string, unknown>;
    const def = current[idx] || DEFAULT_TRUST_STRIP[idx];
    const icon = String(obj.icon ?? '').trim().slice(0, 8) || def.icon;
    const title = String(obj.title ?? '').trim().slice(0, 80);
    const subtitle = String(obj.subtitle ?? '').trim().slice(0, 120);
    if (!title || title.length < 2) {
      return { valid: false, error: `Highlight card #${idx + 1} heading must be at least 2 characters.` };
    }
    items.push({ icon, title, subtitle });
  }
  return { valid: true, value: items };
}

type FilterSectionId = 'categories' | 'material' | 'price' | 'availability';
type FilterHierarchyMode = 'flat' | 'material_then_category' | 'category_then_material';

type FilterSectionConfig = {
  id: FilterSectionId;
  title: string;
  enabled: boolean;
  all_label: string;
  in_stock_label: string;
};

type FilterMaterialConfig = {
  value: string;
  label: string;
  enabled: boolean;
};

type FilterCategoryOverride = {
  label: string;
  enabled: boolean;
  order: number | null;
};

type FilterSidebarConfig = {
  hierarchy_mode: FilterHierarchyMode;
  reveal_children_on_select: boolean;
  hide_empty_children: boolean;
  show_counts: boolean;
  sections: FilterSectionConfig[];
  materials: FilterMaterialConfig[];
  category_overrides: Record<string, FilterCategoryOverride>;
  nested_categories_by_material: Record<string, string[]>;
  nested_materials_by_category: Record<string, string[]>;
};

const VALID_FILTER_HIERARCHIES = new Set<FilterHierarchyMode>(['flat', 'material_then_category', 'category_then_material']);
const VALID_FILTER_SECTION_IDS = new Set<FilterSectionId>(['categories', 'material', 'price', 'availability']);

function sanitizeMaterialName(raw: unknown): string {
  return String(raw || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 60);
}

const DEFAULT_FILTER_SIDEBAR: FilterSidebarConfig = {
  hierarchy_mode: 'material_then_category',
  reveal_children_on_select: true,
  hide_empty_children: true,
  show_counts: true,
  sections: [
    { id: 'categories', title: 'Shop by category', enabled: true, all_label: 'All departments', in_stock_label: '' },
    { id: 'material', title: 'Material', enabled: true, all_label: 'All materials', in_stock_label: '' },
    { id: 'price', title: 'Price', enabled: true, all_label: '', in_stock_label: '' },
    { id: 'availability', title: 'Availability', enabled: true, all_label: '', in_stock_label: 'In stock' },
  ],
  materials: [
    { value: 'Brass', label: 'Brass', enabled: true },
    { value: 'Copper', label: 'Copper', enabled: true },
  ],
  category_overrides: {},
  nested_categories_by_material: {},
  nested_materials_by_category: {},
};

function resolveFilterSidebar(rawJson: string | null | undefined): FilterSidebarConfig {
  let parsed: Record<string, unknown> = {};
  if (rawJson) {
    try {
      const data = JSON.parse(rawJson);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        parsed = data as Record<string, unknown>;
      }
    } catch {
      parsed = {};
    }
  }

  const hierarchy_mode =
    typeof parsed.hierarchy_mode === 'string' && VALID_FILTER_HIERARCHIES.has(parsed.hierarchy_mode as FilterHierarchyMode)
      ? (parsed.hierarchy_mode as FilterHierarchyMode)
      : DEFAULT_FILTER_SIDEBAR.hierarchy_mode;

  const reveal_children_on_select =
    typeof parsed.reveal_children_on_select === 'boolean'
      ? parsed.reveal_children_on_select
      : DEFAULT_FILTER_SIDEBAR.reveal_children_on_select;
  const hide_empty_children =
    typeof parsed.hide_empty_children === 'boolean'
      ? parsed.hide_empty_children
      : DEFAULT_FILTER_SIDEBAR.hide_empty_children;
  const show_counts =
    typeof parsed.show_counts === 'boolean' ? parsed.show_counts : DEFAULT_FILTER_SIDEBAR.show_counts;

  const sections: FilterSectionConfig[] = [];
  const seenSections = new Set<FilterSectionId>();
  const defaultSectionMap = new Map(DEFAULT_FILTER_SIDEBAR.sections.map((s) => [s.id, s]));
  if (Array.isArray(parsed.sections)) {
    for (const rawSec of parsed.sections) {
      if (!rawSec || typeof rawSec !== 'object' || Array.isArray(rawSec)) continue;
      const obj = rawSec as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? (obj.id as FilterSectionId) : null;
      if (!id || !VALID_FILTER_SECTION_IDS.has(id) || seenSections.has(id)) continue;
      seenSections.add(id);
      const def = defaultSectionMap.get(id)!;
      const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim().slice(0, 60) : def.title;
      const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled;
      const all_label =
        typeof obj.all_label === 'string' && obj.all_label.trim() ? obj.all_label.trim().slice(0, 60) : def.all_label;
      const in_stock_label =
        typeof obj.in_stock_label === 'string' && obj.in_stock_label.trim()
          ? obj.in_stock_label.trim().slice(0, 60)
          : def.in_stock_label;
      sections.push({ id, title, enabled, all_label, in_stock_label });
    }
  }
  for (const def of DEFAULT_FILTER_SIDEBAR.sections) {
    if (!seenSections.has(def.id)) sections.push({ ...def });
  }

  const materials: FilterMaterialConfig[] = [];
  const seenMaterials = new Set<string>();
  const defaultMatMap = new Map(DEFAULT_FILTER_SIDEBAR.materials.map((m) => [m.value.toLowerCase(), m]));
  if (Array.isArray(parsed.materials)) {
    for (const rawMat of parsed.materials.slice(0, 30)) {
      if (!rawMat || typeof rawMat !== 'object' || Array.isArray(rawMat)) continue;
      const obj = rawMat as Record<string, unknown>;
      const val = sanitizeMaterialName(obj.value);
      if (val.length < 2) continue;
      const key = val.toLowerCase();
      if (seenMaterials.has(key)) continue;
      seenMaterials.add(key);
      const def = defaultMatMap.get(key);
      const canonicalVal = def ? def.value : val;
      const rawLabel = sanitizeMaterialName(obj.label);
      const label = rawLabel.length >= 1 ? rawLabel : (def ? def.label : canonicalVal);
      const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : (def ? def.enabled : true);
      materials.push({ value: canonicalVal, label, enabled });
    }
  }
  for (const def of DEFAULT_FILTER_SIDEBAR.materials) {
    if (!seenMaterials.has(def.value.toLowerCase())) {
      seenMaterials.add(def.value.toLowerCase());
      materials.push({ ...def });
    }
  }
  const configuredMaterialValues = new Set(materials.map((m) => m.value));

  const category_overrides: Record<string, FilterCategoryOverride> = {};
  if (parsed.category_overrides && typeof parsed.category_overrides === 'object' && !Array.isArray(parsed.category_overrides)) {
    const entries = Object.entries(parsed.category_overrides as Record<string, unknown>).slice(0, 50);
    for (const [rawKey, rawVal] of entries) {
      const key = String(rawKey || '').trim().slice(0, 100);
      if (!key || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) continue;
      const obj = rawVal as Record<string, unknown>;
      const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 80) : '';
      const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : true;
      const orderNum = Number(obj.order);
      const order = obj.order !== null && obj.order !== undefined && Number.isFinite(orderNum) ? Math.trunc(orderNum) : null;
      category_overrides[key] = { label, enabled, order };
    }
  }

  const nested_categories_by_material: Record<string, string[]> = {};
  if (
    parsed.nested_categories_by_material &&
    typeof parsed.nested_categories_by_material === 'object' &&
    !Array.isArray(parsed.nested_categories_by_material)
  ) {
    for (const [rawMat, rawList] of Object.entries(parsed.nested_categories_by_material as Record<string, unknown>)) {
      const matKey = sanitizeMaterialName(rawMat);
      if (!configuredMaterialValues.has(matKey) || !Array.isArray(rawList)) continue;
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const item of rawList.slice(0, 50)) {
        const cat = String(item || '').trim().slice(0, 100);
        if (!cat || seen.has(cat)) continue;
        seen.add(cat);
        cleaned.push(cat);
      }
      nested_categories_by_material[matKey] = cleaned;
    }
  }

  const nested_materials_by_category: Record<string, string[]> = {};
  if (
    parsed.nested_materials_by_category &&
    typeof parsed.nested_materials_by_category === 'object' &&
    !Array.isArray(parsed.nested_materials_by_category)
  ) {
    for (const [rawCat, rawList] of Object.entries(parsed.nested_materials_by_category as Record<string, unknown>).slice(0, 50)) {
      const cat = String(rawCat || '').trim().slice(0, 100);
      if (!cat || !Array.isArray(rawList)) continue;
      const seen = new Set<string>();
      const cleaned: string[] = [];
      for (const item of rawList.slice(0, 30)) {
        const mat = sanitizeMaterialName(item);
        if (!configuredMaterialValues.has(mat) || seen.has(mat)) continue;
        seen.add(mat);
        cleaned.push(mat);
      }
      nested_materials_by_category[cat] = cleaned;
    }
  }

  return {
    hierarchy_mode,
    reveal_children_on_select,
    hide_empty_children,
    show_counts,
    sections,
    materials,
    category_overrides,
    nested_categories_by_material,
    nested_materials_by_category,
  };
}

function parseFilterSidebarInput(
  raw: unknown,
  current: FilterSidebarConfig
): { valid: true; value: FilterSidebarConfig } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Invalid filter sidebar configuration.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.hierarchy_mode !== undefined && !VALID_FILTER_HIERARCHIES.has(String(obj.hierarchy_mode) as FilterHierarchyMode)) {
    return { valid: false, error: 'Unsupported filter hierarchy mode.' };
  }
  if (obj.sections !== undefined && (!Array.isArray(obj.sections) || obj.sections.length === 0)) {
    return { valid: false, error: 'Filter sections list cannot be empty.' };
  }
  if (obj.materials !== undefined) {
    if (!Array.isArray(obj.materials) || obj.materials.length === 0) {
      return { valid: false, error: 'At least one material option must be configured.' };
    }
    if (obj.materials.length > 30) {
      return { valid: false, error: 'Up to 30 material options can be configured.' };
    }
    for (const rawMat of obj.materials) {
      if (!rawMat || typeof rawMat !== 'object' || Array.isArray(rawMat)) {
        return { valid: false, error: 'Each material entry must be an object.' };
      }
      const m = rawMat as Record<string, unknown>;
      const val = sanitizeMaterialName(m.value);
      const lbl = sanitizeMaterialName(m.label ?? m.value);
      if (val.length < 2) {
        return { valid: false, error: 'Material name must be at least 2 characters.' };
      }
      if (lbl.length < 2) {
        return { valid: false, error: `Material label for "${val}" must be at least 2 characters.` };
      }
    }
  }

  const resolved = resolveFilterSidebar(
    JSON.stringify({
      ...current,
      ...obj,
    })
  );

  for (const sec of resolved.sections) {
    if (!sec.title || sec.title.length < 2) {
      return { valid: false, error: `Section title for "${sec.id}" must be at least 2 characters.` };
    }
  }
  if (!resolved.sections.some((s) => s.enabled)) {
    return { valid: false, error: 'Keep at least one sidebar filter section visible.' };
  }
  if (!resolved.materials.some((m) => m.enabled)) {
    return { valid: false, error: 'Keep at least one material option visible.' };
  }

  return { valid: true, value: resolved };
}

type PaymentGatewayId = 'cod_only' | 'razorpay' | 'stripe' | 'cashfree' | 'upi_manual';
type DeliveryPartnerId = 'manual' | 'shiprocket' | 'delhivery' | 'bluedart' | 'indiapost';

type StoreIntegrationsConfig = {
  payment_gateway: PaymentGatewayId;
  payment_mode: 'test' | 'live';
  cod_enabled: boolean;
  online_payment_enabled: boolean;
  payment_display_label: string;
  upi_vpa: string;
  delivery_partner: DeliveryPartnerId;
  delivery_mode: 'test' | 'live';
  pickup_pincode: string;
  free_shipping_threshold: number;
  shipping_fee: number;
  estimated_delivery_text: string;
  tracking_url_template: string;
};

const VALID_PAYMENT_GATEWAYS = new Set<PaymentGatewayId>(['cod_only', 'razorpay', 'stripe', 'cashfree', 'upi_manual']);
const VALID_DELIVERY_PARTNERS = new Set<DeliveryPartnerId>(['manual', 'shiprocket', 'delhivery', 'bluedart', 'indiapost']);

const DEFAULT_INTEGRATIONS_CONFIG: StoreIntegrationsConfig = {
  payment_gateway: 'cod_only',
  payment_mode: 'test',
  cod_enabled: true,
  online_payment_enabled: false,
  payment_display_label: 'Cash on Delivery (COD)',
  upi_vpa: '',
  delivery_partner: 'manual',
  delivery_mode: 'test',
  pickup_pincode: '',
  free_shipping_threshold: 1999,
  shipping_fee: 99,
  estimated_delivery_text: '3–6 business days',
  tracking_url_template: '',
};

function sanitizeTrackingTemplate(raw: unknown): { valid: true; value: string } | { valid: false; error: string } {
  const str = String(raw ?? '').trim().slice(0, 255);
  if (!str) return { valid: true, value: '' };
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Tracking URL template must start with https://' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return { valid: false, error: 'Tracking URL host must be a public HTTPS domain.' };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false, error: 'Enter a valid HTTPS tracking URL template (or leave blank).' };
  }
}

function resolveIntegrations(rawJson: string | null | undefined): StoreIntegrationsConfig {
  let parsed: Record<string, unknown> = {};
  if (rawJson) {
    try {
      const data = JSON.parse(rawJson);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        parsed = data as Record<string, unknown>;
      }
    } catch {
      parsed = {};
    }
  }
  const envGwRaw = String(process.env.PAYMENT_GATEWAY_PROVIDER || '').trim().toLowerCase() as PaymentGatewayId;
  const envDefaultGw = VALID_PAYMENT_GATEWAYS.has(envGwRaw) ? envGwRaw : DEFAULT_INTEGRATIONS_CONFIG.payment_gateway;
  const gwRaw = String(parsed.payment_gateway || '').trim() as PaymentGatewayId;
  const payment_gateway = VALID_PAYMENT_GATEWAYS.has(gwRaw) ? gwRaw : envDefaultGw;
  const keyIdForMode = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const envDefaultMode = keyIdForMode.startsWith('rzp_live_') ? 'live' : 'test';
  const payment_mode = parsed.payment_mode === 'live' ? 'live' : (parsed.payment_mode === 'test' ? 'test' : envDefaultMode);
  const cod_enabled = typeof parsed.cod_enabled === 'boolean' ? parsed.cod_enabled : DEFAULT_INTEGRATIONS_CONFIG.cod_enabled;
  const razorpayEnvReady = Boolean(String(process.env.RAZORPAY_KEY_ID || '').trim() && String(process.env.RAZORPAY_KEY_SECRET || '').trim());
  const defaultOnlineEnabled =
    payment_gateway !== 'cod_only' &&
    (payment_gateway !== 'razorpay' || razorpayEnvReady);
  const online_payment_enabled =
    typeof parsed.online_payment_enabled === 'boolean'
      ? parsed.online_payment_enabled
      : defaultOnlineEnabled;
  const defaultLabel =
    online_payment_enabled && payment_gateway === 'razorpay'
      ? 'Razorpay (UPI, Cards, Netbanking) & COD'
      : DEFAULT_INTEGRATIONS_CONFIG.payment_display_label;
  const payment_display_label =
    typeof parsed.payment_display_label === 'string' && parsed.payment_display_label.trim()
      ? parsed.payment_display_label.trim().slice(0, 120)
      : defaultLabel;
  const upi_vpa = typeof parsed.upi_vpa === 'string' ? parsed.upi_vpa.trim().slice(0, 100) : '';

  const envDpRaw = String(process.env.DELIVERY_PARTNER_PROVIDER || '').trim().toLowerCase() as DeliveryPartnerId;
  const envDefaultDp = VALID_DELIVERY_PARTNERS.has(envDpRaw) ? envDpRaw : DEFAULT_INTEGRATIONS_CONFIG.delivery_partner;
  const dpRaw = String(parsed.delivery_partner || '').trim() as DeliveryPartnerId;
  const delivery_partner = VALID_DELIVERY_PARTNERS.has(dpRaw) ? dpRaw : envDefaultDp;
  const delivery_mode = parsed.delivery_mode === 'live' ? 'live' : 'test';
  const pickup_pincode =
    typeof parsed.pickup_pincode === 'string' && /^\d{6}$/.test(parsed.pickup_pincode.trim())
      ? parsed.pickup_pincode.trim()
      : '';
  const freeThresholdRaw = Number(parsed.free_shipping_threshold);
  const free_shipping_threshold =
    Number.isFinite(freeThresholdRaw) && freeThresholdRaw >= 0 && freeThresholdRaw <= 1000000
      ? Math.round(freeThresholdRaw)
      : DEFAULT_INTEGRATIONS_CONFIG.free_shipping_threshold;
  const shipFeeRaw = Number(parsed.shipping_fee);
  const shipping_fee =
    Number.isFinite(shipFeeRaw) && shipFeeRaw >= 0 && shipFeeRaw <= 100000
      ? Math.round(shipFeeRaw)
      : DEFAULT_INTEGRATIONS_CONFIG.shipping_fee;
  const estimated_delivery_text =
    typeof parsed.estimated_delivery_text === 'string' && parsed.estimated_delivery_text.trim()
      ? parsed.estimated_delivery_text.trim().slice(0, 80)
      : DEFAULT_INTEGRATIONS_CONFIG.estimated_delivery_text;
  const tplCheck = sanitizeTrackingTemplate(parsed.tracking_url_template);
  const tracking_url_template = tplCheck.valid ? tplCheck.value : '';

  return {
    payment_gateway,
    payment_mode,
    cod_enabled,
    online_payment_enabled,
    payment_display_label,
    upi_vpa,
    delivery_partner,
    delivery_mode,
    pickup_pincode,
    free_shipping_threshold,
    shipping_fee,
    estimated_delivery_text,
    tracking_url_template,
  };
}

const DEFAULT_LOW_STOCK_THRESHOLD = 5;
const MAX_LOW_STOCK_THRESHOLD = 10000;

type InventoryAlertSettings = {
  low_stock_threshold: number;
  low_stock_alerts_enabled: boolean;
};

function resolveInventoryAlertSettings(rawJson: string | null | undefined): InventoryAlertSettings {
  let parsed: Record<string, unknown> = {};
  if (rawJson) {
    try {
      const data = JSON.parse(rawJson);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        parsed = data as Record<string, unknown>;
      }
    } catch {
      parsed = {};
    }
  }
  const rawThreshold = Number(parsed.low_stock_threshold);
  const low_stock_threshold =
    Number.isInteger(rawThreshold) && rawThreshold >= 1 && rawThreshold <= MAX_LOW_STOCK_THRESHOLD
      ? rawThreshold
      : DEFAULT_LOW_STOCK_THRESHOLD;
  const low_stock_alerts_enabled =
    typeof parsed.low_stock_alerts_enabled === 'boolean' ? parsed.low_stock_alerts_enabled : true;
  return { low_stock_threshold, low_stock_alerts_enabled };
}

function parseIntegrationsInput(
  raw: unknown,
  current: StoreIntegrationsConfig
): { valid: true; value: StoreIntegrationsConfig } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Invalid integrations settings payload.' };
  }
  const obj = raw as Record<string, unknown>;
  const next: StoreIntegrationsConfig = { ...current };

  if (obj.payment_gateway !== undefined) {
    const gw = String(obj.payment_gateway).trim() as PaymentGatewayId;
    if (!VALID_PAYMENT_GATEWAYS.has(gw)) {
      return { valid: false, error: 'Unsupported payment gateway selection.' };
    }
    next.payment_gateway = gw;
  }
  if (obj.payment_mode !== undefined) {
    const mode = String(obj.payment_mode).trim();
    if (mode !== 'test' && mode !== 'live') {
      return { valid: false, error: 'Payment mode must be test or live.' };
    }
    next.payment_mode = mode;
  }
  if (obj.cod_enabled !== undefined) next.cod_enabled = Boolean(obj.cod_enabled);
  if (obj.online_payment_enabled !== undefined) next.online_payment_enabled = Boolean(obj.online_payment_enabled);
  if (obj.payment_display_label !== undefined) {
    const label = String(obj.payment_display_label).trim().slice(0, 120);
    if (label.length < 2) {
      return { valid: false, error: 'Checkout payment display label must be at least 2 characters.' };
    }
    next.payment_display_label = label;
  }
  if (obj.upi_vpa !== undefined) {
    const vpa = String(obj.upi_vpa).trim();
    if (vpa && !/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/.test(vpa)) {
      return { valid: false, error: 'Enter a valid UPI ID (for example, store@okicici) or leave blank.' };
    }
    next.upi_vpa = vpa;
  }
  if (!next.cod_enabled && !next.online_payment_enabled) {
    return { valid: false, error: 'Enable at least one checkout payment option (Cash on Delivery or Online Payment).' };
  }

  if (obj.delivery_partner !== undefined) {
    const dp = String(obj.delivery_partner).trim() as DeliveryPartnerId;
    if (!VALID_DELIVERY_PARTNERS.has(dp)) {
      return { valid: false, error: 'Unsupported delivery partner selection.' };
    }
    next.delivery_partner = dp;
  }
  if (obj.delivery_mode !== undefined) {
    const mode = String(obj.delivery_mode).trim();
    if (mode !== 'test' && mode !== 'live') {
      return { valid: false, error: 'Delivery dispatch mode must be test or live.' };
    }
    next.delivery_mode = mode;
  }
  if (obj.pickup_pincode !== undefined) {
    const pin = String(obj.pickup_pincode).trim();
    if (pin && !/^\d{6}$/.test(pin)) {
      return { valid: false, error: 'Pickup PIN code must be a 6-digit number (or left blank).' };
    }
    next.pickup_pincode = pin;
  }
  if (obj.free_shipping_threshold !== undefined) {
    const num = Number(obj.free_shipping_threshold);
    if (!Number.isFinite(num) || num < 0 || num > 1000000) {
      return { valid: false, error: 'Free delivery threshold must be between ₹0 and ₹10,00,000.' };
    }
    next.free_shipping_threshold = Math.round(num);
  }
  if (obj.shipping_fee !== undefined) {
    const num = Number(obj.shipping_fee);
    if (!Number.isFinite(num) || num < 0 || num > 100000) {
      return { valid: false, error: 'Standard delivery fee must be between ₹0 and ₹1,00,000.' };
    }
    next.shipping_fee = Math.round(num);
  }
  if (obj.estimated_delivery_text !== undefined) {
    const txt = String(obj.estimated_delivery_text).trim().slice(0, 80);
    if (txt.length < 2) {
      return { valid: false, error: 'Estimated delivery window must be at least 2 characters.' };
    }
    next.estimated_delivery_text = txt;
  }
  if (obj.tracking_url_template !== undefined) {
    const tpl = sanitizeTrackingTemplate(obj.tracking_url_template);
    if (!tpl.valid) {
      return { valid: false, error: tpl.error || 'Invalid tracking URL template.' };
    }
    next.tracking_url_template = tpl.value;
  }

  return { valid: true, value: next };
}

function getServerEnvIntegrationsStatus() {
  const hasEnv = (name: string) => Boolean(String(process.env[name] || '').trim());
  const sessionConfigured = isSessionSecretConfigured();
  const sessionSecretLen = String(process.env.SESSION_SECRET || '').trim().length;
  return {
    environment: [
      {
        key: 'APP_ENV',
        configured: hasEnv('APP_ENV'),
        status: APP_ENV,
        summary: APP_ENV === 'local' ? 'Local mode (dev defaults active)' : `Runtime environment: ${APP_ENV}`,
        sensitive: false,
      },
      {
        key: 'AUTH_EMAIL_VERIFICATION',
        configured: hasEnv('AUTH_EMAIL_VERIFICATION') || APP_ENV !== 'local',
        status: AUTH_EMAIL_VERIFICATION ? 'enabled' : 'disabled',
        summary: AUTH_EMAIL_VERIFICATION
          ? 'Email verification enforced for customer sign-in'
          : 'Auto-verified in local mode',
        sensitive: false,
      },
      {
        key: 'SESSION_SECRET',
        configured: sessionConfigured,
        status: sessionSecretLen >= 16 ? 'configured' : sessionConfigured ? 'short' : 'runtime_fallback',
        summary:
          sessionSecretLen >= 16
            ? 'Configured via server secret'
            : sessionConfigured
              ? 'Set in server secret (recommend 32+ chars)'
              : 'Using in-memory runtime signing key',
        sensitive: true,
      },
      {
        key: 'DB_PATH',
        configured: hasEnv('DB_PATH'),
        status: hasEnv('DB_PATH') ? 'configured' : 'default',
        summary: hasEnv('DB_PATH') ? 'Custom database path set in server env' : 'Using default store database',
        sensitive: true,
      },
      {
        key: 'PAYMENT_GATEWAY_PROVIDER',
        configured: hasEnv('PAYMENT_GATEWAY_PROVIDER'),
        status: hasEnv('PAYMENT_GATEWAY_PROVIDER') ? 'configured' : 'default',
        summary: hasEnv('PAYMENT_GATEWAY_PROVIDER')
          ? `Server default: ${String(process.env.PAYMENT_GATEWAY_PROVIDER).trim().toLowerCase()}`
          : 'Controlled via Admin Panel payment selector below',
        sensitive: false,
      },
      {
        key: 'DELIVERY_PARTNER_PROVIDER',
        configured: hasEnv('DELIVERY_PARTNER_PROVIDER'),
        status: hasEnv('DELIVERY_PARTNER_PROVIDER') ? 'configured' : 'default',
        summary: hasEnv('DELIVERY_PARTNER_PROVIDER')
          ? `Server default: ${String(process.env.DELIVERY_PARTNER_PROVIDER).trim().toLowerCase()}`
          : 'Controlled via Admin Panel delivery selector below',
        sensitive: false,
      },
    ],
    payment_gateways: {
      razorpay: {
        label: 'Razorpay',
        configured: hasEnv('RAZORPAY_KEY_ID') && hasEnv('RAZORPAY_KEY_SECRET'),
        keys: [
          { name: 'RAZORPAY_KEY_ID', configured: hasEnv('RAZORPAY_KEY_ID') },
          { name: 'RAZORPAY_KEY_SECRET', configured: hasEnv('RAZORPAY_KEY_SECRET') },
          { name: 'PAYMENT_WEBHOOK_SECRET', configured: hasEnv('PAYMENT_WEBHOOK_SECRET'), optional: true },
        ],
      },
      stripe: {
        label: 'Stripe',
        configured: hasEnv('STRIPE_SECRET_KEY'),
        keys: [
          { name: 'STRIPE_SECRET_KEY', configured: hasEnv('STRIPE_SECRET_KEY') },
          { name: 'PAYMENT_WEBHOOK_SECRET', configured: hasEnv('PAYMENT_WEBHOOK_SECRET'), optional: true },
        ],
      },
      cashfree: {
        label: 'Cashfree Payments',
        configured: hasEnv('CASHFREE_APP_ID') && hasEnv('CASHFREE_SECRET_KEY'),
        keys: [
          { name: 'CASHFREE_APP_ID', configured: hasEnv('CASHFREE_APP_ID') },
          { name: 'CASHFREE_SECRET_KEY', configured: hasEnv('CASHFREE_SECRET_KEY') },
          { name: 'PAYMENT_WEBHOOK_SECRET', configured: hasEnv('PAYMENT_WEBHOOK_SECRET'), optional: true },
        ],
      },
    },
    delivery_partners: {
      shiprocket: {
        label: 'Shiprocket',
        configured: hasEnv('SHIPROCKET_API_EMAIL') && hasEnv('SHIPROCKET_API_PASSWORD'),
        keys: [
          { name: 'SHIPROCKET_API_EMAIL', configured: hasEnv('SHIPROCKET_API_EMAIL') },
          { name: 'SHIPROCKET_API_PASSWORD', configured: hasEnv('SHIPROCKET_API_PASSWORD') },
          { name: 'DELIVERY_WEBHOOK_SECRET', configured: hasEnv('DELIVERY_WEBHOOK_SECRET'), optional: true },
        ],
      },
      delhivery: {
        label: 'Delhivery',
        configured: hasEnv('DELHIVERY_API_TOKEN'),
        keys: [
          { name: 'DELHIVERY_API_TOKEN', configured: hasEnv('DELHIVERY_API_TOKEN') },
          { name: 'DELIVERY_WEBHOOK_SECRET', configured: hasEnv('DELIVERY_WEBHOOK_SECRET'), optional: true },
        ],
      },
      bluedart: {
        label: 'Blue Dart',
        configured: hasEnv('BLUEDART_API_KEY') && hasEnv('BLUEDART_API_SECRET'),
        keys: [
          { name: 'BLUEDART_API_KEY', configured: hasEnv('BLUEDART_API_KEY') },
          { name: 'BLUEDART_API_SECRET', configured: hasEnv('BLUEDART_API_SECRET') },
          { name: 'DELIVERY_WEBHOOK_SECRET', configured: hasEnv('DELIVERY_WEBHOOK_SECRET'), optional: true },
        ],
      },
    },
    email_provider: {
      ...getEmailServiceStatus(),
      keys: [
        { name: 'EMAIL_PROVIDER', configured: hasEnv('EMAIL_PROVIDER'), optional: true },
        { name: 'EMAIL_FROM', configured: hasEnv('EMAIL_FROM'), optional: true },
        { name: 'RESEND_API_KEY', configured: hasEnv('RESEND_API_KEY'), optional: true },
        { name: 'SENDGRID_API_KEY', configured: hasEnv('SENDGRID_API_KEY'), optional: true },
        { name: 'BREVO_API_KEY', configured: hasEnv('BREVO_API_KEY'), optional: true },
        { name: 'POSTMARK_SERVER_TOKEN', configured: hasEnv('POSTMARK_SERVER_TOKEN'), optional: true },
        { name: 'EMAIL_WEBHOOK_URL', configured: hasEnv('EMAIL_WEBHOOK_URL'), optional: true },
      ],
    },
  };
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function getHexLuminance(hex: string): number {
  const clean = hex.trim().slice(1);
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLin(parseInt(clean.slice(0, 2), 16));
  const g = toLin(parseInt(clean.slice(2, 4), 16));
  const b = toLin(parseInt(clean.slice(4, 6), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isDarkHexColor(value: unknown): boolean {
  return isValidHexColor(value) && getHexLuminance(value) <= 0.18;
}

function sanitizeLogoPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const val = raw.trim();
  if (!val || val.length > 255 || val.includes('..') || val.includes('\\')) return null;
  if (val === DEFAULT_LOGO_PATH) return val;
  if (/^\/uploads\/branding\/[a-zA-Z0-9._-]+$/.test(val)) return val;
  if (/^\/assets\/[a-zA-Z0-9._/-]+$/.test(val)) return val;
  return null;
}

function resolveThemeConfig(preset: string, rawJson: string | null | undefined): StoreThemeConfig {
  const base = STORE_THEME_PRESETS[preset] || STORE_THEME_PRESETS.heritage;
  let parsed: Record<string, unknown> = {};
  if (rawJson) {
    try {
      const data = JSON.parse(rawJson);
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        parsed = data as Record<string, unknown>;
      }
    } catch {
      parsed = {};
    }
  }
  const merged: StoreThemeConfig = { ...base };
  for (const key of THEME_COLOR_KEYS) {
    const val = parsed[key];
    if (isValidHexColor(val)) {
      merged[key] = val.trim().toLowerCase();
    }
  }
  if (typeof parsed.display_font === 'string' && VALID_DISPLAY_FONTS.has(parsed.display_font)) {
    merged.display_font = parsed.display_font;
  }
  if (typeof parsed.body_font === 'string' && VALID_BODY_FONTS.has(parsed.body_font)) {
    merged.body_font = parsed.body_font;
  }
  if (typeof parsed.body_size === 'string' && VALID_BODY_SIZES.has(parsed.body_size)) {
    merged.body_size = parsed.body_size;
  }
  if (typeof parsed.heading_weight === 'string' && VALID_HEADING_WEIGHTS.has(parsed.heading_weight)) {
    merged.heading_weight = parsed.heading_weight;
  }
  if (typeof parsed.product_image_ratio === 'string' && VALID_PRODUCT_RATIOS.has(parsed.product_image_ratio)) {
    merged.product_image_ratio = parsed.product_image_ratio;
  }
  if (typeof parsed.product_image_fit === 'string' && VALID_IMAGE_FITS.has(parsed.product_image_fit)) {
    merged.product_image_fit = parsed.product_image_fit;
  }
  if (typeof parsed.hero_image_ratio === 'string' && VALID_HERO_RATIOS.has(parsed.hero_image_ratio)) {
    merged.hero_image_ratio = parsed.hero_image_ratio;
  }
  if (typeof parsed.banner_image_ratio === 'string' && VALID_BANNER_RATIOS.has(parsed.banner_image_ratio)) {
    merged.banner_image_ratio = parsed.banner_image_ratio;
  }
  if (typeof parsed.category_image_ratio === 'string' && VALID_CATEGORY_RATIOS.has(parsed.category_image_ratio)) {
    merged.category_image_ratio = parsed.category_image_ratio;
  }
  const safeLogoPath = sanitizeLogoPath(parsed.logo_path);
  if (safeLogoPath) {
    merged.logo_path = safeLogoPath;
  }
  if (typeof parsed.logo_alt === 'string' && parsed.logo_alt.trim()) {
    merged.logo_alt = parsed.logo_alt.trim().slice(0, 120);
  }
  if (typeof parsed.logo_image_ratio === 'string' && VALID_LOGO_RATIOS.has(parsed.logo_image_ratio)) {
    merged.logo_image_ratio = parsed.logo_image_ratio;
  }
  if (typeof parsed.logo_image_fit === 'string' && VALID_IMAGE_FITS.has(parsed.logo_image_fit)) {
    merged.logo_image_fit = parsed.logo_image_fit;
  }
  if (!isDarkHexColor(merged.header_bg)) {
    merged.header_bg = isDarkHexColor(base.header_bg) ? base.header_bg : '#13332c';
  }
  if (isDarkHexColor(merged.header_text)) {
    merged.header_text = !isDarkHexColor(base.header_text) ? base.header_text : '#f8f5ec';
  }
  return merged;
}

const ORDER_STATES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'] as const;
const TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'processing', 'shipped', 'delivered', 'cancelled'],
  confirmed: ['processing', 'shipped', 'delivered', 'cancelled'],
  processing: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const uploadBannerMedia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

function detectImageExtension(buffer: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return '.png';
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

function detectMediaExtension(
  buffer: Buffer
): { ext: '.jpg' | '.png' | '.webp' | '.mp4' | '.webm'; mediaType: 'image' | 'video' } | null {
  const imgExt = detectImageExtension(buffer);
  if (imgExt) return { ext: imgExt, mediaType: 'image' };
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { ext: '.webm', mediaType: 'video' };
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { ext: '.mp4', mediaType: 'video' };
  }
  return null;
}

function sanitizeBannerTargetUrl(raw: unknown, fallback = '/#productsSection'): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return fallback;
  if (val.startsWith('#') && val.length <= 120) return val;
  if (val.startsWith('/') && !val.startsWith('//') && val.length <= 255) return val;
  return fallback;
}

function fail(res: Response, status: number, code: string, message: string) {
  return res.status(status).json({ success: false, error: { code, message } });
}

function ok(res: Response, data: unknown, extra: Record<string, unknown> = {}) {
  return res.json({ success: true, data, ...extra });
}

function sendDevEmail(recipientEmail: string, subject: string, body: string): void {
  void sendEmailWithProvider({
    to: recipientEmail,
    subject,
    text: body,
    eventType: 'system',
  });
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 190;
}

function isValidIndianPhone(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(phone);
}

function parseDob(raw: unknown): { valid: boolean; value: string | null; error?: string } {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return { valid: true, value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { valid: false, value: null, error: 'Please enter a valid date of birth (YYYY-MM-DD).' };
  }
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { valid: false, value: null, error: 'Please enter a real calendar date of birth.' };
  }
  const now = new Date();
  if (y < 1920 || dt.getTime() > now.getTime()) {
    return { valid: false, value: null, error: 'Date of birth cannot be in the future or before 1920.' };
  }
  return { valid: true, value: s };
}

function parseMarketingOptIn(raw: unknown, fallback = 1): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw === 'boolean') return raw ? 1 : 0;
  const s = String(raw).trim().toLowerCase();
  if (['0', 'false', 'no', 'off', 'unsubscribed'].includes(s)) return 0;
  if (['1', 'true', 'yes', 'on', 'subscribed'].includes(s)) return 1;
  return fallback;
}

function parseDisplayOrder(raw: unknown): { valid: boolean; value: number | null } {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { valid: true, value: null };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0 || num > 999999) {
    return { valid: false, value: null };
  }
  return { valid: true, value: num };
}

function formatPublicProduct(row: Record<string, unknown>) {
  const reviewCount = Number(row.review_count || 0);
  const avgRating = row.avg_rating != null ? Number(row.avg_rating) : null;
  return {
    id: Number(row.id),
    name: row.name,
    slug: row.slug,
    category: row.category_name,
    material: row.metal_type,
    size: row.size_label,
    sku: row.sku,
    price: Number(row.price),
    oldPrice: row.compare_at_price ? Number(row.compare_at_price) : null,
    stock: Number(row.stock),
    badge: row.badge ? String(row.badge) : '',
    description: row.description,
    image: row.primary_image || null,
    image_alt: row.primary_image_alt || row.name,
    featured: Boolean(row.featured),
    whatsapp_enabled: Boolean(row.whatsapp_enabled),
    rating: reviewCount > 0 && avgRating != null ? Math.round(avgRating * 10) / 10 : null,
    reviews: reviewCount,
    created_at: row.created_at,
  };
}

async function startServer() {
  const db = initDb();
  const app = express();
  app.set('trust proxy', 1);

  app.use(cookieParser());

  const resolvePublicAppUrl = (req: Request): string => {
    const configured = String(process.env.APP_URL || '').trim();
    if (configured && configured !== 'MY_APP_URL' && /^https?:\/\//i.test(configured)) {
      return configured.replace(/\/+$/, '');
    }
    const host = String(req.get('host') || '').trim();
    if (host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
      const proto = req.protocol === 'https' ? 'https' : 'http';
      return `${proto}://${host}`;
    }
    return 'http://localhost:3000';
  };

  // Razorpay Webhook (raw body + HMAC-SHA256 verification before express.json and CSRF)
  app.post(
    '/api/payments/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const signatureHeader = String(req.header('x-razorpay-signature') || '');
        const result = await processRazorpayWebhook({
          db,
          rawBody,
          signatureHeader,
          appUrl: resolvePublicAppUrl(req),
        });
        return ok(res, result);
      } catch (err) {
        if (err instanceof CommercePaymentError) {
          return fail(res, err.status, err.code, err.message);
        }
        return fail(res, 500, 'WEBHOOK_ERROR', 'Could not process Razorpay webhook.');
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  // Static uploaded media (never executable, strict nosniff)
  const uploadsRoot = path.resolve(process.cwd(), 'data/uploads');
  const brandingUploadsRoot = path.join(uploadsRoot, 'branding');
  fs.mkdirSync(brandingUploadsRoot, { recursive: true });
  const removeOldBrandingLogo = (logoPath: unknown) => {
    if (typeof logoPath !== 'string' || !logoPath.startsWith('/uploads/branding/')) return;
    const rel = logoPath.replace(/^\/uploads\//, '');
    const resolved = path.resolve(uploadsRoot, rel);
    if (resolved.startsWith(brandingUploadsRoot + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  };
  app.use('/uploads', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use('/uploads', express.static(uploadsRoot, { fallthrough: false }));
  app.use('/uploads', (_err: unknown, _req: Request, res: Response, _next: unknown) => {
    res.status(404).end();
  });

  // Prevent browser/proxy caching on all API endpoints so storefront always receives fresh admin updates
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Attach session & enforce CSRF on API mutations
  app.use('/api', attachSession);
  app.use('/api', requireCsrf);

  // Health & CSRF
  app.get('/api/health', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      ok(res, { status: 'ok', env: APP_ENV, timestamp: new Date().toISOString() });
    } catch {
      fail(res, 500, 'DB_ERROR', 'Service unavailable.');
    }
  });

  app.get('/api/csrf', (req, res) => {
    const session = (req as RequestWithAuth).authSession!;
    ok(res, { token: session.csrfToken, sessionToken: session.rawToken || null });
  });

  // Public Store Settings
  app.get('/api/store-settings', (_req, res) => {
    const row = db
      .prepare('SELECT theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json, integrations_json, updated_at FROM store_settings WHERE id = 1')
      .get() as
      | { theme_preset: string; theme_config_json: string; whatsapp_number: string; trust_strip_json: string; filter_sidebar_json: string; integrations_json: string; updated_at: string }
      | undefined;
    const preset = row?.theme_preset || 'heritage';
    const theme_config = resolveThemeConfig(preset, row?.theme_config_json);
    const trust_strip = resolveTrustStrip(row?.trust_strip_json);
    const filter_sidebar = resolveFilterSidebar(row?.filter_sidebar_json);
    const integrations = resolveIntegrations(row?.integrations_json);
    ok(res, {
      theme_preset: preset,
      theme_config,
      whatsapp_number: row?.whatsapp_number || '',
      trust_strip,
      filter_sidebar,
      integrations,
      updated_at: row?.updated_at,
    });
  });

  app.get('/api/payments/config', (_req, res) => {
    const row = db
      .prepare('SELECT integrations_json FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string } | undefined;
    const integrations = resolveIntegrations(row?.integrations_json);
    const serverStatus = getServerEnvIntegrationsStatus();
    const gwMap = serverStatus.payment_gateways as Record<string, { label: string; configured: boolean }>;
    const gatewayReady =
      integrations.payment_gateway === 'cod_only' ||
      integrations.payment_gateway === 'upi_manual' ||
      Boolean(gwMap[integrations.payment_gateway]?.configured);
    const rzpEnv = getRazorpayEnvConfig();
    ok(res, {
      active_provider: integrations.payment_gateway,
      mode: integrations.payment_mode,
      cod_enabled: integrations.cod_enabled,
      online_payment_enabled: integrations.online_payment_enabled,
      payment_display_label: integrations.payment_display_label,
      upi_vpa: integrations.upi_vpa,
      gateway_ready: gatewayReady,
      webhook_configured: rzpEnv.webhookConfigured,
    });
  });

  // Public Categories
  app.get('/api/categories', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, name, slug, description, image_path, image_alt, display_order, status, updated_at
         FROM categories
         WHERE status = 'active'
         ORDER BY display_order ASC, id ASC`
      )
      .all();
    ok(res, rows);
  });

  // Public Filter Facet Counts (material x category x stock)
  app.get('/api/filter-facets', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT c.name AS category, p.metal_type AS material,
                CASE WHEN p.stock > 0 THEN 1 ELSE 0 END AS in_stock,
                COUNT(*) AS count
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published' AND c.status = 'active'
         GROUP BY c.name, p.metal_type, CASE WHEN p.stock > 0 THEN 1 ELSE 0 END`
      )
      .all();
    ok(res, rows);
  });

  // Public Hero Banner
  app.get('/api/hero-banner', (_req, res) => {
    const row = (db.prepare('SELECT * FROM hero_banner WHERE id = 1').get() as Record<string, unknown> | undefined) || {};
    const slides = db
      .prepare(
        `SELECT id, media_type, media_path, media_alt, title, subtitle, cta_label, target_url, sort_order, status, updated_at
         FROM hero_slides
         WHERE status = 'active'
         ORDER BY sort_order ASC, id ASC`
      )
      .all();
    ok(res, { ...row, slides });
  });

  // Public Banners
  app.get('/api/banners', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, title, media_type, image_path, alt_text, target_url, cta_label, is_festive, starts_at, ends_at, sort_order, status
         FROM banners
         WHERE status = 'active'
         ORDER BY sort_order ASC, id DESC`
      )
      .all();
    ok(res, rows);
  });

  // Public Published Products
  app.get('/api/products', (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 48));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const material = typeof req.query.material === 'string' ? req.query.material.trim() : '';

    const where: string[] = [`p.status = 'published'`, `c.status = 'active'`];
    const params: Array<string | number> = [];

    if (category && category !== 'All') {
      where.push('(c.name = ? OR c.slug = ?)');
      params.push(category, category);
    }
    if (material && material !== 'All') {
      where.push('p.metal_type = ?');
      params.push(material);
    }
    if (q) {
      const terms = q.split(/\s+/).filter(Boolean);
      for (const term of terms) {
        const like = `%${term}%`;
        where.push(
          `(LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(p.metal_type) LIKE ? OR LOWER(p.size_label) LIKE ? OR LOWER(c.name) LIKE ?)`
        );
        params.push(like, like, like, like, like, like);
      }
    }

    const whereSql = where.join(' AND ');
    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM products p JOIN categories c ON c.id = p.category_id WHERE ${whereSql}`)
      .get(...params) as { total: number };

    const rows = db
      .prepare(
        `SELECT p.*, c.name AS category_name,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image,
                (SELECT pi.alt_text FROM product_images pi WHERE pi.product_id = p.id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_alt,
                (SELECT ROUND(AVG(pr.rating), 1) FROM product_reviews pr WHERE pr.product_id = p.id) AS avg_rating,
                (SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id) AS review_count
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE ${whereSql}
         ORDER BY CASE WHEN p.display_order IS NULL THEN 1 ELSE 0 END ASC, p.display_order ASC, p.featured DESC, p.id ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset) as Array<Record<string, unknown>>;

    ok(res, rows.map(formatPublicProduct), { meta: { total: Number(countRow.total) } });
  });

  function getProductReviewPayload(productId: number) {
    const reviewsList = db
      .prepare(
        `SELECT id, reviewer_name, rating, title, comment, verified_purchase, created_at
         FROM product_reviews
         WHERE product_id = ?
         ORDER BY id DESC
         LIMIT 30`
      )
      .all(productId) as Array<Record<string, unknown>>;

    const agg = db
      .prepare(
        `SELECT COUNT(*) AS count, ROUND(AVG(rating), 1) AS avg_rating,
                SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) AS s5,
                SUM(CASE WHEN rating = 4 THEN 1 ELSE 0 END) AS s4,
                SUM(CASE WHEN rating = 3 THEN 1 ELSE 0 END) AS s3,
                SUM(CASE WHEN rating = 2 THEN 1 ELSE 0 END) AS s2,
                SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) AS s1
         FROM product_reviews
         WHERE product_id = ?`
      )
      .get(productId) as Record<string, unknown>;

    const count = Number(agg?.count || 0);
    return {
      rating: count > 0 && agg?.avg_rating != null ? Number(agg.avg_rating) : null,
      reviews: count,
      rating_breakdown: {
        5: Number(agg?.s5 || 0),
        4: Number(agg?.s4 || 0),
        3: Number(agg?.s3 || 0),
        2: Number(agg?.s2 || 0),
        1: Number(agg?.s1 || 0),
      },
      reviews_list: reviewsList.map((r) => ({
        id: Number(r.id),
        reviewer_name: String(r.reviewer_name || 'Customer'),
        rating: Number(r.rating),
        title: String(r.title || ''),
        comment: String(r.comment || ''),
        verified_purchase: Boolean(r.verified_purchase),
        created_at: r.created_at,
      })),
    };
  }

  app.get('/api/products/:id', (req, res) => {
    const idParam = String(req.params.id || '').trim();
    const isNum = /^\d+$/.test(idParam);
    const row = db
      .prepare(
        `SELECT p.*, c.name AS category_name,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image,
                (SELECT pi.alt_text FROM product_images pi WHERE pi.product_id = p.id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_alt,
                (SELECT ROUND(AVG(pr.rating), 1) FROM product_reviews pr WHERE pr.product_id = p.id) AS avg_rating,
                (SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id) AS review_count
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published' AND c.status = 'active' AND ${isNum ? 'p.id = ?' : 'p.slug = ?'}`
      )
      .get(isNum ? Number(idParam) : idParam) as Record<string, unknown> | undefined;

    if (!row) {
      return fail(res, 404, 'NOT_FOUND', 'Product not found.');
    }
    const productId = Number(row.id);
    const images = db
      .prepare(
        `SELECT id, image_path, alt_text, sort_order
         FROM product_images
         WHERE product_id = ? AND status = 'active'
         ORDER BY sort_order ASC, id ASC`
      )
      .all(productId);

    const similarRows = db
      .prepare(
        `SELECT p.*, c.name AS category_name,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = p.id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image,
                (SELECT pi.alt_text FROM product_images pi WHERE pi.product_id = p.id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS primary_image_alt,
                (SELECT ROUND(AVG(pr.rating), 1) FROM product_reviews pr WHERE pr.product_id = p.id) AS avg_rating,
                (SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id) AS review_count
         FROM products p
         JOIN categories c ON c.id = p.category_id
         WHERE p.status = 'published' AND c.status = 'active' AND p.id != ?
         ORDER BY
           CASE WHEN p.category_id = ? THEN 0 ELSE 1 END ASC,
           CASE WHEN p.metal_type = ? THEN 0 ELSE 1 END ASC,
           CASE WHEN p.display_order IS NULL THEN 1 ELSE 0 END ASC,
           p.display_order ASC,
           p.featured DESC,
           p.id ASC
         LIMIT 6`
      )
      .all(productId, Number(row.category_id), String(row.metal_type || '')) as Array<Record<string, unknown>>;

    const reviewPayload = getProductReviewPayload(productId);

    return ok(res, {
      ...formatPublicProduct(row),
      images,
      ...reviewPayload,
      similar_products: similarRows.map(formatPublicProduct),
    });
  });

  app.post('/api/products/:id/reviews', requireAuth, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    if (!checkRateLimit('product_review', String(actor.id), 10, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many review submissions. Please try again shortly.');
    }
    const idParam = String(req.params.id || '').trim();
    if (!/^\d+$/.test(idParam)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid product ID.');
    }
    const productId = Number(idParam);
    const prod = db
      .prepare(`SELECT id FROM products WHERE id = ? AND status = 'published'`)
      .get(productId) as { id: number } | undefined;
    if (!prod) {
      return fail(res, 404, 'NOT_FOUND', 'Product not found.');
    }

    const rawName = typeof req.body?.reviewer_name === 'string' ? req.body.reviewer_name.trim() : '';
    const reviewerName = rawName || String(actor.name || '').trim();
    const ratingRaw = Number(req.body?.rating);
    const rating = Number.isInteger(ratingRaw) ? ratingRaw : Math.floor(ratingRaw);
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';

    if (reviewerName.length < 2 || reviewerName.length > 80) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter your name (2–80 characters).');
    }
    if (!Number.isInteger(ratingRaw) || rating < 1 || rating > 5) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please select a star rating from 1 to 5.');
    }
    if (comment.length < 5 || comment.length > 1000) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please write a review comment (5–1000 characters).');
    }

    let verifiedPurchase = 0;
    const bought = db
      .prepare(
        `SELECT 1 FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id = ? AND oi.product_id = ? AND o.fulfilment_status != 'cancelled'
         LIMIT 1`
      )
      .get(actor.id, productId);
    if (bought) verifiedPurchase = 1;

    const inserted = db
      .prepare(
        `INSERT INTO product_reviews (product_id, user_id, reviewer_name, rating, title, comment, verified_purchase)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(productId, actor.id, reviewerName, rating, title, comment, verifiedPurchase);

    const reviewId = Number(inserted.lastInsertRowid);
    writeAuditLog(actor.id, 'product.review_submitted', 'product_review', reviewId, {
      product_id: productId,
      rating,
      verified_purchase: Boolean(verifiedPurchase),
    });

    const payload = getProductReviewPayload(productId);
    const createdReview = payload.reviews_list.find((r) => r.id === reviewId) || null;
    res.status(201);
    return ok(res, { review: createdReview, ...payload });
  });

  // Auth routes
  app.post('/api/auth/register', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit('register', ip, 10, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many registration attempts. Please try again shortly.');
    }

    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').replace(/\D/g, '');
    const password = String(req.body?.password || '');
    const city = String(req.body?.city || '').trim().slice(0, 100);
    const dobParsed = parseDob(req.body?.dob);
    const marketingOptIn = parseMarketingOptIn(req.body?.marketing_opt_in, 1);

    if (name.length < 2 || name.length > 120) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter your full name (at least 2 characters).');
    }
    if (!isValidEmail(email)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter a valid email address.');
    }
    if (!isValidIndianPhone(phone)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter a valid 10-digit Indian mobile number.');
    }
    if (!dobParsed.valid) {
      return fail(res, 400, 'VALIDATION_ERROR', dobParsed.error || 'Please enter a valid date of birth.');
    }
    if (password.length < 10) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Password must be at least 10 characters long.');
    }

    const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existingEmail) {
      return fail(res, 409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }
    const existingPhone = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
    if (existingPhone) {
      return fail(res, 409, 'PHONE_EXISTS', 'An account with this mobile number already exists.');
    }

    const verifiedAt = AUTH_EMAIL_VERIFICATION ? null : new Date().toISOString();
    const insertRes = db
      .prepare(
        `INSERT INTO users (name, email, phone, dob, city, marketing_opt_in, marketing_updated_at, password_hash, email_verified_at, status)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, 'active')`
      )
      .run(name, email, phone, dobParsed.value, city, marketingOptIn, hashPassword(password), verifiedAt);
    const userId = Number(insertRes.lastInsertRowid);

    const customerRole = db.prepare(`SELECT id FROM roles WHERE name = 'customer'`).get() as { id: number };
    db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, customerRole.id);

    if (AUTH_EMAIL_VERIFICATION) {
      const code = String(crypto.randomInt(100000, 1000000));
      db.prepare(
        `INSERT INTO otp_challenges (contact, purpose, code_hash, expires_at)
         VALUES (?, 'verify_email', ?, datetime('now', '+15 minutes'))`
      ).run(email, hashToken(code));
      sendDevEmail(email, '24 Karat Metals — Verify your email', `Your verification code is: ${code}`);
      return ok(res, { verification_required: true });
    }

    const rotated = rotateSessionUser(req, res, userId);
    return ok(res, {
      verification_required: false,
      user: {
        id: userId,
        name,
        email,
        phone,
        dob: dobParsed.value,
        city,
        marketing_opt_in: marketingOptIn,
        role: 'customer',
      },
      csrfToken: rotated.csrfToken,
      sessionToken: rotated.sessionToken,
    });
  });

  app.post('/api/auth/verify-email', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    if (!checkRateLimit('verify-email', email || getClientIp(req), 10, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many verification attempts. Request a new code.');
    }

    const challenge = db
      .prepare(
        `SELECT id, code_hash, attempts FROM otp_challenges
         WHERE contact = ? AND purpose = 'verify_email' AND consumed_at IS NULL AND expires_at > datetime('now')
         ORDER BY id DESC LIMIT 1`
      )
      .get(email) as { id: number; code_hash: string; attempts: number } | undefined;

    if (!challenge || challenge.attempts >= 5) {
      return fail(res, 400, 'OTP_INVALID', 'Verification code is invalid or expired.');
    }

    if (hashToken(code) !== challenge.code_hash) {
      db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challenge.id);
      return fail(res, 400, 'OTP_INVALID', 'Verification code is incorrect.');
    }

    db.prepare(`UPDATE otp_challenges SET consumed_at = datetime('now') WHERE id = ?`).run(challenge.id);
    db.prepare(`UPDATE users SET email_verified_at = datetime('now'), updated_at = datetime('now') WHERE email = ?`).run(
      email
    );
    const user = db
      .prepare('SELECT id, name, email, phone, dob, COALESCE(city, \'\') AS city, COALESCE(marketing_opt_in, 1) AS marketing_opt_in FROM users WHERE email = ?')
      .get(email) as {
      id: number;
      name: string;
      email: string;
      phone: string | null;
      dob: string | null;
      city: string;
      marketing_opt_in: number;
    };
    const rotated = rotateSessionUser(req, res, user.id);
    return ok(res, {
      user: { ...user, role: 'customer' },
      csrfToken: rotated.csrfToken,
      sessionToken: rotated.sessionToken,
    });
  });

  app.post('/api/auth/otp/resend', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!checkRateLimit('otp-resend', email || getClientIp(req), 5, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Please wait before requesting another code.');
    }
    const user = db.prepare('SELECT id, email_verified_at FROM users WHERE email = ?').get(email) as
      | { id: number; email_verified_at: string | null }
      | undefined;
    if (user && !user.email_verified_at) {
      const code = String(crypto.randomInt(100000, 1000000));
      db.prepare(
        `INSERT INTO otp_challenges (contact, purpose, code_hash, expires_at)
         VALUES (?, 'verify_email', ?, datetime('now', '+15 minutes'))`
      ).run(email, hashToken(code));
      sendDevEmail(email, '24 Karat Metals — New verification code', `Your verification code is: ${code}`);
    }
    return ok(res, { sent: true });
  });

  app.post('/api/auth/password/forgot', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!checkRateLimit('pw-forgot', getClientIp(req), 6, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many reset requests. Please try again later.');
    }
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
    if (user) {
      const code = String(crypto.randomInt(100000, 1000000));
      db.prepare(
        `INSERT INTO otp_challenges (contact, purpose, code_hash, expires_at)
         VALUES (?, 'password_reset', ?, datetime('now', '+15 minutes'))`
      ).run(email, hashToken(code));
      sendDevEmail(email, '24 Karat Metals — Password reset code', `Your password reset code is: ${code}`);
    }
    return ok(res, { sent: true });
  });

  app.post('/api/auth/password/reset', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const password = String(req.body?.password || '');

    if (!checkRateLimit('pw-reset', email || getClientIp(req), 8, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many reset attempts. Request a new code.');
    }
    if (password.length < 10) {
      return fail(res, 400, 'VALIDATION_ERROR', 'New password must be at least 10 characters.');
    }

    const challenge = db
      .prepare(
        `SELECT id, code_hash, attempts FROM otp_challenges
         WHERE contact = ? AND purpose = 'password_reset' AND consumed_at IS NULL AND expires_at > datetime('now')
         ORDER BY id DESC LIMIT 1`
      )
      .get(email) as { id: number; code_hash: string; attempts: number } | undefined;

    if (!challenge || challenge.attempts >= 5 || hashToken(code) !== challenge.code_hash) {
      if (challenge) {
        db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challenge.id);
      }
      return fail(res, 400, 'OTP_INVALID', 'Reset code is invalid or expired.');
    }

    db.prepare(`UPDATE otp_challenges SET consumed_at = datetime('now') WHERE id = ?`).run(challenge.id);
    db.prepare(
      `UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, datetime('now')), updated_at = datetime('now')
       WHERE email = ?`
    ).run(hashPassword(password), email);
    return ok(res, { updated: true });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const ip = getClientIp(req);

    if (!checkRateLimit('login', `${ip}:${email}`, 12, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many sign-in attempts. Please wait a few minutes.');
    }

    const row = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.phone, u.dob, COALESCE(u.city, '') AS city,
                COALESCE(u.marketing_opt_in, 1) AS marketing_opt_in,
                u.password_hash, u.email_verified_at, u.status,
                COALESCE(
                  (SELECT r.name FROM user_roles ur JOIN roles r ON r.id = ur.role_id
                   WHERE ur.user_id = u.id
                   ORDER BY CASE r.name WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END
                   LIMIT 1),
                  'customer'
                ) AS role
         FROM users u WHERE u.email = ?`
      )
      .get(email) as
      | {
          id: number;
          name: string;
          email: string;
          phone: string | null;
          dob: string | null;
          city: string;
          marketing_opt_in: number;
          password_hash: string;
          email_verified_at: string | null;
          status: string;
          role: string;
        }
      | undefined;

    if (!row || row.status !== 'active' || !verifyPassword(password, row.password_hash)) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Incorrect email address or password.');
    }

    if (AUTH_EMAIL_VERIFICATION && !row.email_verified_at) {
      return fail(res, 403, 'EMAIL_UNVERIFIED', 'Please verify your email address before signing in.');
    }

    const rotated = rotateSessionUser(req, res, row.id);
    return ok(res, {
      user: {
        id: Number(row.id),
        name: row.name,
        email: row.email,
        phone: row.phone,
        dob: row.dob || null,
        city: row.city || '',
        marketing_opt_in: Number(row.marketing_opt_in ?? 1),
        role: row.role,
      },
      csrfToken: rotated.csrfToken,
      sessionToken: rotated.sessionToken,
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const session = (req as RequestWithAuth).authSession;
    if (session) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(session.id);
    }
    clearSessionCookie(req, res);
    ok(res, { logged_out: true });
  });

  // Customer Profile, Cart, Addresses, Orders
  app.get('/api/me', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    ok(res, { user });
  });

  app.patch('/api/me', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const name = String(req.body?.name || '').trim();
    const phone = String(req.body?.phone || '').replace(/\D/g, '');
    const city = String(req.body?.city || '').trim().slice(0, 100);
    const dobParsed = parseDob(req.body?.dob);
    const marketingOptIn = parseMarketingOptIn(req.body?.marketing_opt_in, user.marketing_opt_in ?? 1);

    if (name.length < 2 || name.length > 120) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Name must be between 2 and 120 characters.');
    }
    if (!isValidIndianPhone(phone)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter a valid 10-digit Indian mobile number.');
    }
    if (!dobParsed.valid) {
      return fail(res, 400, 'VALIDATION_ERROR', dobParsed.error || 'Please enter a valid date of birth.');
    }
    const conflict = db.prepare('SELECT id FROM users WHERE phone = ? AND id != ?').get(phone, user.id);
    if (conflict) {
      return fail(res, 409, 'PHONE_EXISTS', 'That mobile number is already associated with another account.');
    }
    db.prepare(
      `UPDATE users
       SET name = ?, phone = ?, dob = ?, city = ?, marketing_opt_in = ?, marketing_updated_at = datetime('now'), updated_at = datetime('now')
       WHERE id = ?`
    ).run(name, phone, dobParsed.value, city, marketingOptIn, user.id);
    ok(res, {
      user: {
        ...user,
        name,
        phone,
        dob: dobParsed.value,
        city,
        marketing_opt_in: marketingOptIn,
      },
    });
  });

  app.post('/api/promotions/subscribe', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit('promo-subscribe', ip, 12, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many subscription attempts. Please try again shortly.');
    }
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').replace(/\D/g, '').slice(0, 15);
    const city = String(req.body?.city || '').trim().slice(0, 100);
    const dobParsed = parseDob(req.body?.dob);

    if (name.length < 2 || name.length > 120) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter your name (at least 2 characters).');
    }
    if (!isValidEmail(email)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter a valid email address.');
    }
    if (!dobParsed.value) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter your date of birth for birthday & festive offers.');
    }
    if (!dobParsed.valid) {
      return fail(res, 400, 'VALIDATION_ERROR', dobParsed.error || 'Please enter a valid date of birth.');
    }
    if (phone && !isValidIndianPhone(phone)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'If providing a mobile number, please enter a valid 10-digit Indian mobile number.');
    }

    db.prepare(
      `INSERT INTO promotional_subscribers (name, email, phone, dob, city, source, status, updated_at)
       VALUES (?, ?, ?, ?, ?, 'newsletter', 'subscribed', datetime('now'))
       ON CONFLICT(email) DO UPDATE SET
         name = excluded.name,
         phone = CASE WHEN excluded.phone != '' THEN excluded.phone ELSE promotional_subscribers.phone END,
         dob = COALESCE(excluded.dob, promotional_subscribers.dob),
         city = CASE WHEN excluded.city != '' THEN excluded.city ELSE promotional_subscribers.city END,
         status = 'subscribed',
         updated_at = datetime('now')`
    ).run(name, email, phone, dobParsed.value, city);

    const signedIn = (req as RequestWithAuth).authSession?.user;
    if (signedIn && signedIn.email.toLowerCase() === email) {
      db.prepare(
        `UPDATE users
         SET dob = COALESCE(?, dob),
             city = CASE WHEN ? != '' THEN ? ELSE city END,
             marketing_opt_in = 1,
             marketing_updated_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(dobParsed.value, city, city, signedIn.id);
    }

    return ok(res, {
      subscribed: true,
      email,
      name,
      dob: dobParsed.value,
      city,
    });
  });

  app.get('/api/me/cart', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(user.id) as { id: number } | undefined;
    if (!cart) return ok(res, []);

    const items = db
      .prepare(
        `SELECT ci.product_id, ci.quantity, ci.variant, p.size_label AS size
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
         JOIN categories c ON c.id = p.category_id
         WHERE ci.cart_id = ? AND p.status = 'published' AND c.status = 'active'`
      )
      .all(cart.id);
    return ok(res, items);
  });

  app.put('/api/me/cart', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    let cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(user.id) as { id: number } | undefined;
    if (!cart) {
      const inserted = db.prepare('INSERT INTO carts (user_id) VALUES (?)').run(user.id);
      cart = { id: Number(inserted.lastInsertRowid) };
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
      const insertItem = db.prepare(
        `INSERT INTO cart_items (cart_id, product_id, quantity, variant)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(cart_id, product_id, variant) DO UPDATE SET quantity = excluded.quantity`
      );
      for (const raw of items) {
        const productId = Number(raw?.product_id);
        const qty = Math.floor(Number(raw?.quantity));
        const variant = String(raw?.variant || '').slice(0, 120);
        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(qty) || qty <= 0) continue;
        const prod = db
          .prepare(
            `SELECT p.id, p.stock FROM products p
             JOIN categories c ON c.id = p.category_id
             WHERE p.id = ? AND p.status = 'published' AND c.status = 'active'`
          )
          .get(productId) as { id: number; stock: number } | undefined;
        if (!prod || prod.stock <= 0) continue;
        insertItem.run(cart.id, prod.id, Math.min(qty, prod.stock), variant);
      }
      db.prepare(`UPDATE carts SET updated_at = datetime('now') WHERE id = ?`).run(cart.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return ok(res, { saved: true });
  });

  app.delete('/api/me/cart', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
    return ok(res, { cleared: true });
  });

  app.get('/api/me/addresses', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const rows = db
      .prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
      .all(user.id);
    ok(res, rows);
  });

  app.post('/api/me/addresses', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const addr = req.body?.address || req.body || {};
    const recipient = String(addr.recipient || '').trim();
    const phone = String(addr.phone || '').replace(/\D/g, '');
    const line1 = String(addr.line1 || '').trim();
    const line2 = String(addr.line2 || '').trim();
    const city = String(addr.city || '').trim();
    const state = String(addr.state || '').trim();
    const postal = String(addr.postal_code || '').trim();
    const isDefault = addr.is_default ? 1 : 0;

    if (recipient.length < 2 || line1.length < 5 || !city || !state || !/^\d{6}$/.test(postal) || !isValidIndianPhone(phone)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter complete and valid address details.');
    }

    if (isDefault) {
      db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
    }

    const resInsert = db
      .prepare(
        `INSERT INTO addresses (user_id, recipient, phone, line1, line2, city, state, postal_code, country, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'India', ?)`
      )
      .run(user.id, recipient, phone, line1, line2, city, state, postal, isDefault);
    return ok(res, { id: Number(resInsert.lastInsertRowid) });
  });

  app.delete('/api/me/addresses/:id', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const result = db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(id, user.id);
    if (result.changes === 0) return fail(res, 404, 'NOT_FOUND', 'Address not found.');
    return ok(res, { deleted: true });
  });

  app.patch('/api/me/addresses/:id/default', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid address ID.');
    }
    const existing = db.prepare('SELECT id FROM addresses WHERE id = ? AND user_id = ?').get(id, user.id);
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Address not found.');
    db.prepare('UPDATE addresses SET is_default = 0 WHERE user_id = ?').run(user.id);
    db.prepare('UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?').run(id, user.id);
    return ok(res, { updated: true, default_address_id: id });
  });

  app.get('/api/me/orders', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const allowedStatuses = new Set(['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled']);
    const statusParam = String(req.query?.status || '').trim().toLowerCase();
    const dateRangeParam = String(req.query?.date_range || '').trim().toLowerCase();
    const fromParam = String(req.query?.from || '').trim();
    const toParam = String(req.query?.to || '').trim();

    const conditions: string[] = ['user_id = ?'];
    const params: Array<string | number> = [user.id];

    if (statusParam && statusParam !== 'all') {
      if (!allowedStatuses.has(statusParam)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order status filter.');
      }
      conditions.push('lower(fulfilment_status) = ?');
      params.push(statusParam);
    }

    const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
    let startDateStr = '';
    let endDateStr = '';

    if (dateRangeParam === 'last_30_days') {
      const d = new Date(Date.now() - 30 * 86_400_000);
      startDateStr = d.toISOString().slice(0, 10);
    } else if (dateRangeParam === 'last_3_months') {
      const d = new Date();
      d.setUTCMonth(d.getUTCMonth() - 3);
      startDateStr = d.toISOString().slice(0, 10);
    } else if (dateRangeParam === 'last_6_months') {
      const d = new Date();
      d.setUTCMonth(d.getUTCMonth() - 6);
      startDateStr = d.toISOString().slice(0, 10);
    } else if (dateRangeParam === 'this_year') {
      startDateStr = `${new Date().getUTCFullYear()}-01-01`;
    } else if (dateRangeParam === 'custom' || fromParam || toParam) {
      if (fromParam) {
        if (!isoDateRe.test(fromParam)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Invalid start date format (expected YYYY-MM-DD).');
        }
        startDateStr = fromParam;
      }
      if (toParam) {
        if (!isoDateRe.test(toParam)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Invalid end date format (expected YYYY-MM-DD).');
        }
        endDateStr = toParam;
      }
      if (startDateStr && endDateStr && startDateStr > endDateStr) {
        const tmp = startDateStr;
        startDateStr = endDateStr;
        endDateStr = tmp;
      }
    }

    if (startDateStr) {
      conditions.push('date(created_at) >= ?');
      params.push(startDateStr);
    }
    if (endDateStr) {
      conditions.push('date(created_at) <= ?');
      params.push(endDateStr);
    }

    const rows = db
      .prepare(
        `SELECT id, order_number, fulfilment_status, payment_status, payment_method, payment_gateway,
                delivery_partner, tracking_number, tracking_url, shipment_status, total, created_at, updated_at
         FROM orders
         WHERE ${conditions.join(' AND ')}
         ORDER BY id DESC`
      )
      .all(...params) as Array<Record<string, unknown> & { id: number }>;
    const milestoneMap = buildOrderMilestoneTimestampsMap(
      db,
      rows.map((r) => Number(r.id)).filter((id) => Number.isInteger(id) && id > 0)
    );
    const enrichedRows = rows.map((r) => ({
      ...r,
      milestone_timestamps: milestoneMap.get(Number(r.id)) || {},
    }));
    ok(res, enrichedRows);
  });

  function buildOrderMilestoneTimestampsMap(
    database: ReturnType<typeof getDb>,
    orderIds: number[]
  ): Map<number, Record<string, string>> {
    const result = new Map<number, Record<string, string>>();
    if (!orderIds.length) return result;
    const placeholders = orderIds.map(() => '?').join(',');
    const auditRows = database
      .prepare(
        `SELECT entity_id, action, metadata_json, created_at
         FROM audit_logs
         WHERE entity_type = 'order'
           AND entity_id IN (${placeholders})
           AND action IN ('order.created', 'payment.verified', 'payment.webhook_captured', 'order.status_changed', 'order.tracking_updated', 'order.carrier_synced', 'order.cancelled')
         ORDER BY id ASC`
      )
      .all(...orderIds) as Array<{ entity_id: number; action: string; metadata_json: string; created_at: string }>;

    for (const row of auditRows) {
      const oid = Number(row.entity_id);
      const map = result.get(oid) || {};
      let meta: Record<string, unknown> = {};
      try {
        meta = JSON.parse(row.metadata_json || '{}') as Record<string, unknown>;
      } catch {
        meta = {};
      }
      if (row.action === 'order.created' && !map.placed) {
        map.placed = row.created_at;
      } else if ((row.action === 'payment.verified' || row.action === 'payment.webhook_captured') && !map.confirmed) {
        map.confirmed = row.created_at;
      } else if (row.action === 'order.cancelled') {
        map.cancelled = row.created_at;
      } else {
        const toStatus = String(meta.to || meta.fulfilment_status || '').toLowerCase();
        const shipStatus = String(meta.shipment_status || '').toLowerCase();
        if (toStatus && !map[toStatus]) map[toStatus] = row.created_at;
        if (shipStatus && !map[shipStatus]) map[shipStatus] = row.created_at;
      }
      result.set(oid, map);
    }
    return result;
  }

  app.get('/api/me/orders/track/:orderNumber', requireAuth, async (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
    if (!orderNumber) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Order number is required.');
    }
    const order = db
      .prepare(
        `SELECT id, order_number, user_id, fulfilment_status, payment_status, payment_method, payment_gateway,
                delivery_partner, tracking_number, tracking_url, shipment_status, address_json, total, created_at, updated_at
         FROM orders
         WHERE upper(order_number) = ? AND user_id = ?`
      )
      .get(orderNumber, user.id) as (TrackableOrderRecord & Record<string, unknown>) | undefined;
    if (!order) return fail(res, 404, 'NOT_FOUND', 'Order not found in your account.');

    const wantLive = String(req.query?.live || '') === '1';
    if (wantLive) {
      const sRow = db.prepare('SELECT integrations_json FROM store_settings WHERE id = 1').get() as
        | { integrations_json?: string }
        | undefined;
      const cfg = resolveIntegrations(sRow?.integrations_json);
      const tracking = await fetchLiveCarrierTracking({
        db,
        order,
        estimatedDeliveryText: cfg.estimated_delivery_text,
      });
      const refreshed = db
        .prepare(
          `SELECT id, order_number, fulfilment_status, payment_status, payment_method, payment_gateway,
                  delivery_partner, tracking_number, tracking_url, shipment_status, total, created_at, updated_at
           FROM orders WHERE id = ?`
        )
        .get(order.id) as Record<string, unknown>;
      return ok(res, { order: refreshed, tracking });
    }
    ok(res, { order });
  });

  app.post('/api/orders/track', async (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit('public-track', ip, 30, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many tracking requests. Please wait a moment and try again.');
    }

    const rawOrderId = String(req.body?.order_id || '').trim().replace(/^#/, '');
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!rawOrderId || rawOrderId.length > 64 || !/^[A-Za-z0-9._-]+$/.test(rawOrderId)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter a valid Order ID (e.g. 24KM-...).');
    }
    if (!isValidEmail(email)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter the valid email address used for this order.');
    }

    const numericId = /^\d+$/.test(rawOrderId) ? Number(rawOrderId) : -1;
    const row = db
      .prepare(
        `SELECT o.id, o.order_number, o.user_id, o.fulfilment_status, o.payment_status,
                o.payment_method, o.payment_gateway, o.delivery_partner, o.tracking_number,
                o.tracking_url, o.shipment_status, o.address_json, o.phone, o.subtotal, o.shipping,
                o.total, o.created_at, o.updated_at
         FROM orders o
         JOIN users u ON u.id = o.user_id
         WHERE lower(u.email) = ?
           AND (upper(o.order_number) = ? OR o.id = ?)
         ORDER BY o.id DESC
         LIMIT 1`
      )
      .get(email, rawOrderId.toUpperCase(), numericId) as
      | (TrackableOrderRecord & {
          phone: string;
          payment_method: string;
          payment_gateway: string;
          subtotal: number;
          shipping: number;
          total: number;
        })
      | undefined;

    if (!row) {
      return fail(res, 404, 'NOT_FOUND', 'No matching order was found for that Order ID and email address.');
    }

    const sRow = db.prepare('SELECT integrations_json FROM store_settings WHERE id = 1').get() as
      | { integrations_json?: string }
      | undefined;
    const cfg = resolveIntegrations(sRow?.integrations_json);

    const tracking = await fetchLiveCarrierTracking({
      db,
      order: row,
      estimatedDeliveryText: cfg.estimated_delivery_text,
    });

    const latestOrder = db
      .prepare(
        `SELECT order_number, fulfilment_status, payment_status, payment_method, payment_gateway,
                delivery_partner, tracking_number, tracking_url, shipment_status,
                subtotal, shipping, total, created_at, updated_at
         FROM orders WHERE id = ?`
      )
      .get(row.id) as Record<string, unknown>;

    const items = db
      .prepare(
        `SELECT oi.product_id, oi.product_name, oi.sku, oi.variant_label, oi.quantity, oi.line_total,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = oi.product_id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS image
         FROM order_items oi
         WHERE oi.order_id = ?`
      )
      .all(row.id);

    let destination = { city: '', state: '', country: 'India' };
    try {
      const addr = JSON.parse(String(row.address_json || '{}')) as {
        city?: string;
        state?: string;
        country?: string;
      };
      destination = {
        city: String(addr.city || ''),
        state: String(addr.state || ''),
        country: String(addr.country || 'India'),
      };
    } catch {
      // ignore invalid JSON
    }

    return ok(res, {
      order: { ...latestOrder, destination },
      items,
      tracking,
      notification_subscription: buildOrderNotifyView(db, row.id, String(row.phone || ''), false),
    });
  });

  function buildOrderNotifyView(
    database: ReturnType<typeof getDb>,
    orderId: number,
    fallbackPhone: string,
    includeFullPhone: boolean
  ) {
    const sub = database
      .prepare(
        `SELECT enabled, notify_email, notify_sms, phone, events_json, last_notified_status, updated_at
         FROM order_notification_subscriptions
         WHERE order_id = ?`
      )
      .get(orderId) as
      | {
          enabled: number;
          notify_email: number;
          notify_sms: number;
          phone: string;
          events_json: string;
          last_notified_status: string;
          updated_at: string;
        }
      | undefined;

    let events = ['out_for_delivery'];
    if (sub?.events_json) {
      try {
        events = sanitizeNotificationEvents(JSON.parse(sub.events_json));
      } catch {
        events = ['out_for_delivery'];
      }
    }
    const cleanPhone = normalizeIndianPhone(sub?.phone || fallbackPhone || '');
    return {
      enabled: sub ? sub.enabled === 1 : false,
      notify_email: sub ? sub.notify_email === 1 : true,
      notify_sms: sub ? sub.notify_sms === 1 : false,
      has_phone: Boolean(cleanPhone),
      masked_phone: cleanPhone ? maskPhoneForPublic(cleanPhone) : '',
      ...(includeFullPhone && cleanPhone ? { phone: cleanPhone } : {}),
      events,
      last_notified_status: sub?.last_notified_status || '',
      updated_at: sub?.updated_at || null,
    };
  }

  function saveOrderNotifySubscription(params: {
    database: ReturnType<typeof getDb>;
    orderId: number;
    orderStatus: string;
    orderPhone: string;
    fallbackUserPhone?: string;
    body: Record<string, unknown>;
    actorUserId: number | null;
    includeFullPhone: boolean;
    auditSource: string;
  }):
    | { ok: true; subscription: ReturnType<typeof buildOrderNotifyView> }
    | { ok: false; status: number; code: string; message: string } {
    const { database, orderId, orderStatus, orderPhone, fallbackUserPhone, body, actorUserId, includeFullPhone, auditSource } =
      params;
    const enabled = body?.enabled === undefined ? true : Boolean(body.enabled);
    if (enabled && orderStatus === 'cancelled') {
      return {
        ok: false,
        status: 400,
        code: 'ORDER_CANCELLED',
        message: 'Cancelled orders cannot subscribe to delivery alerts.',
      };
    }

    const existing = database
      .prepare('SELECT notify_email, notify_sms, phone, events_json FROM order_notification_subscriptions WHERE order_id = ?')
      .get(orderId) as { notify_email: number; notify_sms: number; phone: string; events_json: string } | undefined;

    let notifyEmail = body?.notify_email !== undefined ? Boolean(body.notify_email) : existing ? existing.notify_email === 1 : true;
    const notifySms = body?.notify_sms !== undefined ? Boolean(body.notify_sms) : existing ? existing.notify_sms === 1 : false;

    if (enabled && !notifyEmail && !notifySms) {
      notifyEmail = true;
    }

    let nextPhone = normalizeIndianPhone(existing?.phone || orderPhone || fallbackUserPhone || '');
    if (body?.phone !== undefined && String(body.phone).trim() !== '') {
      const parsedPhone = normalizeIndianPhone(body.phone);
      if (!parsedPhone) {
        return {
          ok: false,
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Please enter a valid 10-digit Indian mobile number for SMS alerts.',
        };
      }
      nextPhone = parsedPhone;
    }

    if (enabled && notifySms && !nextPhone) {
      return {
        ok: false,
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Please enter a valid 10-digit mobile number to enable SMS updates.',
      };
    }

    let prevEvents = ['out_for_delivery'];
    if (existing?.events_json) {
      try {
        prevEvents = sanitizeNotificationEvents(JSON.parse(existing.events_json));
      } catch {
        prevEvents = ['out_for_delivery'];
      }
    }
    const events =
      body?.events !== undefined
        ? Array.isArray(body.events) && body.events.length === 0 && enabled
          ? null
          : sanitizeNotificationEvents(body.events)
        : prevEvents;

    if (enabled && !events) {
      return {
        ok: false,
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Select at least one shipment milestone to receive alerts.',
      };
    }

    const eventsToStore = events || prevEvents;

    database
      .prepare(
        `INSERT INTO order_notification_subscriptions (order_id, enabled, notify_email, notify_sms, phone, events_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(order_id) DO UPDATE SET
           enabled = excluded.enabled,
           notify_email = excluded.notify_email,
           notify_sms = excluded.notify_sms,
           phone = CASE WHEN excluded.phone != '' THEN excluded.phone ELSE order_notification_subscriptions.phone END,
           events_json = excluded.events_json,
           updated_at = datetime('now')`
      )
      .run(
        orderId,
        enabled ? 1 : 0,
        notifyEmail ? 1 : 0,
        notifySms ? 1 : 0,
        nextPhone,
        JSON.stringify(eventsToStore)
      );

    writeAuditLog(actorUserId, 'order.notify_updated', 'order', orderId, {
      source: auditSource,
      enabled,
      notify_email: notifyEmail,
      notify_sms: notifySms,
      events: eventsToStore,
    });

    return {
      ok: true,
      subscription: buildOrderNotifyView(database, orderId, orderPhone, includeFullPhone),
    };
  }

  app.put('/api/orders/track/notify', (req, res) => {
    const ip = getClientIp(req);
    if (!checkRateLimit('public-track-notify', ip, 25, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many alert preference updates. Please wait a moment and try again.');
    }

    const rawOrderId = String(req.body?.order_id || '').trim().replace(/^#/, '');
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!rawOrderId || rawOrderId.length > 64 || !/^[A-Za-z0-9._-]+$/.test(rawOrderId)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter a valid Order ID.');
    }
    if (!isValidEmail(email)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter the valid email address used for this order.');
    }

    const numericId = /^\d+$/.test(rawOrderId) ? Number(rawOrderId) : -1;
    const row = db
      .prepare(
        `SELECT o.id, o.fulfilment_status, o.phone
         FROM orders o
         JOIN users u ON u.id = o.user_id
         WHERE lower(u.email) = ?
           AND (upper(o.order_number) = ? OR o.id = ?)
         ORDER BY o.id DESC
         LIMIT 1`
      )
      .get(email, rawOrderId.toUpperCase(), numericId) as
      | { id: number; fulfilment_status: string; phone: string }
      | undefined;

    if (!row) {
      return fail(res, 404, 'NOT_FOUND', 'No matching order was found for that Order ID and email address.');
    }

    const result = saveOrderNotifySubscription({
      database: db,
      orderId: row.id,
      orderStatus: row.fulfilment_status,
      orderPhone: row.phone,
      body: (req.body || {}) as Record<string, unknown>,
      actorUserId: null,
      includeFullPhone: false,
      auditSource: 'public_track_page',
    });

    if (!result.ok) {
      return fail(res, result.status, result.code, result.message);
    }

    return ok(res, { notification_subscription: result.subscription });
  });

  app.get('/api/me/orders/:id', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order identifier.');
    }
    const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(id, user.id) as
      | Record<string, unknown>
      | undefined;
    if (!order) return fail(res, 404, 'NOT_FOUND', 'Order not found.');

    const items = db
      .prepare(
        `SELECT oi.*,
                (SELECT pi.image_path FROM product_images pi WHERE pi.product_id = oi.product_id AND pi.status = 'active' ORDER BY pi.sort_order ASC, pi.id ASC LIMIT 1) AS image
         FROM order_items oi
         WHERE oi.order_id = ?`
      )
      .all(id) as Array<Record<string, unknown>>;

    const orderReviews = db
      .prepare(
        `SELECT id, order_id, product_id, reviewer_name, rating, title, comment, verified_purchase, created_at
         FROM product_reviews
         WHERE order_id = ? AND user_id = ?
         ORDER BY id DESC`
      )
      .all(id, user.id) as Array<Record<string, unknown>>;

    const reviewByProduct = new Map<number, Record<string, unknown>>();
    for (const r of orderReviews) {
      const pid = Number(r.product_id);
      if (pid > 0 && !reviewByProduct.has(pid)) {
        reviewByProduct.set(pid, {
          id: Number(r.id),
          order_id: Number(r.order_id),
          product_id: pid,
          reviewer_name: String(r.reviewer_name || user.name || 'Customer'),
          rating: Number(r.rating),
          title: String(r.title || ''),
          comment: String(r.comment || ''),
          verified_purchase: Boolean(r.verified_purchase),
          created_at: String(r.created_at || ''),
        });
      }
    }

    const enrichedItems = items.map((item) => {
      const pid = item.product_id != null ? Number(item.product_id) : 0;
      return {
        ...item,
        review: pid > 0 ? reviewByProduct.get(pid) || null : null,
      };
    });

    const payment = db
      .prepare(
        `SELECT provider, amount, currency, status, gateway_order_id, gateway_payment_id, method_detail, verified_at
         FROM payments
         WHERE order_id = ?
         ORDER BY id DESC LIMIT 1`
      )
      .get(id) as Record<string, unknown> | undefined;

    const milestoneMap = buildOrderMilestoneTimestampsMap(db, [id]);

    return ok(res, {
      order: {
        ...order,
        address: JSON.parse(String(order.address_json || '{}')),
        items: enrichedItems,
        payment: payment || null,
        milestone_timestamps: milestoneMap.get(id) || {},
        notification_subscription: buildOrderNotifyView(
          db,
          id,
          String(order.phone || user.phone || ''),
          true
        ),
      },
    });
  });

  app.post('/api/me/orders/:id/reviews', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    if (!checkRateLimit('order_review', String(user.id), 15, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many review submissions. Please try again shortly.');
    }

    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order identifier.');
    }

    const order = db
      .prepare('SELECT id, order_number, fulfilment_status FROM orders WHERE id = ? AND user_id = ?')
      .get(orderId, user.id) as { id: number; order_number: string; fulfilment_status: string } | undefined;
    if (!order) {
      return fail(res, 404, 'NOT_FOUND', 'Order not found.');
    }
    if (String(order.fulfilment_status || '').toLowerCase() !== 'delivered') {
      return fail(
        res,
        409,
        'ORDER_NOT_DELIVERED',
        'Product reviews can only be submitted after your order is marked Delivered.'
      );
    }

    const productId = Number(req.body?.product_id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid product identifier.');
    }

    const ratingRaw = Number(req.body?.rating);
    const rating = Number.isInteger(ratingRaw) ? ratingRaw : Math.floor(ratingRaw);
    if (!Number.isInteger(ratingRaw) || rating < 1 || rating > 5) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please select a star rating from 1 to 5.');
    }

    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    if (comment.length < 5 || comment.length > 1000) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please write a review comment (5–1000 characters).');
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';

    const orderItem = db
      .prepare('SELECT id FROM order_items WHERE order_id = ? AND product_id = ? LIMIT 1')
      .get(orderId, productId) as { id: number } | undefined;
    if (!orderItem) {
      return fail(res, 404, 'ITEM_NOT_IN_ORDER', 'This product is not part of this order.');
    }

    const product = db
      .prepare('SELECT id FROM products WHERE id = ?')
      .get(productId) as { id: number } | undefined;
    if (!product) {
      return fail(res, 404, 'NOT_FOUND', 'This product is no longer available for review.');
    }

    const existing = db
      .prepare('SELECT id FROM product_reviews WHERE order_id = ? AND product_id = ? AND user_id = ? LIMIT 1')
      .get(orderId, productId, user.id) as { id: number } | undefined;
    if (existing) {
      return fail(res, 409, 'REVIEW_ALREADY_SUBMITTED', 'You have already reviewed this product for this order.');
    }

    const reviewerName = String(user.name || 'Verified Customer').trim().slice(0, 80) || 'Verified Customer';
    const inserted = db
      .prepare(
        `INSERT INTO product_reviews (product_id, user_id, order_id, reviewer_name, rating, title, comment, verified_purchase)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(productId, user.id, orderId, reviewerName, rating, title, comment);

    const reviewId = Number(inserted.lastInsertRowid);
    const createdRow = db
      .prepare(
        `SELECT id, order_id, product_id, reviewer_name, rating, title, comment, verified_purchase, created_at
         FROM product_reviews
         WHERE id = ?`
      )
      .get(reviewId) as Record<string, unknown>;

    writeAuditLog(user.id, 'order.review_submitted', 'product_review', reviewId, {
      order_id: orderId,
      order_number: order.order_number,
      product_id: productId,
      rating,
    });

    const productSummary = getProductReviewPayload(productId);
    res.status(201);
    return ok(res, {
      order_id: orderId,
      product_id: productId,
      review: {
        id: Number(createdRow.id),
        order_id: Number(createdRow.order_id),
        product_id: Number(createdRow.product_id),
        reviewer_name: String(createdRow.reviewer_name || reviewerName),
        rating: Number(createdRow.rating),
        title: String(createdRow.title || ''),
        comment: String(createdRow.comment || ''),
        verified_purchase: Boolean(createdRow.verified_purchase),
        created_at: String(createdRow.created_at || ''),
      },
      product_rating: productSummary.rating,
      product_reviews_count: productSummary.reviews,
    });
  });

  app.get('/api/me/orders/:id/notify', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order identifier.');
    }
    const order = db
      .prepare('SELECT id, phone FROM orders WHERE id = ? AND user_id = ?')
      .get(id, user.id) as { id: number; phone: string } | undefined;
    if (!order) return fail(res, 404, 'NOT_FOUND', 'Order not found.');

    return ok(res, {
      notification_subscription: buildOrderNotifyView(
        db,
        id,
        String(order.phone || user.phone || ''),
        true
      ),
    });
  });

  app.put('/api/me/orders/:id/notify', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order identifier.');
    }
    const order = db
      .prepare('SELECT id, fulfilment_status, phone FROM orders WHERE id = ? AND user_id = ?')
      .get(id, user.id) as { id: number; fulfilment_status: string; phone: string } | undefined;
    if (!order) return fail(res, 404, 'NOT_FOUND', 'Order not found.');

    const result = saveOrderNotifySubscription({
      database: db,
      orderId: order.id,
      orderStatus: order.fulfilment_status,
      orderPhone: order.phone,
      fallbackUserPhone: String(user.phone || ''),
      body: (req.body || {}) as Record<string, unknown>,
      actorUserId: user.id,
      includeFullPhone: true,
      auditSource: 'customer_account',
    });

    if (!result.ok) {
      return fail(res, result.status, result.code, result.message);
    }

    return ok(res, { notification_subscription: result.subscription });
  });

  app.post('/api/me/orders/:id/cancel', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order identifier.');
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const order = db
        .prepare(
          `SELECT id, user_id, order_number, fulfilment_status, payment_status, total
           FROM orders
           WHERE id = ? AND user_id = ?`
        )
        .get(id, user.id) as
        | {
            id: number;
            user_id: number;
            order_number: string;
            fulfilment_status: string;
            payment_status: string;
            total: number;
          }
        | undefined;

      if (!order) {
        db.exec('ROLLBACK');
        return fail(res, 404, 'NOT_FOUND', 'Order not found.');
      }

      const currentStatus = String(order.fulfilment_status || '').toLowerCase();
      if (currentStatus !== 'processing') {
        db.exec('ROLLBACK');
        const msg =
          currentStatus === 'cancelled'
            ? 'This order has already been cancelled.'
            : 'Only orders currently in Processing status can be cancelled.';
        return fail(res, 409, 'INVALID_TRANSITION', msg);
      }

      const updateResult = db
        .prepare(
          `UPDATE orders
           SET fulfilment_status = 'cancelled', updated_at = datetime('now')
           WHERE id = ? AND user_id = ? AND fulfilment_status = 'processing'`
        )
        .run(id, user.id);

      if (updateResult.changes === 0) {
        db.exec('ROLLBACK');
        return fail(res, 409, 'INVALID_TRANSITION', 'Order could not be cancelled in its current state.');
      }

      const items = db
        .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ? AND product_id IS NOT NULL')
        .all(id) as Array<{ product_id: number; quantity: number }>;

      const restoreStock = db.prepare(
        `UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?`
      );
      const logMovement = db.prepare(
        `INSERT INTO inventory_movements (product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id)
         VALUES (?, ?, 'Order cancelled by customer', 'order', ?, ?)`
      );

      for (const item of items) {
        restoreStock.run(item.quantity, item.product_id);
        logMovement.run(item.product_id, item.quantity, id, user.id);
      }

      db.prepare(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
         VALUES (?, 'order.cancelled_by_customer', 'order', ?, ?)`
      ).run(user.id, id, JSON.stringify({ order_number: order.order_number, from: 'processing', to: 'cancelled' }));

      db.exec('COMMIT');

      const updated = db
        .prepare(
          `SELECT id, order_number, fulfilment_status, payment_status, payment_method, total, created_at, updated_at
           FROM orders
           WHERE id = ?`
        )
        .get(id);

      void sendOrderNotificationEmail({
        db,
        orderId: id,
        eventType: 'delivery_status',
        recipientEmail: user.email,
        appUrl: resolvePublicAppUrl(req),
      });

      return ok(res, { order: updated });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // Checkout / Idempotent COD Order Placement
  app.post('/api/orders', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    if (!checkRateLimit('orders', String(user.id), 15, 600)) {
      return fail(res, 429, 'RATE_LIMITED', 'Too many order attempts. Please wait a moment.');
    }

    const idempotencyKey = String(req.body?.idempotency_key || '').trim();
    if (!idempotencyKey || idempotencyKey.length > 100) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Missing idempotency key.');
    }

    const settingsRow = db
      .prepare('SELECT integrations_json FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string } | undefined;
    const storeIntegrations = resolveIntegrations(settingsRow?.integrations_json);

    const paymentMethod = String(req.body?.payment_method || 'cod').trim().toLowerCase();
    const isCod = paymentMethod === 'cod';
    const isConfiguredOnline =
      storeIntegrations.online_payment_enabled &&
      storeIntegrations.payment_gateway !== 'cod_only' &&
      paymentMethod === storeIntegrations.payment_gateway;

    if (!isCod && !isConfiguredOnline) {
      return fail(res, 400, 'UNSUPPORTED_PAYMENT', 'Selected payment method is not currently active in store settings.');
    }
    if (isCod && !storeIntegrations.cod_enabled) {
      return fail(res, 400, 'PAYMENT_DISABLED', 'Cash on Delivery is currently disabled in store settings.');
    }
    const orderPaymentGateway = isCod ? 'cod_only' : storeIntegrations.payment_gateway;
    const orderPaymentStatus = isCod ? 'unpaid' : 'pending';
    const orderDeliveryPartner = storeIntegrations.delivery_partner;

    const existingOrder = db
      .prepare('SELECT * FROM orders WHERE user_id = ? AND idempotency_key = ?')
      .get(user.id, idempotencyKey) as Record<string, unknown> | undefined;
    if (existingOrder) {
      return ok(res, { order: existingOrder });
    }

    const itemsInput = Array.isArray(req.body?.items) ? req.body.items : [];
    if (itemsInput.length === 0) {
      return fail(res, 400, 'EMPTY_CART', 'Your cart is empty.');
    }

    const addr = req.body?.address || {};
    const recipient = String(addr.recipient || '').trim();
    const phone = String(addr.phone || '').replace(/\D/g, '');
    const line1 = String(addr.line1 || '').trim();
    const city = String(addr.city || '').trim();
    const state = String(addr.state || '').trim();
    const postal = String(addr.postal_code || '').trim();
    const country = String(addr.country || 'India').trim();

    if (recipient.length < 2 || !isValidIndianPhone(phone) || line1.length < 5 || !city || !state || !/^\d{6}$/.test(postal)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please enter a valid recipient name, 10-digit phone, address, city, state, and 6-digit PIN code.');
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      let subtotal = 0;
      const lineSnapshots: Array<{
        productId: number;
        name: string;
        sku: string;
        variant: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }> = [];

      for (const raw of itemsInput) {
        const productId = Number(raw?.product_id);
        const qty = Math.floor(Number(raw?.quantity));
        const variant = String(raw?.variant || '').slice(0, 120);
        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(qty) || qty <= 0) {
          throw new Error('VALIDATION:Invalid cart item quantity.');
        }

        const prod = db
          .prepare(
            `SELECT p.id, p.name, p.sku, p.price, p.stock, p.status, c.status AS category_status
             FROM products p
             JOIN categories c ON c.id = p.category_id
             WHERE p.id = ?`
          )
          .get(productId) as
          | { id: number; name: string; sku: string; price: number; stock: number; status: string; category_status: string }
          | undefined;

        if (!prod || prod.status !== 'published' || prod.category_status !== 'active') {
          throw new Error(`UNAVAILABLE:${prod?.name || 'An item in your cart'} is no longer available.`);
        }
        if (prod.stock < qty) {
          throw new Error(`STOCK:Only ${prod.stock} unit(s) of ${prod.name} remain in stock.`);
        }

        const unitPrice = Number(prod.price);
        const lineTotal = unitPrice * qty;
        subtotal += lineTotal;
        lineSnapshots.push({
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          variant,
          unitPrice,
          quantity: qty,
          lineTotal,
        });
      }

      const shipping =
        subtotal >= storeIntegrations.free_shipping_threshold ? 0 : storeIntegrations.shipping_fee;
      const tax = 0;
      const total = subtotal + shipping + tax;
      const orderNumber = `24KM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const addressSnapshot = { recipient, phone, line1, city, state, postal_code: postal, country };

      const orderRes = db
        .prepare(
          `INSERT INTO orders (order_number, user_id, idempotency_key, recipient, phone, address_json, subtotal, shipping, tax, discount, total, payment_method, payment_gateway, payment_status, fulfilment_status, delivery_partner)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, 'pending', ?)`
        )
        .run(
          orderNumber,
          user.id,
          idempotencyKey,
          recipient,
          phone,
          JSON.stringify(addressSnapshot),
          subtotal,
          shipping,
          tax,
          total,
          paymentMethod,
          orderPaymentGateway,
          orderPaymentStatus,
          orderDeliveryPartner
        );
      const orderId = Number(orderRes.lastInsertRowid);

      const insertOrderItem = db.prepare(
        `INSERT INTO order_items (order_id, product_id, product_name, sku, variant_label, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      const decrementStock = db.prepare(
        `UPDATE products SET stock = stock - ?, updated_at = datetime('now') WHERE id = ? AND stock >= ?`
      );
      const logMovement = db.prepare(
        `INSERT INTO inventory_movements (product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id)
         VALUES (?, ?, 'Order placed', 'order', ?, ?)`
      );

      for (const line of lineSnapshots) {
        const dec = decrementStock.run(line.quantity, line.productId, line.quantity);
        if (dec.changes === 0) {
          throw new Error(`STOCK:Insufficient stock for ${line.name}.`);
        }
        insertOrderItem.run(
          orderId,
          line.productId,
          line.name,
          line.sku,
          line.variant,
          line.unitPrice,
          line.quantity,
          line.lineTotal
        );
        logMovement.run(line.productId, -line.quantity, orderId, user.id);
      }

      db.prepare(`INSERT INTO payments (order_id, provider, amount, currency, status) VALUES (?, ?, ?, 'INR', ?)`).run(
        orderId,
        paymentMethod,
        total,
        orderPaymentStatus
      );
      db.prepare('DELETE FROM carts WHERE user_id = ?').run(user.id);
      db.prepare(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
         VALUES (?, 'order.created', 'order', ?, ?)`
      ).run(user.id, orderId, JSON.stringify({ order_number: orderNumber, total }));

      db.exec('COMMIT');

      const created = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      // For COD / non-Razorpay orders, send confirmation immediately; for pending Razorpay orders, wait until payment confirmation.
      if (orderPaymentGateway !== 'razorpay') {
        void sendOrderNotificationEmail({
          db,
          orderId,
          eventType: 'order_confirmation',
          recipientEmail: user.email,
          appUrl: resolvePublicAppUrl(req),
        });
      }
      return ok(res, { order: created });
    } catch (err) {
      db.exec('ROLLBACK');
      const msg = err instanceof Error ? err.message : 'Could not place order.';
      if (msg.startsWith('STOCK:') || msg.startsWith('UNAVAILABLE:') || msg.startsWith('VALIDATION:')) {
        return fail(res, 409, 'ORDER_REJECTED', msg.split(':').slice(1).join(':'));
      }
      throw err;
    }
  });

  // Razorpay Payment Order Creation, Cryptographic Signature Verification & Failure Logging
  app.post('/api/payments/razorpay/create-order', requireAuth, async (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    try {
      const payload = await initiateRazorpayPayment({
        db,
        userId: user.id,
        userEmail: user.email,
        orderId: Number(req.body?.order_id),
        preferredMethod: String(req.body?.preferred_method || ''),
      });
      return ok(res, payload);
    } catch (err) {
      if (err instanceof CommercePaymentError) {
        return fail(res, err.status, err.code, err.message);
      }
      return fail(res, 500, 'GATEWAY_ERROR', 'Could not initialize Razorpay checkout.');
    }
  });

  app.post('/api/payments/razorpay/verify', requireAuth, async (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    try {
      const result = await verifyRazorpayPaymentSignature({
        db,
        userId: user.id,
        userEmail: user.email,
        orderId: Number(req.body?.order_id),
        razorpayOrderId: String(req.body?.razorpay_order_id || ''),
        razorpayPaymentId: String(req.body?.razorpay_payment_id || ''),
        razorpaySignature: String(req.body?.razorpay_signature || ''),
        methodDetail: String(req.body?.method_detail || ''),
        appUrl: resolvePublicAppUrl(req),
      });
      return ok(res, result);
    } catch (err) {
      if (err instanceof CommercePaymentError) {
        return fail(res, err.status, err.code, err.message);
      }
      return fail(res, 500, 'VERIFICATION_ERROR', 'Could not verify Razorpay payment.');
    }
  });

  app.post('/api/payments/razorpay/failed', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    try {
      const result = recordRazorpayFailure(
        db,
        user.id,
        Number(req.body?.order_id),
        String(req.body?.reason || '')
      );
      return ok(res, result);
    } catch (err) {
      if (err instanceof CommercePaymentError) {
        return fail(res, err.status, err.code, err.message);
      }
      return fail(res, 500, 'GATEWAY_ERROR', 'Could not record payment failure.');
    }
  });

  app.get('/api/payments/orders/:id/status', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order ID.');
    }
    const snapshot = getOrderPaymentSnapshot(db, orderId, user.id);
    if (!snapshot) return fail(res, 404, 'NOT_FOUND', 'Order not found.');
    return ok(res, snapshot);
  });

  app.get('/api/payments/orders/:id/events', requireAuth, (req, res) => {
    const user = (req as RequestWithAuth).authSession!.user!;
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid order ID.');
    }
    const snapshot = getOrderPaymentSnapshot(db, orderId, user.id);
    if (!snapshot) return fail(res, 404, 'NOT_FOUND', 'Order not found.');

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (name: string, data: unknown) => {
      res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    if (String((snapshot.order as { payment_status?: string }).payment_status || '') === 'paid') {
      writeEvent('payment_status', {
        ...snapshot,
        source: snapshot.webhook_confirmed ? 'webhook' : 'client',
      });
    } else {
      writeEvent('connected', { order_id: orderId });
    }

    const unsubscribe = onPaymentOrderEvent(orderId, (evt) => {
      const latest = getOrderPaymentSnapshot(db, orderId, user.id);
      writeEvent('payment_status', {
        ...(latest || {}),
        event_type: evt.type,
        source: evt.source,
        reason: evt.reason || '',
      });
    });

    const keepAlive = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  // =========================================================================
  // ADMIN API (Server-side RBAC enforced on every endpoint)
  // =========================================================================

  function getLowStockSnapshot() {
    const settingsRow = db
      .prepare('SELECT integrations_json FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string } | undefined;
    const alertSettings = resolveInventoryAlertSettings(settingsRow?.integrations_json);
    const low_stock_products = db
      .prepare(
        `SELECT p.id, p.name, p.sku, p.stock, p.status, COALESCE(c.name, 'Uncategorized') AS category_name
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.stock < ? AND p.status != 'archived'
         ORDER BY p.stock ASC, p.id DESC`
      )
      .all(alertSettings.low_stock_threshold) as Array<{
      id: number;
      name: string;
      sku: string;
      stock: number;
      status: string;
      category_name: string;
    }>;
    const out_of_stock = low_stock_products.filter((p) => Number(p.stock) <= 0).length;
    return {
      low_stock_threshold: alertSettings.low_stock_threshold,
      low_stock_alerts_enabled: alertSettings.low_stock_alerts_enabled,
      low_stock: low_stock_products.length,
      out_of_stock,
      low_stock_products,
    };
  }

  app.get('/api/admin/dashboard', requireAdmin, (_req, res) => {
    const products = (db.prepare('SELECT COUNT(*) AS c FROM products').get() as { c: number }).c;
    const published = (db.prepare(`SELECT COUNT(*) AS c FROM products WHERE status = 'published'`).get() as { c: number }).c;
    const stockSnap = getLowStockSnapshot();
    const pending_orders = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM orders WHERE fulfilment_status IN ('pending', 'confirmed', 'processing')`)
        .get() as { c: number }
    ).c;
    const customers = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM users u
           WHERE u.status = 'active'
             AND NOT EXISTS (
               SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
               WHERE ur.user_id = u.id AND r.name IN ('admin', 'super_admin')
             )`
        )
        .get() as { c: number }
    ).c;
    ok(res, {
      products,
      published,
      low_stock: stockSnap.low_stock,
      out_of_stock: stockSnap.out_of_stock,
      low_stock_threshold: stockSnap.low_stock_threshold,
      low_stock_alerts_enabled: stockSnap.low_stock_alerts_enabled,
      low_stock_products: stockSnap.low_stock_products,
      pending_orders,
      customers,
    });
  });

  app.get('/api/admin/products', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT p.*, COALESCE(c.name, '') AS category_name,
                (SELECT ROUND(AVG(pr.rating), 1) FROM product_reviews pr WHERE pr.product_id = p.id) AS avg_rating,
                (SELECT COUNT(*) FROM product_reviews pr WHERE pr.product_id = p.id) AS review_count
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         ORDER BY CASE WHEN p.category_id IS NULL THEN 0 ELSE 1 END ASC,
                  CASE WHEN p.display_order IS NULL THEN 1 ELSE 0 END ASC,
                  p.display_order ASC,
                  p.id DESC`
      )
      .all();
    ok(res, rows);
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const name = String(req.body?.name || '').trim();
    const categoryId = Number(req.body?.category_id);
    const sku = String(req.body?.sku || '').trim();
    const description = String(req.body?.description || '').trim();
    const metalType = sanitizeMaterialName(req.body?.metal_type) || 'Brass';
    const sizeLabel = String(req.body?.size_label || 'One size').trim();
    const price = Number(req.body?.price);
    const compareAt = req.body?.compare_at_price ? Number(req.body.compare_at_price) : null;
    const stock = Math.max(0, Math.floor(Number(req.body?.stock) || 0));
    const status = ['draft', 'published', 'archived'].includes(String(req.body?.status)) ? String(req.body.status) : 'draft';
    const whatsappEnabled = req.body?.whatsapp_enabled ? 1 : 0;
    const orderParsed = parseDisplayOrder(req.body?.display_order);

    if (!orderParsed.valid) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Display order must be a whole number (0 or higher).');
    }
    if (!name || !sku || !description || !Number.isFinite(price) || price <= 0 || !Number.isInteger(categoryId)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please provide valid product name, category, SKU, description, and price.');
    }

    const cat = db.prepare('SELECT id FROM categories WHERE id = ?').get(categoryId);
    if (!cat) return fail(res, 400, 'VALIDATION_ERROR', 'Selected category does not exist.');

    const dupSku = db.prepare('SELECT id FROM products WHERE sku = ?').get(sku);
    if (dupSku) return fail(res, 409, 'DUPLICATE_SKU', 'Another product already uses this SKU.');

    let baseSlug = slugify(name) || `product-${Date.now()}`;
    let finalSlug = baseSlug;
    let suffix = 1;
    while (db.prepare('SELECT id FROM products WHERE slug = ?').get(finalSlug)) {
      finalSlug = `${baseSlug}-${++suffix}`;
    }

    const result = db
      .prepare(
        `INSERT INTO products (category_id, name, slug, description, metal_type, size_label, sku, price, compare_at_price, stock, status, whatsapp_enabled, display_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        categoryId,
        name,
        finalSlug,
        description,
        metalType,
        sizeLabel,
        sku,
        price,
        compareAt,
        stock,
        status,
        whatsappEnabled,
        orderParsed.value
      );
    const productId = Number(result.lastInsertRowid);

    if (stock > 0) {
      db.prepare(
        `INSERT INTO inventory_movements (product_id, quantity_delta, reason, reference_type, actor_user_id)
         VALUES (?, ?, 'Opening stock', 'manual', ?)`
      ).run(productId, stock, actor.id);
    }
    writeAuditLog(actor.id, 'product.created', 'product', productId, {
      sku,
      status,
      whatsapp_enabled: Boolean(whatsappEnabled),
      display_order: orderParsed.value,
    });
    const alertSettingsRow = db.prepare('SELECT integrations_json FROM store_settings WHERE id = 1').get() as
      | { integrations_json?: string }
      | undefined;
    const alertSettings = resolveInventoryAlertSettings(alertSettingsRow?.integrations_json);
    const lowStockTriggered =
      alertSettings.low_stock_alerts_enabled &&
      status !== 'archived' &&
      stock < alertSettings.low_stock_threshold;
    return ok(res, {
      id: productId,
      display_order: orderParsed.value,
      stock,
      low_stock_threshold: alertSettings.low_stock_threshold,
      low_stock_alerts_enabled: alertSettings.low_stock_alerts_enabled,
      low_stock_triggered: lowStockTriggered,
    });
  });

  app.patch('/api/admin/products/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Product not found.');

    const name = req.body?.name !== undefined ? String(req.body.name).trim() : String(existing.name);
    let categoryId: number | null =
      existing.category_id !== null && existing.category_id !== undefined ? Number(existing.category_id) : null;
    let categoryChanged = false;
    if (req.body?.category_id !== undefined) {
      if (req.body.category_id === null || String(req.body.category_id).trim() === '') {
        return fail(res, 400, 'VALIDATION_ERROR', 'Please select a valid category for this product.');
      }
      const nextCatId = Number(req.body.category_id);
      if (!Number.isInteger(nextCatId) || nextCatId <= 0) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Selected category is invalid.');
      }
      const catRow = db.prepare('SELECT id FROM categories WHERE id = ?').get(nextCatId);
      if (!catRow) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Selected category does not exist.');
      }
      categoryChanged = nextCatId !== categoryId;
      categoryId = nextCatId;
    }
    const sku = req.body?.sku !== undefined ? String(req.body.sku).trim() : String(existing.sku);
    const description = req.body?.description !== undefined ? String(req.body.description).trim() : String(existing.description);
    const requestedMetal = req.body?.metal_type !== undefined ? sanitizeMaterialName(req.body.metal_type) : '';
    const metalType = req.body?.metal_type !== undefined ? (requestedMetal || String(existing.metal_type)) : String(existing.metal_type);
    const sizeLabel = req.body?.size_label !== undefined ? String(req.body.size_label).trim() : String(existing.size_label);
    const price = req.body?.price !== undefined ? Number(req.body.price) : Number(existing.price);
    const compareAt: number | null =
      req.body?.compare_at_price !== undefined
        ? req.body.compare_at_price
          ? Number(req.body.compare_at_price)
          : null
        : existing.compare_at_price != null
          ? Number(existing.compare_at_price)
          : null;
    const status = req.body?.status !== undefined ? String(req.body.status) : String(existing.status);
    const whatsappEnabled =
      req.body?.whatsapp_enabled !== undefined
        ? req.body.whatsapp_enabled
          ? 1
          : 0
        : existing.whatsapp_enabled
          ? 1
          : 0;
    let displayOrder: number | null = existing.display_order != null ? Number(existing.display_order) : null;
    if (req.body?.display_order !== undefined) {
      const orderParsed = parseDisplayOrder(req.body.display_order);
      if (!orderParsed.valid) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Display order must be a whole number (0 or higher).');
      }
      displayOrder = orderParsed.value;
    }

    if (!['draft', 'published', 'archived'].includes(status)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid publication status.');
    }
    if (status === 'published' && categoryId === null) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Please assign a category before publishing this flagged product.');
    }
    if (!name || !sku || !description || !Number.isFinite(price) || price <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid product details.');
    }
    const skuConflict = db.prepare('SELECT id FROM products WHERE sku = ? AND id != ?').get(sku, id);
    if (skuConflict) return fail(res, 409, 'DUPLICATE_SKU', 'Another product already uses this SKU.');

    const nextCategoryFlag = categoryId !== null ? '' : String(existing.category_flag || 'needs_recategorization');
    const nextFlaggedName = categoryId !== null ? '' : String(existing.flagged_category_name || '');

    db.prepare(
      `UPDATE products
       SET category_id = ?, name = ?, sku = ?, description = ?, metal_type = ?, size_label = ?, price = ?, compare_at_price = ?, status = ?, whatsapp_enabled = ?, display_order = ?, category_flag = ?, flagged_category_name = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      categoryId,
      name,
      sku,
      description,
      metalType,
      sizeLabel,
      price,
      compareAt,
      status,
      whatsappEnabled,
      displayOrder,
      nextCategoryFlag,
      nextFlaggedName,
      id
    );

    writeAuditLog(actor.id, 'product.updated', 'product', id, {
      status,
      whatsapp_enabled: Boolean(whatsappEnabled),
      display_order: displayOrder,
      category_changed: categoryChanged,
    });
    return ok(res, { id, whatsapp_enabled: Boolean(whatsappEnabled), display_order: displayOrder, category_flag: nextCategoryFlag });
  });

  app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, name, sku FROM products WHERE id = ?').get(id) as
      | { id: number; name: string; sku: string }
      | undefined;
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Product not found.');

    const imgs = db.prepare('SELECT image_path FROM product_images WHERE product_id = ?').all(id) as Array<{ image_path: string }>;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('DELETE FROM inventory_movements WHERE product_id = ?').run(id);
      const del = db.prepare('DELETE FROM products WHERE id = ?').run(id);
      if (del.changes === 0) {
        db.exec('ROLLBACK');
        return fail(res, 404, 'NOT_FOUND', 'Product not found.');
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    for (const img of imgs) {
      const file = path.resolve(process.cwd(), 'data', img.image_path.replace(/^\/+/, ''));
      if (file.startsWith(uploadsRoot) && fs.existsSync(file)) fs.unlinkSync(file);
    }
    writeAuditLog(actor.id, 'product.deleted', 'product', id, { name: existing.name, sku: existing.sku });
    return ok(res, { deleted: true });
  });

  app.get('/api/admin/products/:id/images', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const rows = db
      .prepare('SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC')
      .all(id);
    ok(res, rows);
  });

  app.post('/api/admin/products/:id/images', requireAdmin, uploadMemory.single('image'), (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const productId = Number(req.params.id);
    const prod = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
    if (!prod) return fail(res, 404, 'NOT_FOUND', 'Product not found.');

    const count = (db.prepare('SELECT COUNT(*) AS c FROM product_images WHERE product_id = ?').get(productId) as { c: number }).c;
    if (count >= 10) return fail(res, 400, 'IMAGE_LIMIT', 'Each product can have up to 10 photos.');
    if (!req.file) return fail(res, 400, 'NO_FILE', 'No image file uploaded.');

    const ext = detectImageExtension(req.file.buffer);
    if (!ext) {
      return fail(res, 400, 'INVALID_FILE', 'Only JPEG, PNG, and WebP images are permitted.');
    }

    const filename = `prod-${productId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    const dest = path.join(uploadsRoot, 'products', filename);
    fs.writeFileSync(dest, req.file.buffer);

    const imagePath = `/uploads/products/${filename}`;
    const altText = String(req.body?.alt_text || '').slice(0, 255);
    const sortOrder = Math.max(0, Math.min(99, Number(req.body?.sort_order) || 0));

    const inserted = db
      .prepare(
        `INSERT INTO product_images (product_id, image_path, alt_text, sort_order, status)
         VALUES (?, ?, ?, ?, 'active')`
      )
      .run(productId, imagePath, altText, sortOrder);

    writeAuditLog(actor.id, 'product_image.uploaded', 'product', productId, { imagePath });
    return ok(res, { id: Number(inserted.lastInsertRowid), image_path: imagePath });
  });

  app.patch('/api/admin/products/:id/images/:imageId', requireAdmin, (req, res) => {
    const productId = Number(req.params.id);
    const imageId = Number(req.params.imageId);
    const sortOrder = Math.max(0, Math.min(99, Number(req.body?.sort_order) || 0));
    const upd = db
      .prepare('UPDATE product_images SET sort_order = ? WHERE id = ? AND product_id = ?')
      .run(sortOrder, imageId, productId);
    if (upd.changes === 0) return fail(res, 404, 'NOT_FOUND', 'Image not found.');
    ok(res, { updated: true });
  });

  app.delete('/api/admin/products/:id/images/:imageId', requireAdmin, (req, res) => {
    const productId = Number(req.params.id);
    const imageId = Number(req.params.imageId);
    const row = db
      .prepare('SELECT image_path FROM product_images WHERE id = ? AND product_id = ?')
      .get(imageId, productId) as { image_path: string } | undefined;
    if (!row) return fail(res, 404, 'NOT_FOUND', 'Image not found.');

    db.prepare('DELETE FROM product_images WHERE id = ?').run(imageId);
    const file = path.resolve(process.cwd(), 'data', row.image_path.replace(/^\/+/, ''));
    if (file.startsWith(uploadsRoot) && fs.existsSync(file)) fs.unlinkSync(file);
    ok(res, { deleted: true });
  });

  app.get('/api/admin/categories', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
         FROM categories c
         ORDER BY c.display_order ASC, c.id ASC`
      )
      .all();
    ok(res, rows);
  });

  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const rawName = typeof body.name === 'string' ? body.name : '';
    const name = rawName.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 100) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Category name is required and must be between 2 and 100 characters.');
    }

    let displayOrder = 0;
    if (body.display_order !== undefined) {
      if (body.display_order === null || String(body.display_order).trim() === '') {
        return fail(res, 400, 'VALIDATION_ERROR', 'Display order is required and must be a whole number (0 or higher).');
      }
      const parsedOrder = Number(body.display_order);
      if (!Number.isInteger(parsedOrder) || parsedOrder < 0 || parsedOrder > 999999) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Display order must be a whole number between 0 and 999999.');
      }
      displayOrder = parsedOrder;
    }

    const description =
      typeof body.description === 'string' ? body.description.trim().replace(/\s+/g, ' ').slice(0, 255) : '';
    const slug = slugify(name) || `category-${Date.now()}`;
    if (db.prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) OR slug = ?').get(name, slug)) {
      return fail(res, 409, 'CATEGORY_EXISTS', 'A category with this name already exists.');
    }

    const inserted = db
      .prepare(`INSERT INTO categories (name, slug, description, display_order, status) VALUES (?, ?, ?, ?, 'active')`)
      .run(name, slug, description, displayOrder);
    const categoryId = Number(inserted.lastInsertRowid);

    // Ensure custom filter hierarchy material branches stay in sync with newly added categories
    const settingsRow = db
      .prepare('SELECT filter_sidebar_json FROM store_settings WHERE id = 1')
      .get() as { filter_sidebar_json: string } | undefined;
    if (settingsRow) {
      const currentFilter = resolveFilterSidebar(settingsRow.filter_sidebar_json);
      let filterChanged = false;
      for (const [mat, list] of Object.entries(currentFilter.nested_categories_by_material)) {
        if (Array.isArray(list) && !list.includes(name)) {
          currentFilter.nested_categories_by_material[mat] = [...list, name];
          filterChanged = true;
        }
      }
      if (currentFilter.category_overrides[name] && currentFilter.category_overrides[name].enabled === false) {
        currentFilter.category_overrides[name].enabled = true;
        filterChanged = true;
      }
      if (filterChanged) {
        db.prepare(`UPDATE store_settings SET filter_sidebar_json = ?, updated_at = datetime('now') WHERE id = 1`).run(
          JSON.stringify(currentFilter)
        );
      }
    }

    writeAuditLog(actor.id, 'category.created', 'category', categoryId, { name, displayOrder });
    const created = db
      .prepare('SELECT c.*, 0 AS product_count FROM categories c WHERE c.id = ?')
      .get(categoryId);
    ok(res, created || { id: categoryId, name, slug, description, display_order: displayOrder, status: 'active', product_count: 0 });
  });

  app.patch('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Category not found.');

    const displayOrder =
      req.body?.display_order !== undefined ? Math.floor(Number(req.body.display_order) || 0) : Number(existing.display_order);
    const status = req.body?.status !== undefined ? String(req.body.status) : String(existing.status);
    const description =
      req.body?.description !== undefined ? String(req.body.description).trim().slice(0, 255) : String(existing.description || '');
    const imageAlt =
      req.body?.image_alt !== undefined ? String(req.body.image_alt).trim().slice(0, 255) : String(existing.image_alt || '');
    if (!['active', 'inactive'].includes(status)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid category status.');
    }
    db.prepare(
      `UPDATE categories SET display_order = ?, status = ?, description = ?, image_alt = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(displayOrder, status, description, imageAlt, id);
    writeAuditLog(actor.id, 'category.updated', 'category', id, { displayOrder, status });
    const updated = db
      .prepare('SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count FROM categories c WHERE c.id = ?')
      .get(id);
    ok(res, updated);
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid category ID.');
    }

    const existing = db
      .prepare('SELECT id, name, slug, image_path FROM categories WHERE id = ?')
      .get(id) as { id: number; name: string; slug: string; image_path: string } | undefined;
    if (!existing) {
      return fail(res, 404, 'NOT_FOUND', 'Category not found.');
    }

    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const productAction = typeof body.product_action === 'string' ? body.product_action.trim().toLowerCase() : '';
    const targetCategoryId =
      body.target_category_id !== undefined && body.target_category_id !== null && String(body.target_category_id).trim() !== ''
        ? Number(body.target_category_id)
        : null;

    const associatedCountRow = db
      .prepare('SELECT COUNT(*) AS c FROM products WHERE category_id = ?')
      .get(id) as { c: number };
    const associatedCount = Number(associatedCountRow?.c || 0);

    let resolvedAction: 'none' | 'recategorize' | 'flag' = 'none';
    let targetCategoryName: string | null = null;

    if (associatedCount > 0) {
      if (productAction !== 'recategorize' && productAction !== 'flag') {
        return fail(
          res,
          400,
          'PRODUCT_HANDLING_REQUIRED',
          `This category has ${associatedCount} associated product(s). Choose whether to re-categorize them or flag-mark them for review.`
        );
      }
      if (productAction === 'recategorize') {
        if (!targetCategoryId || !Number.isInteger(targetCategoryId) || targetCategoryId <= 0 || targetCategoryId === id) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Please select a valid different destination category for associated products.');
        }
        const targetCat = db
          .prepare('SELECT id, name FROM categories WHERE id = ?')
          .get(targetCategoryId) as { id: number; name: string } | undefined;
        if (!targetCat) {
          return fail(res, 404, 'TARGET_NOT_FOUND', 'Selected destination category does not exist.');
        }
        resolvedAction = 'recategorize';
        targetCategoryName = targetCat.name;
      } else {
        resolvedAction = 'flag';
      }
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      if (associatedCount > 0) {
        if (resolvedAction === 'recategorize' && targetCategoryId !== null) {
          db.prepare(
            `UPDATE products
             SET category_id = ?, category_flag = '', flagged_category_name = '', updated_at = datetime('now')
             WHERE category_id = ?`
          ).run(targetCategoryId, id);
        } else {
          db.prepare(
            `UPDATE products
             SET category_id = NULL,
                 status = 'draft',
                 category_flag = 'needs_recategorization',
                 flagged_category_name = ?,
                 updated_at = datetime('now')
             WHERE category_id = ?`
          ).run(existing.name, id);
        }
      }

      const del = db.prepare('DELETE FROM categories WHERE id = ?').run(id);
      if (del.changes === 0) {
        db.exec('ROLLBACK');
        return fail(res, 404, 'NOT_FOUND', 'Category not found.');
      }

      const settingsRow = db
        .prepare('SELECT filter_sidebar_json FROM store_settings WHERE id = 1')
        .get() as { filter_sidebar_json: string } | undefined;
      if (settingsRow) {
        const currentFilter = resolveFilterSidebar(settingsRow.filter_sidebar_json);
        let filterChanged = false;
        if (currentFilter.category_overrides[existing.name]) {
          delete currentFilter.category_overrides[existing.name];
          filterChanged = true;
        }
        if (currentFilter.nested_materials_by_category[existing.name]) {
          delete currentFilter.nested_materials_by_category[existing.name];
          filterChanged = true;
        }
        for (const [mat, list] of Object.entries(currentFilter.nested_categories_by_material)) {
          if (Array.isArray(list) && list.includes(existing.name)) {
            currentFilter.nested_categories_by_material[mat] = list.filter((item) => item !== existing.name);
            filterChanged = true;
          }
        }
        if (filterChanged) {
          db.prepare(`UPDATE store_settings SET filter_sidebar_json = ?, updated_at = datetime('now') WHERE id = 1`).run(
            JSON.stringify(currentFilter)
          );
        }
      }

      writeAuditLog(actor.id, 'category.deleted', 'category', id, {
        name: existing.name,
        affected_products: associatedCount,
        product_action: resolvedAction,
        target_category_id: resolvedAction === 'recategorize' ? targetCategoryId : null,
        target_category_name: targetCategoryName,
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (existing.image_path) {
      const oldFile = path.resolve(process.cwd(), 'data', existing.image_path.replace(/^\/+/, ''));
      if (oldFile.startsWith(uploadsRoot + path.sep) && fs.existsSync(oldFile)) {
        fs.unlinkSync(oldFile);
      }
    }

    ok(res, {
      deleted: true,
      id,
      name: existing.name,
      affected_products: associatedCount,
      product_action: resolvedAction,
      target_category_id: resolvedAction === 'recategorize' ? targetCategoryId : null,
      target_category_name: targetCategoryName,
    });
  });

  app.post('/api/admin/categories/:id/image', requireAdmin, uploadMemory.single('image'), (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, name, image_path FROM categories WHERE id = ?').get(id) as
      | { id: number; name: string; image_path: string }
      | undefined;
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Category not found.');
    if (!req.file) return fail(res, 400, 'NO_FILE', 'Please select a category image file.');

    const ext = detectImageExtension(req.file.buffer);
    if (!ext) return fail(res, 400, 'INVALID_FILE', 'Only JPEG, PNG, and WebP images are permitted.');

    const filename = `cat-${id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(uploadsRoot, 'categories', filename), req.file.buffer);
    const imagePath = `/uploads/categories/${filename}`;
    const imageAlt = String(req.body?.image_alt || '').trim().slice(0, 255);

    if (imageAlt) {
      db.prepare(`UPDATE categories SET image_path = ?, image_alt = ?, updated_at = datetime('now') WHERE id = ?`).run(
        imagePath,
        imageAlt,
        id
      );
    } else {
      db.prepare(`UPDATE categories SET image_path = ?, updated_at = datetime('now') WHERE id = ?`).run(imagePath, id);
    }

    if (existing.image_path) {
      const oldFile = path.resolve(process.cwd(), 'data', existing.image_path.replace(/^\/+/, ''));
      if (oldFile.startsWith(uploadsRoot) && fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
    }

    writeAuditLog(actor.id, 'category.image_uploaded', 'category', id, { imagePath, name: existing.name });
    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    ok(res, updated);
  });

  app.delete('/api/admin/categories/:id/image', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, name, image_path FROM categories WHERE id = ?').get(id) as
      | { id: number; name: string; image_path: string }
      | undefined;
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Category not found.');

    db.prepare(`UPDATE categories SET image_path = '', updated_at = datetime('now') WHERE id = ?`).run(id);
    if (existing.image_path) {
      const oldFile = path.resolve(process.cwd(), 'data', existing.image_path.replace(/^\/+/, ''));
      if (oldFile.startsWith(uploadsRoot) && fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
    }

    writeAuditLog(actor.id, 'category.image_removed', 'category', id, { name: existing.name });
    const updated = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    ok(res, updated);
  });

  app.get('/api/admin/orders', requireAdmin, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const where: string[] = ['1=1'];
    const params: Array<string | number> = [];

    if (status) {
      where.push('fulfilment_status = ?');
      params.push(status);
    }
    if (q) {
      const like = `%${q}%`;
      where.push('(LOWER(order_number) LIKE ? OR LOWER(recipient) LIKE ? OR phone LIKE ?)');
      params.push(like, like, like);
    }

    const rows = db
      .prepare(`SELECT * FROM orders WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 250`)
      .all(...params);
    ok(res, rows);
  });

  app.get('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!order) return fail(res, 404, 'NOT_FOUND', 'Order not found.');
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(id);
    ok(res, {
      order: {
        ...order,
        address: JSON.parse(String(order.address_json || '{}')),
        items,
      },
    });
  });

  const VALID_SHIPMENT_STATUSES = new Set(['', 'label_created', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered']);
  const VALID_PAYMENT_STATUSES = new Set(['unpaid', 'pending', 'paid', 'failed', 'refunded']);

  app.patch('/api/admin/orders/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | {
          id: number;
          fulfilment_status: string;
          order_number: string;
          delivery_partner: string;
          tracking_number: string;
          tracking_url: string;
          shipment_status: string;
          payment_status: string;
        }
      | undefined;
    if (!order) return fail(res, 404, 'NOT_FOUND', 'Order not found.');

    const hasFulfilment = req.body?.fulfilment_status !== undefined;
    const current = order.fulfilment_status;
    let nextStatus = current;
    if (hasFulfilment) {
      nextStatus = String(req.body.fulfilment_status || '');
      if (!ORDER_STATES.includes(nextStatus as (typeof ORDER_STATES)[number])) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Invalid fulfilment status.');
      }
      if (current !== nextStatus && !TRANSITIONS[current]?.includes(nextStatus)) {
        return fail(res, 409, 'INVALID_TRANSITION', `Cannot transition order from ${current} to ${nextStatus}.`);
      }
    }

    let nextPartner = String(order.delivery_partner || 'manual');
    if (req.body?.delivery_partner !== undefined) {
      const dp = String(req.body.delivery_partner || '').trim() as DeliveryPartnerId;
      if (!VALID_DELIVERY_PARTNERS.has(dp)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported delivery partner.');
      }
      nextPartner = dp;
    }

    let nextTrackingNumber = String(order.tracking_number || '');
    if (req.body?.tracking_number !== undefined) {
      const tn = String(req.body.tracking_number || '').trim();
      if (tn && !/^[A-Za-z0-9._-]{3,80}$/.test(tn)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Tracking / AWB number must be 3–80 alphanumeric, dot, dash, or underscore characters.');
      }
      nextTrackingNumber = tn;
    }

    let nextTrackingUrl = String(order.tracking_url || '');
    if (req.body?.tracking_url !== undefined) {
      const urlCheck = sanitizeTrackingTemplate(req.body.tracking_url);
      if (!urlCheck.valid) {
        return fail(res, 400, 'VALIDATION_ERROR', urlCheck.error);
      }
      nextTrackingUrl = urlCheck.value;
    }
    if (!nextTrackingUrl && nextTrackingNumber) {
      const sRow = db.prepare('SELECT integrations_json FROM store_settings WHERE id = 1').get() as { integrations_json?: string } | undefined;
      const cfg = resolveIntegrations(sRow?.integrations_json);
      if (cfg.tracking_url_template) {
        const autoUrl = sanitizeTrackingTemplate(cfg.tracking_url_template + encodeURIComponent(nextTrackingNumber));
        if (autoUrl.valid) nextTrackingUrl = autoUrl.value;
      }
    }

    let nextShipmentStatus = String(order.shipment_status || '');
    if (req.body?.shipment_status !== undefined) {
      const ss = String(req.body.shipment_status || '').trim();
      if (!VALID_SHIPMENT_STATUSES.has(ss)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Invalid shipment status.');
      }
      nextShipmentStatus = ss;
    }

    let nextPaymentStatus = String(order.payment_status || 'unpaid');
    if (req.body?.payment_status !== undefined) {
      const ps = String(req.body.payment_status || '').trim();
      if (!VALID_PAYMENT_STATUSES.has(ps)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Invalid payment status.');
      }
      nextPaymentStatus = ps;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE orders
         SET fulfilment_status = ?,
             delivery_partner = ?,
             tracking_number = ?,
             tracking_url = ?,
             shipment_status = ?,
             payment_status = ?,
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(nextStatus, nextPartner, nextTrackingNumber, nextTrackingUrl, nextShipmentStatus, nextPaymentStatus, id);

      if (nextStatus === 'cancelled' && current !== 'cancelled') {
        const items = db
          .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ? AND product_id IS NOT NULL')
          .all(id) as Array<{ product_id: number; quantity: number }>;
        const restore = db.prepare(`UPDATE products SET stock = stock + ?, updated_at = datetime('now') WHERE id = ?`);
        const move = db.prepare(
          `INSERT INTO inventory_movements (product_id, quantity_delta, reason, reference_type, reference_id, actor_user_id)
           VALUES (?, ?, 'Order cancelled', 'order', ?, ?)`
        );
        for (const item of items) {
          restore.run(item.quantity, item.product_id);
          move.run(item.product_id, item.quantity, id, actor.id);
        }
      }

      const auditAction = current !== nextStatus ? 'order.status_changed' : 'order.tracking_updated';
      db.prepare(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
         VALUES (?, ?, 'order', ?, ?)`
      ).run(
        actor.id,
        auditAction,
        id,
        JSON.stringify({
          from: current,
          to: nextStatus,
          delivery_partner: nextPartner,
          tracking_number: nextTrackingNumber,
          shipment_status: nextShipmentStatus,
          payment_status: nextPaymentStatus,
        })
      );

      db.exec('COMMIT');

      const statusChanged = current !== nextStatus;
      const shipmentChanged = String(order.shipment_status || '') !== nextShipmentStatus;
      const trackingChanged =
        (String(order.tracking_number || '') !== nextTrackingNumber && Boolean(nextTrackingNumber)) ||
        (String(order.tracking_url || '') !== nextTrackingUrl && Boolean(nextTrackingUrl));

      const alertMilestone =
        nextShipmentStatus ||
        (nextStatus === 'delivered' ? 'delivered' : nextStatus === 'shipped' ? 'in_transit' : '');

      const publicOrigin = resolvePublicAppUrl(req);
      const paymentMarkedPaid = nextPaymentStatus === 'paid' && String(order.payment_status || '') !== 'paid';
      const maybeSendStandardOrderEmail = (skipEmail: boolean) => {
        if (skipEmail) return;
        if ((nextStatus === 'delivered' || nextShipmentStatus === 'delivered') && (statusChanged || shipmentChanged)) {
          void sendOrderNotificationEmail({ db, orderId: id, eventType: 'delivery_status', appUrl: publicOrigin });
        } else if (nextStatus === 'cancelled' && statusChanged) {
          void sendOrderNotificationEmail({ db, orderId: id, eventType: 'delivery_status', appUrl: publicOrigin });
        } else if (statusChanged || shipmentChanged || trackingChanged) {
          void sendOrderNotificationEmail({ db, orderId: id, eventType: 'shipping_update', appUrl: publicOrigin });
        } else if (paymentMarkedPaid) {
          void sendOrderNotificationEmail({ db, orderId: id, eventType: 'order_confirmation', appUrl: publicOrigin });
        }
      };

      if (alertMilestone && (statusChanged || shipmentChanged)) {
        void dispatchSubscribedShipmentAlerts({
          db,
          orderId: id,
          milestoneStatus: alertMilestone,
        })
          .then((alertRes) => maybeSendStandardOrderEmail(alertRes.emailSent))
          .catch(() => maybeSendStandardOrderEmail(false));
      } else {
        maybeSendStandardOrderEmail(false);
      }

      ok(res, {
        fulfilment_status: nextStatus,
        delivery_partner: nextPartner,
        tracking_number: nextTrackingNumber,
        tracking_url: nextTrackingUrl,
        shipment_status: nextShipmentStatus,
        payment_status: nextPaymentStatus,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  app.get('/api/admin/email-logs', requireAdmin, (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 40));
    const rows = db
      .prepare(
        `SELECT id, order_id, event_type, recipient_email, subject, provider, provider_message_id, status, error_message, created_at
         FROM email_logs
         ORDER BY id DESC
         LIMIT ?`
      )
      .all(limit);
    ok(res, { logs: rows, service: getEmailServiceStatus() });
  });

  app.post('/api/admin/inventory', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const productId = Number(req.body?.product_id);
    const delta = Math.trunc(Number(req.body?.quantity_delta));
    const reason = String(req.body?.reason || '').trim();

    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(delta) || delta === 0 || reason.length < 4) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Provide a valid product, non-zero quantity change, and reason (min 4 chars).');
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const prod = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId) as
        | { id: number; stock: number }
        | undefined;
      if (!prod) {
        db.exec('ROLLBACK');
        return fail(res, 404, 'NOT_FOUND', 'Product not found.');
      }
      const nextStock = prod.stock + delta;
      if (nextStock < 0) {
        db.exec('ROLLBACK');
        return fail(res, 409, 'NEGATIVE_STOCK', `Cannot reduce stock below zero (current stock: ${prod.stock}).`);
      }

      db.prepare(`UPDATE products SET stock = ?, updated_at = datetime('now') WHERE id = ?`).run(nextStock, productId);
      db.prepare(
        `INSERT INTO inventory_movements (product_id, quantity_delta, reason, reference_type, actor_user_id)
         VALUES (?, ?, ?, 'manual', ?)`
      ).run(productId, delta, reason, actor.id);
      writeAuditLog(actor.id, 'inventory.adjusted', 'product', productId, { delta, reason, nextStock });
      db.exec('COMMIT');
      const alertSettingsRow = db.prepare('SELECT integrations_json FROM store_settings WHERE id = 1').get() as
        | { integrations_json?: string }
        | undefined;
      const alertSettings = resolveInventoryAlertSettings(alertSettingsRow?.integrations_json);
      const prodMeta = db.prepare('SELECT status FROM products WHERE id = ?').get(productId) as
        | { status?: string }
        | undefined;
      const lowStockTriggered =
        alertSettings.low_stock_alerts_enabled &&
        prodMeta?.status !== 'archived' &&
        nextStock < alertSettings.low_stock_threshold;
      ok(res, {
        stock: nextStock,
        low_stock_threshold: alertSettings.low_stock_threshold,
        low_stock_alerts_enabled: alertSettings.low_stock_alerts_enabled,
        low_stock_triggered: lowStockTriggered,
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  app.get('/api/admin/inventory/alert-settings', requireAdmin, (_req, res) => {
    ok(res, getLowStockSnapshot());
  });

  app.patch('/api/admin/inventory/alert-settings', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const row = db
      .prepare('SELECT integrations_json FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string } | undefined;
    let existingRaw: Record<string, unknown> = {};
    if (row?.integrations_json) {
      try {
        const parsed = JSON.parse(row.integrations_json);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          existingRaw = parsed as Record<string, unknown>;
        }
      } catch {
        existingRaw = {};
      }
    }
    const currentAlerts = resolveInventoryAlertSettings(row?.integrations_json);
    let nextThreshold = currentAlerts.low_stock_threshold;
    let nextEnabled = currentAlerts.low_stock_alerts_enabled;

    if (req.body?.low_stock_threshold !== undefined) {
      const rawVal = Number(req.body.low_stock_threshold);
      if (!Number.isInteger(rawVal) || rawVal < 1 || rawVal > MAX_LOW_STOCK_THRESHOLD) {
        return fail(
          res,
          400,
          'VALIDATION_ERROR',
          `Low-stock threshold must be a whole number between 1 and ${MAX_LOW_STOCK_THRESHOLD}.`
        );
      }
      nextThreshold = rawVal;
    }
    if (req.body?.low_stock_alerts_enabled !== undefined) {
      if (typeof req.body.low_stock_alerts_enabled !== 'boolean') {
        return fail(res, 400, 'VALIDATION_ERROR', 'Alert enabled flag must be true or false.');
      }
      nextEnabled = req.body.low_stock_alerts_enabled;
    }

    const nextJson = JSON.stringify({
      ...existingRaw,
      low_stock_threshold: nextThreshold,
      low_stock_alerts_enabled: nextEnabled,
    });
    db.prepare(`UPDATE store_settings SET integrations_json = ?, updated_at = datetime('now') WHERE id = 1`).run(nextJson);
    writeAuditLog(actor.id, 'inventory.alert_threshold_updated', 'store_settings', 1, {
      low_stock_threshold: nextThreshold,
      low_stock_alerts_enabled: nextEnabled,
    });
    ok(res, getLowStockSnapshot());
  });

  app.get('/api/admin/store-settings', requireAdmin, (_req, res) => {
    const row = db
      .prepare('SELECT theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json, integrations_json, updated_at FROM store_settings WHERE id = 1')
      .get() as
      | { theme_preset: string; theme_config_json: string; whatsapp_number: string; trust_strip_json: string; filter_sidebar_json: string; integrations_json: string; updated_at: string }
      | undefined;
    const preset = row?.theme_preset || 'heritage';
    ok(res, {
      theme_preset: preset,
      theme_config: resolveThemeConfig(preset, row?.theme_config_json),
      whatsapp_number: row?.whatsapp_number || '',
      trust_strip: resolveTrustStrip(row?.trust_strip_json),
      filter_sidebar: resolveFilterSidebar(row?.filter_sidebar_json),
      integrations: resolveIntegrations(row?.integrations_json),
      updated_at: row?.updated_at,
    });
  });

  app.get('/api/admin/integrations', requireAdmin, (_req, res) => {
    const row = db
      .prepare('SELECT integrations_json, updated_at FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string; updated_at?: string } | undefined;
    ok(res, {
      settings: resolveIntegrations(row?.integrations_json),
      server_status: getServerEnvIntegrationsStatus(),
      updated_at: row?.updated_at || null,
    });
  });

  app.patch('/api/admin/integrations', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const row = db
      .prepare('SELECT integrations_json FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string } | undefined;
    const current = resolveIntegrations(row?.integrations_json);
    const parsed = parseIntegrationsInput(req.body, current);
    if (!parsed.valid) {
      return fail(res, 400, 'VALIDATION_ERROR', parsed.error);
    }

    const alertSettings = resolveInventoryAlertSettings(row?.integrations_json);
    const nextJson = JSON.stringify({ ...parsed.value, ...alertSettings });
    db.prepare(`UPDATE store_settings SET integrations_json = ?, updated_at = datetime('now') WHERE id = 1`).run(nextJson);
    writeAuditLog(actor.id, 'integrations.updated', 'store_settings', 1, {
      payment_gateway: parsed.value.payment_gateway,
      payment_mode: parsed.value.payment_mode,
      cod_enabled: parsed.value.cod_enabled,
      online_payment_enabled: parsed.value.online_payment_enabled,
      delivery_partner: parsed.value.delivery_partner,
      delivery_mode: parsed.value.delivery_mode,
      free_shipping_threshold: parsed.value.free_shipping_threshold,
      shipping_fee: parsed.value.shipping_fee,
    });

    const updated = db
      .prepare('SELECT integrations_json, updated_at FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string; updated_at?: string } | undefined;

    ok(res, {
      settings: resolveIntegrations(updated?.integrations_json),
      server_status: getServerEnvIntegrationsStatus(),
      updated_at: updated?.updated_at || new Date().toISOString(),
    });
  });

  app.post('/api/admin/integrations/verify', requireAdmin, (_req, res) => {
    const row = db
      .prepare('SELECT integrations_json FROM store_settings WHERE id = 1')
      .get() as { integrations_json?: string } | undefined;
    const settings = resolveIntegrations(row?.integrations_json);
    const serverStatus = getServerEnvIntegrationsStatus();

    const gwKeyMap = serverStatus.payment_gateways as Record<string, { label: string; configured: boolean }>;
    const dpKeyMap = serverStatus.delivery_partners as Record<string, { label: string; configured: boolean }>;

    const paymentReady =
      settings.payment_gateway === 'cod_only' ||
      settings.payment_gateway === 'upi_manual' ||
      Boolean(gwKeyMap[settings.payment_gateway]?.configured);
    const deliveryReady =
      settings.delivery_partner === 'manual' ||
      settings.delivery_partner === 'indiapost' ||
      Boolean(dpKeyMap[settings.delivery_partner]?.configured);

    ok(res, {
      payment: {
        provider: settings.payment_gateway,
        ready: paymentReady,
        message: paymentReady
          ? `Payment configuration (${settings.payment_gateway}) is ready in ${settings.payment_mode} mode.`
          : `Selected payment gateway (${settings.payment_gateway}) requires its server environment secrets to be set in Settings → Secrets.`,
      },
      delivery: {
        provider: settings.delivery_partner,
        ready: deliveryReady,
        message: deliveryReady
          ? `Delivery partner (${settings.delivery_partner}) is ready in ${settings.delivery_mode} mode.`
          : `Selected delivery partner (${settings.delivery_partner}) requires its server environment secrets to be set in Settings → Secrets.`,
      },
      server_status: serverStatus,
    });
  });

  app.patch('/api/admin/store-settings', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const current = db
      .prepare('SELECT theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json FROM store_settings WHERE id = 1')
      .get() as
      | { theme_preset: string; theme_config_json: string; whatsapp_number: string; trust_strip_json: string; filter_sidebar_json: string }
      | undefined;
    const preset =
      req.body?.theme_preset !== undefined ? String(req.body.theme_preset) : current?.theme_preset || 'heritage';
    if (!VALID_THEMES.has(preset)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported theme preset.');
    }

    let themeConfig = resolveThemeConfig(preset, current?.theme_config_json);
    if (req.body?.theme_config !== undefined) {
      if (!req.body.theme_config || typeof req.body.theme_config !== 'object' || Array.isArray(req.body.theme_config)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Invalid theme configuration payload.');
      }
      const incoming = req.body.theme_config as Record<string, unknown>;
      const isPresetSwitch = req.body?.theme_preset !== undefined && req.body.theme_preset !== 'custom';
      const base = isPresetSwitch
        ? {
            ...(STORE_THEME_PRESETS[preset] || themeConfig),
            product_image_ratio: themeConfig.product_image_ratio,
            product_image_fit: themeConfig.product_image_fit,
            hero_image_ratio: themeConfig.hero_image_ratio,
            banner_image_ratio: themeConfig.banner_image_ratio,
            category_image_ratio: themeConfig.category_image_ratio,
            logo_path: themeConfig.logo_path,
            logo_alt: themeConfig.logo_alt,
            logo_image_ratio: themeConfig.logo_image_ratio,
            logo_image_fit: themeConfig.logo_image_fit,
          }
        : themeConfig;
      const nextConfig: StoreThemeConfig = { ...base };

      for (const key of THEME_COLOR_KEYS) {
        if (incoming[key] !== undefined) {
          if (!isValidHexColor(incoming[key])) {
            return fail(res, 400, 'VALIDATION_ERROR', `Invalid hex color for ${key.replace(/_/g, ' ')}. Use #RRGGBB format.`);
          }
          const normalizedHex = incoming[key].trim().toLowerCase();
          if (key === 'header_bg' && !isDarkHexColor(normalizedHex)) {
            return fail(
              res,
              400,
              'VALIDATION_ERROR',
              'Header background must always be a dark colour so the brand logo and header actions remain readable.'
            );
          }
          nextConfig[key] = normalizedHex;
        }
      }
      if (!isDarkHexColor(nextConfig.header_bg)) {
        nextConfig.header_bg = '#13332c';
      }
      if (isDarkHexColor(nextConfig.header_text)) {
        nextConfig.header_text = '#f8f5ec';
      }
      if (incoming.display_font !== undefined) {
        const font = String(incoming.display_font);
        if (!VALID_DISPLAY_FONTS.has(font)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported display font selection.');
        }
        nextConfig.display_font = font;
      }
      if (incoming.body_font !== undefined) {
        const font = String(incoming.body_font);
        if (!VALID_BODY_FONTS.has(font)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported body font selection.');
        }
        nextConfig.body_font = font;
      }
      if (incoming.body_size !== undefined) {
        const size = String(incoming.body_size);
        if (!VALID_BODY_SIZES.has(size)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported base text size.');
        }
        nextConfig.body_size = size;
      }
      if (incoming.heading_weight !== undefined) {
        const weight = String(incoming.heading_weight);
        if (!VALID_HEADING_WEIGHTS.has(weight)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported heading weight.');
        }
        nextConfig.heading_weight = weight;
      }
      if (incoming.product_image_ratio !== undefined) {
        const ratio = String(incoming.product_image_ratio);
        if (!VALID_PRODUCT_RATIOS.has(ratio)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported product card image ratio.');
        }
        nextConfig.product_image_ratio = ratio;
      }
      if (incoming.product_image_fit !== undefined) {
        const fit = String(incoming.product_image_fit);
        if (!VALID_IMAGE_FITS.has(fit)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported product image fit mode.');
        }
        nextConfig.product_image_fit = fit;
      }
      if (incoming.hero_image_ratio !== undefined) {
        const ratio = String(incoming.hero_image_ratio);
        if (!VALID_HERO_RATIOS.has(ratio)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported top hero banner image ratio.');
        }
        nextConfig.hero_image_ratio = ratio;
      }
      if (incoming.banner_image_ratio !== undefined) {
        const ratio = String(incoming.banner_image_ratio);
        if (!VALID_BANNER_RATIOS.has(ratio)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported promotional banner image ratio.');
        }
        nextConfig.banner_image_ratio = ratio;
      }
      if (incoming.category_image_ratio !== undefined) {
        const ratio = String(incoming.category_image_ratio);
        if (!VALID_CATEGORY_RATIOS.has(ratio)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported category card image ratio.');
        }
        nextConfig.category_image_ratio = ratio;
      }
      if (incoming.logo_image_ratio !== undefined) {
        const ratio = String(incoming.logo_image_ratio);
        if (!VALID_LOGO_RATIOS.has(ratio)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported logo image ratio.');
        }
        nextConfig.logo_image_ratio = ratio;
      }
      if (incoming.logo_image_fit !== undefined) {
        const fit = String(incoming.logo_image_fit);
        if (!VALID_IMAGE_FITS.has(fit)) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported logo image fit mode.');
        }
        nextConfig.logo_image_fit = fit;
      }
      if (incoming.logo_alt !== undefined) {
        const alt = String(incoming.logo_alt).trim().slice(0, 120);
        nextConfig.logo_alt = alt || DEFAULT_LOGO_ALT;
      }
      if (incoming.logo_path !== undefined) {
        const safeLogo = sanitizeLogoPath(incoming.logo_path);
        if (!safeLogo) {
          return fail(res, 400, 'VALIDATION_ERROR', 'Invalid store logo path.');
        }
        nextConfig.logo_path = safeLogo;
      }
      themeConfig = nextConfig;
    } else if (req.body?.theme_preset !== undefined && req.body.theme_preset !== 'custom') {
      themeConfig = {
        ...(STORE_THEME_PRESETS[preset] || STORE_THEME_PRESETS.heritage),
        product_image_ratio: themeConfig.product_image_ratio,
        product_image_fit: themeConfig.product_image_fit,
        hero_image_ratio: themeConfig.hero_image_ratio,
        banner_image_ratio: themeConfig.banner_image_ratio,
        category_image_ratio: themeConfig.category_image_ratio,
        logo_path: themeConfig.logo_path,
        logo_alt: themeConfig.logo_alt,
        logo_image_ratio: themeConfig.logo_image_ratio,
        logo_image_fit: themeConfig.logo_image_fit,
      };
    }

    let whatsappNumber = current?.whatsapp_number || '';
    if (req.body?.whatsapp_number !== undefined) {
      const cleaned = String(req.body.whatsapp_number).replace(/[^\d]/g, '');
      if (cleaned.length > 0 && (cleaned.length < 7 || cleaned.length > 15)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Enter a valid WhatsApp number with country code (7 to 15 digits).');
      }
      whatsappNumber = cleaned;
    }

    let trustStrip = resolveTrustStrip(current?.trust_strip_json);
    if (req.body?.trust_strip !== undefined) {
      const parsedStrip = parseTrustStripInput(req.body.trust_strip, trustStrip);
      if (!parsedStrip.valid) {
        return fail(res, 400, 'VALIDATION_ERROR', parsedStrip.error);
      }
      trustStrip = parsedStrip.value;
    }

    let filterSidebar = resolveFilterSidebar(current?.filter_sidebar_json);
    if (req.body?.filter_sidebar !== undefined) {
      const parsedSidebar = parseFilterSidebarInput(req.body.filter_sidebar, filterSidebar);
      if (!parsedSidebar.valid) {
        return fail(res, 400, 'VALIDATION_ERROR', parsedSidebar.error);
      }
      filterSidebar = parsedSidebar.value;
    }

    const themeConfigJson = JSON.stringify(themeConfig);
    const trustStripJson = JSON.stringify(trustStrip);
    const filterSidebarJson = JSON.stringify(filterSidebar);
    db.prepare(
      `UPDATE store_settings SET theme_preset = ?, theme_config_json = ?, whatsapp_number = ?, trust_strip_json = ?, filter_sidebar_json = ?, updated_at = datetime('now') WHERE id = 1`
    ).run(preset, themeConfigJson, whatsappNumber, trustStripJson, filterSidebarJson);
    writeAuditLog(actor.id, 'store_settings.updated', 'store_settings', 1, {
      theme_preset: preset,
      theme_config: themeConfig,
      whatsapp_number: whatsappNumber,
      trust_strip: trustStrip,
      filter_sidebar: filterSidebar,
    });
    ok(res, {
      theme_preset: preset,
      theme_config: themeConfig,
      whatsapp_number: whatsappNumber,
      trust_strip: trustStrip,
      filter_sidebar: filterSidebar,
      updated_at: new Date().toISOString(),
    });
  });

  app.post('/api/admin/store-logo', requireAdmin, uploadMemory.single('image'), (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    if (!req.file) return fail(res, 400, 'NO_FILE', 'Please select a logo image file.');

    const ext = detectImageExtension(req.file.buffer);
    if (!ext) {
      return fail(res, 400, 'INVALID_FILE', 'Only JPEG, PNG, and WebP images are permitted for the store logo.');
    }

    const row = db
      .prepare('SELECT theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json FROM store_settings WHERE id = 1')
      .get() as
      | { theme_preset: string; theme_config_json: string; whatsapp_number: string; trust_strip_json: string; filter_sidebar_json: string }
      | undefined;
    const preset = row?.theme_preset || 'heritage';
    const currentConfig = resolveThemeConfig(preset, row?.theme_config_json);
    const previousLogoPath = currentConfig.logo_path;

    let nextRatio = currentConfig.logo_image_ratio;
    if (req.body?.logo_image_ratio !== undefined) {
      const candidateRatio = String(req.body.logo_image_ratio).trim();
      if (!VALID_LOGO_RATIOS.has(candidateRatio)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported logo image ratio.');
      }
      nextRatio = candidateRatio;
    }

    let nextFit = currentConfig.logo_image_fit;
    if (req.body?.logo_image_fit !== undefined) {
      const candidateFit = String(req.body.logo_image_fit).trim();
      if (!VALID_IMAGE_FITS.has(candidateFit)) {
        return fail(res, 400, 'VALIDATION_ERROR', 'Unsupported logo image fit mode.');
      }
      nextFit = candidateFit;
    }

    let nextAlt = currentConfig.logo_alt || DEFAULT_LOGO_ALT;
    if (req.body?.logo_alt !== undefined) {
      const cleanedAlt = String(req.body.logo_alt).trim().slice(0, 120);
      if (cleanedAlt) nextAlt = cleanedAlt;
    }

    const filename = `logo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(brandingUploadsRoot, filename), req.file.buffer);
    const logoPath = `/uploads/branding/${filename}`;

    const nextConfig: StoreThemeConfig = {
      ...currentConfig,
      logo_path: logoPath,
      logo_alt: nextAlt,
      logo_image_ratio: nextRatio,
      logo_image_fit: nextFit,
    };

    db.prepare(`UPDATE store_settings SET theme_config_json = ?, updated_at = datetime('now') WHERE id = 1`).run(
      JSON.stringify(nextConfig)
    );
    removeOldBrandingLogo(previousLogoPath);
    writeAuditLog(actor.id, 'store_logo.uploaded', 'store_settings', 1, {
      logo_path: logoPath,
      logo_image_ratio: nextRatio,
      logo_image_fit: nextFit,
    });

    const updated = db
      .prepare('SELECT theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json, updated_at FROM store_settings WHERE id = 1')
      .get() as { theme_preset: string; theme_config_json: string; whatsapp_number: string; trust_strip_json: string; filter_sidebar_json: string; updated_at: string };

    ok(res, {
      theme_preset: updated.theme_preset,
      theme_config: resolveThemeConfig(updated.theme_preset, updated.theme_config_json),
      whatsapp_number: updated.whatsapp_number || '',
      trust_strip: resolveTrustStrip(updated.trust_strip_json),
      filter_sidebar: resolveFilterSidebar(updated.filter_sidebar_json),
      updated_at: updated.updated_at,
    });
  });

  app.delete('/api/admin/store-logo', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const row = db
      .prepare('SELECT theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json FROM store_settings WHERE id = 1')
      .get() as
      | { theme_preset: string; theme_config_json: string; whatsapp_number: string; trust_strip_json: string; filter_sidebar_json: string }
      | undefined;
    const preset = row?.theme_preset || 'heritage';
    const currentConfig = resolveThemeConfig(preset, row?.theme_config_json);
    const previousLogoPath = currentConfig.logo_path;

    const nextConfig: StoreThemeConfig = {
      ...currentConfig,
      logo_path: DEFAULT_LOGO_PATH,
      logo_alt: DEFAULT_LOGO_ALT,
      logo_image_ratio: '3 / 1',
      logo_image_fit: 'contain',
    };

    db.prepare(`UPDATE store_settings SET theme_config_json = ?, updated_at = datetime('now') WHERE id = 1`).run(
      JSON.stringify(nextConfig)
    );
    removeOldBrandingLogo(previousLogoPath);
    writeAuditLog(actor.id, 'store_logo.reset', 'store_settings', 1, {
      logo_path: DEFAULT_LOGO_PATH,
    });

    const updated = db
      .prepare('SELECT theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json, updated_at FROM store_settings WHERE id = 1')
      .get() as { theme_preset: string; theme_config_json: string; whatsapp_number: string; trust_strip_json: string; filter_sidebar_json: string; updated_at: string };

    ok(res, {
      theme_preset: updated.theme_preset,
      theme_config: resolveThemeConfig(updated.theme_preset, updated.theme_config_json),
      whatsapp_number: updated.whatsapp_number || '',
      trust_strip: resolveTrustStrip(updated.trust_strip_json),
      filter_sidebar: resolveFilterSidebar(updated.filter_sidebar_json),
      updated_at: updated.updated_at,
    });
  });

  // Admin Banners CRUD
  app.get('/api/admin/banners', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id DESC').all();
    ok(res, rows);
  });

  app.post('/api/admin/banners', requireAdmin, uploadBannerMedia.single('image'), (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const title = String(req.body?.title || '').trim();
    const altText = String(req.body?.alt_text || '').trim().slice(0, 255);
    const targetUrl = sanitizeBannerTargetUrl(req.body?.target_url, '');
    const ctaLabel = String(req.body?.cta_label || '').trim().slice(0, 60);
    const isFestive = String(req.body?.is_festive) === '1' ? 1 : 0;
    const sortOrder = Math.max(0, Math.min(99, Number(req.body?.sort_order) || 0));
    const status = ['active', 'draft', 'inactive'].includes(String(req.body?.status)) ? String(req.body.status) : 'active';

    if (!title) return fail(res, 400, 'VALIDATION_ERROR', 'Banner title is required.');
    if (!req.file) return fail(res, 400, 'NO_FILE', 'Banner image or video is required.');

    const detected = detectMediaExtension(req.file.buffer);
    if (!detected) {
      return fail(res, 400, 'INVALID_FILE', 'Only JPEG, PNG, WebP images or MP4, WebM videos are permitted.');
    }

    const filename = `banner-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${detected.ext}`;
    fs.writeFileSync(path.join(uploadsRoot, 'banners', filename), req.file.buffer);
    const imagePath = `/uploads/banners/${filename}`;

    const inserted = db
      .prepare(
        `INSERT INTO banners (title, media_type, image_path, alt_text, target_url, cta_label, is_festive, sort_order, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(title, detected.mediaType, imagePath, altText, targetUrl, ctaLabel, isFestive, sortOrder, status);

    writeAuditLog(actor.id, 'banner.created', 'banner', Number(inserted.lastInsertRowid), {
      title,
      status,
      media_type: detected.mediaType,
    });
    ok(res, { id: Number(inserted.lastInsertRowid), image_path: imagePath, media_type: detected.mediaType });
  });

  app.patch('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const status = String(req.body?.status || '');
    if (!['active', 'draft', 'inactive'].includes(status)) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Invalid banner status.');
    }
    const upd = db.prepare('UPDATE banners SET status = ? WHERE id = ?').run(status, id);
    if (upd.changes === 0) return fail(res, 404, 'NOT_FOUND', 'Banner not found.');
    writeAuditLog(actor.id, 'banner.updated', 'banner', id, { status });
    ok(res, { id, status });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const row = db.prepare('SELECT image_path FROM banners WHERE id = ?').get(id) as { image_path: string } | undefined;
    if (!row) return fail(res, 404, 'NOT_FOUND', 'Banner not found.');
    db.prepare('DELETE FROM banners WHERE id = ?').run(id);
    const file = path.resolve(process.cwd(), 'data', row.image_path.replace(/^\/+/, ''));
    if (file.startsWith(uploadsRoot) && fs.existsSync(file)) fs.unlinkSync(file);
    writeAuditLog(actor.id, 'banner.deleted', 'banner', id);
    ok(res, { deleted: true });
  });

  function getAdminHeroPayload() {
    const row = (db.prepare('SELECT * FROM hero_banner WHERE id = 1').get() as Record<string, unknown> | undefined) || {};
    const slides = db
      .prepare('SELECT * FROM hero_slides ORDER BY sort_order ASC, id ASC')
      .all();
    return { ...row, slides };
  }

  // Admin Top Hero Banner & Slides
  app.get('/api/admin/hero-banner', requireAdmin, (_req, res) => {
    ok(res, getAdminHeroPayload());
  });

  app.patch('/api/admin/hero-banner', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const current = db.prepare('SELECT * FROM hero_banner WHERE id = 1').get() as Record<string, unknown> | undefined;
    const pick = (key: string, maxLen: number) => {
      if (req.body?.[key] === undefined || req.body?.[key] === null) return String(current?.[key] ?? '');
      const val = String(req.body[key]).trim().slice(0, maxLen);
      const existingVal = String(current?.[key] ?? '').trim();
      // Preserve previously added details unless replaced with non-empty text
      if (!val && existingVal && !req.body?.allow_clear) return existingVal;
      return val;
    };

    const eyebrow = pick('eyebrow', 120);
    const title_line1 = pick('title_line1', 120);
    const title_emphasis = pick('title_emphasis', 120);
    const description = pick('description', 500);
    const cta_label = pick('cta_label', 60);
    const cta_url = sanitizeBannerTargetUrl(
      req.body?.cta_url !== undefined ? req.body.cta_url : current?.cta_url,
      String(current?.cta_url || '/#productsSection')
    );
    const hero_note = pick('hero_note', 120);
    const proof_title = pick('proof_title', 100);
    const proof_subtitle = pick('proof_subtitle', 120);
    const tag_title = pick('tag_title', 100);
    const tag_subtitle = pick('tag_subtitle', 120);
    const art_caption = pick('art_caption', 120);
    const image_alt = pick('image_alt', 255);

    if (!title_line1 && !title_emphasis) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Hero headline cannot be completely empty.');
    }

    db.prepare(
      `UPDATE hero_banner
       SET eyebrow = ?, title_line1 = ?, title_emphasis = ?, description = ?, cta_label = ?, cta_url = ?, hero_note = ?,
           proof_title = ?, proof_subtitle = ?, tag_title = ?, tag_subtitle = ?, art_caption = ?, image_alt = ?,
           updated_at = datetime('now')
       WHERE id = 1`
    ).run(
      eyebrow,
      title_line1,
      title_emphasis,
      description,
      cta_label,
      cta_url,
      hero_note,
      proof_title,
      proof_subtitle,
      tag_title,
      tag_subtitle,
      art_caption,
      image_alt
    );

    writeAuditLog(actor.id, 'hero_banner.updated', 'hero_banner', 1, { eyebrow, tag_title, cta_url });
    ok(res, getAdminHeroPayload());
  });

  app.post('/api/admin/hero-banner/image', requireAdmin, uploadBannerMedia.single('image'), (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    if (!req.file) return fail(res, 400, 'NO_FILE', 'Please select a banner image or video file.');

    const detected = detectMediaExtension(req.file.buffer);
    if (!detected) {
      return fail(res, 400, 'INVALID_FILE', 'Only JPEG, PNG, WebP images or MP4, WebM videos are permitted.');
    }

    const prev = db
      .prepare('SELECT image_path, media_type, image_alt, tag_title, tag_subtitle, cta_label, cta_url FROM hero_banner WHERE id = 1')
      .get() as
      | {
          image_path: string;
          media_type: string;
          image_alt: string;
          tag_title: string;
          tag_subtitle: string;
          cta_label: string;
          cta_url: string;
        }
      | undefined;

    // Never replace/delete a previously uploaded hero banner media silently: archive it into hero_slides first
    if (prev?.image_path && String(prev.image_path).trim()) {
      const existingSlide = db
        .prepare('SELECT id FROM hero_slides WHERE media_path = ?')
        .get(prev.image_path) as { id: number } | undefined;
      if (!existingSlide) {
        const minOrderRow = db.prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM hero_slides').get() as {
          m: number;
        };
        const preserveOrder = Math.max(0, Number(minOrderRow?.m ?? 0));
        db.prepare(
          `INSERT INTO hero_slides (media_type, media_path, media_alt, title, subtitle, cta_label, target_url, sort_order, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
        ).run(
          prev.media_type === 'video' ? 'video' : 'image',
          prev.image_path,
          prev.image_alt || prev.tag_title || 'Featured collection banner',
          prev.tag_title || '',
          prev.tag_subtitle || '',
          prev.cta_label || 'Explore collection',
          prev.cta_url || '/#productsSection',
          preserveOrder
        );
      }
    }

    const filename = `hero-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${detected.ext}`;
    fs.writeFileSync(path.join(uploadsRoot, 'banners', filename), req.file.buffer);
    const imagePath = `/uploads/banners/${filename}`;
    const imageAlt = String(req.body?.image_alt || '').trim().slice(0, 255);

    if (imageAlt) {
      db.prepare(
        `UPDATE hero_banner SET media_type = ?, image_path = ?, image_alt = ?, updated_at = datetime('now') WHERE id = 1`
      ).run(detected.mediaType, imagePath, imageAlt);
    } else {
      db.prepare(
        `UPDATE hero_banner SET media_type = ?, image_path = ?, updated_at = datetime('now') WHERE id = 1`
      ).run(detected.mediaType, imagePath);
    }

    writeAuditLog(actor.id, 'hero_banner.image_uploaded', 'hero_banner', 1, {
      imagePath,
      media_type: detected.mediaType,
    });
    ok(res, getAdminHeroPayload());
  });

  app.delete('/api/admin/hero-banner/image', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const prev = db.prepare('SELECT image_path FROM hero_banner WHERE id = 1').get() as { image_path: string } | undefined;
    db.prepare(`UPDATE hero_banner SET media_type = 'image', image_path = '', updated_at = datetime('now') WHERE id = 1`).run();
    if (prev?.image_path) {
      const stillUsedInSlides = db.prepare('SELECT id FROM hero_slides WHERE media_path = ?').get(prev.image_path);
      if (!stillUsedInSlides) {
        const oldFile = path.resolve(process.cwd(), 'data', prev.image_path.replace(/^\/+/, ''));
        if (oldFile.startsWith(uploadsRoot) && fs.existsSync(oldFile)) fs.unlinkSync(oldFile);
      }
    }
    writeAuditLog(actor.id, 'hero_banner.image_removed', 'hero_banner', 1);
    ok(res, getAdminHeroPayload());
  });

  app.post('/api/admin/hero-banner/slides', requireAdmin, uploadBannerMedia.array('media', 12), (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const files = (req.files as Express.Multer.File[] | undefined) || [];
    if (!files.length) {
      return fail(res, 400, 'NO_FILE', 'Please select at least one image (JPEG/PNG/WebP) or video (MP4/WebM) file.');
    }

    const title = String(req.body?.title || '').trim().slice(0, 120);
    const subtitle = String(req.body?.subtitle || '').trim().slice(0, 160);
    const ctaLabel = String(req.body?.cta_label || 'Explore collection').trim().slice(0, 60) || 'Explore collection';
    const targetUrl = sanitizeBannerTargetUrl(req.body?.target_url, '/#productsSection');
    const mediaAlt = String(req.body?.media_alt || '').trim().slice(0, 255);
    const baseOrder = Math.max(0, Math.min(999, Number(req.body?.sort_order) || 0));
    const status = req.body?.status === 'inactive' ? 'inactive' : 'active';

    const validatedFiles: Array<{
      buffer: Buffer;
      ext: string;
      mediaType: 'image' | 'video';
    }> = [];
    for (const file of files) {
      const detected = detectMediaExtension(file.buffer);
      if (!detected) {
        return fail(
          res,
          400,
          'INVALID_FILE',
          'All hero slide files must be JPEG, PNG, WebP images or MP4, WebM videos.'
        );
      }
      validatedFiles.push({ buffer: file.buffer, ext: detected.ext, mediaType: detected.mediaType });
    }

    const createdIds: number[] = [];
    const insertStmt = db.prepare(
      `INSERT INTO hero_slides (media_type, media_path, media_alt, title, subtitle, cta_label, target_url, sort_order, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    validatedFiles.forEach((item, index) => {
      const filename = `hero-slide-${Date.now()}-${index}-${crypto.randomBytes(4).toString('hex')}${item.ext}`;
      fs.writeFileSync(path.join(uploadsRoot, 'banners', filename), item.buffer);
      const mediaPath = `/uploads/banners/${filename}`;
      const info = insertStmt.run(
        item.mediaType,
        mediaPath,
        mediaAlt || title || 'Featured collection banner',
        title,
        subtitle,
        ctaLabel,
        targetUrl,
        baseOrder + index,
        status
      );
      createdIds.push(Number(info.lastInsertRowid));
    });

    writeAuditLog(actor.id, 'hero_slides.created', 'hero_slides', createdIds[0] || 0, {
      count: createdIds.length,
      targetUrl,
    });
    res.status(201);
    ok(res, getAdminHeroPayload(), { created_ids: createdIds });
  });

  app.patch('/api/admin/hero-banner/slides/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const current = db.prepare('SELECT * FROM hero_slides WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!current) return fail(res, 404, 'NOT_FOUND', 'Hero slide not found.');

    const pick = (key: string, maxLen: number) => {
      if (req.body?.[key] === undefined) return String(current[key] ?? '');
      return String(req.body[key]).trim().slice(0, maxLen);
    };

    const title = pick('title', 120);
    const subtitle = pick('subtitle', 160);
    const ctaLabel = pick('cta_label', 60) || 'Explore collection';
    const mediaAlt = pick('media_alt', 255);
    const targetUrl = sanitizeBannerTargetUrl(
      req.body?.target_url !== undefined ? req.body.target_url : current.target_url,
      '/#productsSection'
    );
    const sortOrder =
      req.body?.sort_order !== undefined
        ? Math.max(0, Math.min(999, Number(req.body.sort_order) || 0))
        : Number(current.sort_order || 0);
    const status =
      req.body?.status !== undefined
        ? (req.body.status === 'inactive' ? 'inactive' : 'active')
        : String(current.status || 'active');

    db.prepare(
      `UPDATE hero_slides
       SET title = ?, subtitle = ?, cta_label = ?, target_url = ?, media_alt = ?, sort_order = ?, status = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(title, subtitle, ctaLabel, targetUrl, mediaAlt, sortOrder, status, id);

    writeAuditLog(actor.id, 'hero_slides.updated', 'hero_slides', id, { status, targetUrl, sortOrder });
    ok(res, getAdminHeroPayload());
  });

  app.delete('/api/admin/hero-banner/slides/:id', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const id = Number(req.params.id);
    const row = db.prepare('SELECT media_path FROM hero_slides WHERE id = ?').get(id) as
      | { media_path: string }
      | undefined;
    if (!row) return fail(res, 404, 'NOT_FOUND', 'Hero slide not found.');
    db.prepare('DELETE FROM hero_slides WHERE id = ?').run(id);
    if (row.media_path) {
      const stillUsedInHero = db
        .prepare('SELECT id FROM hero_banner WHERE id = 1 AND image_path = ?')
        .get(row.media_path);
      const stillUsedInSlides = db
        .prepare('SELECT id FROM hero_slides WHERE media_path = ?')
        .get(row.media_path);
      if (!stillUsedInHero && !stillUsedInSlides) {
        const file = path.resolve(process.cwd(), 'data', row.media_path.replace(/^\/+/, ''));
        if (file.startsWith(uploadsRoot) && fs.existsSync(file)) fs.unlinkSync(file);
      }
    }
    writeAuditLog(actor.id, 'hero_slides.deleted', 'hero_slides', id);
    ok(res, getAdminHeroPayload());
  });

  type CustomerDirectoryEntry = {
    record_type: 'account' | 'subscriber';
    id: number;
    subscriber_id: number | null;
    name: string;
    email: string;
    phone: string;
    dob: string | null;
    city: string;
    source: string;
    marketing_opt_in: number;
    orders_count: number;
    total_spent: number;
    created_at: string;
  };

  function getAdminCustomerDirectory(): {
    rows: CustomerDirectoryEntry[];
    summary: { total: number; opted_in: number; with_dob: number; birthday_this_month: number };
  } {
    const accountRows = db
      .prepare(
        `SELECT u.id, u.name, u.email, COALESCE(u.phone, '') AS phone, u.dob,
                COALESCE(
                  NULLIF(u.city, ''),
                  (SELECT a.city FROM addresses a WHERE a.user_id = u.id ORDER BY a.is_default DESC, a.id DESC LIMIT 1),
                  ''
                ) AS city,
                COALESCE(u.marketing_opt_in, 1) AS marketing_opt_in,
                u.created_at,
                (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS orders_count,
                (SELECT COALESCE(SUM(o.total), 0) FROM orders o WHERE o.user_id = u.id) AS total_spent
         FROM users u
         WHERE u.status = 'active'
           AND NOT EXISTS (
             SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
             WHERE ur.user_id = u.id AND r.name IN ('admin', 'super_admin')
           )
         ORDER BY u.id DESC`
      )
      .all() as Array<{
      id: number;
      name: string;
      email: string;
      phone: string;
      dob: string | null;
      city: string;
      marketing_opt_in: number;
      created_at: string;
      orders_count: number;
      total_spent: number;
    }>;

    const subscriberRows = db
      .prepare(
        `SELECT id, name, email, COALESCE(phone, '') AS phone, dob, COALESCE(city, '') AS city, status, created_at
         FROM promotional_subscribers
         ORDER BY id DESC`
      )
      .all() as Array<{
      id: number;
      name: string;
      email: string;
      phone: string;
      dob: string | null;
      city: string;
      status: string;
      created_at: string;
    }>;

    const byEmail = new Map<string, CustomerDirectoryEntry>();
    for (const u of accountRows) {
      const key = u.email.toLowerCase();
      byEmail.set(key, {
        record_type: 'account',
        id: Number(u.id),
        subscriber_id: null,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        dob: u.dob || null,
        city: u.city || '',
        source: 'Account',
        marketing_opt_in: Number(u.marketing_opt_in ?? 1),
        orders_count: Number(u.orders_count || 0),
        total_spent: Number(u.total_spent || 0),
        created_at: u.created_at,
      });
    }

    for (const s of subscriberRows) {
      const key = s.email.toLowerCase();
      const existing = byEmail.get(key);
      if (existing) {
        existing.subscriber_id = Number(s.id);
        existing.source = 'Account + Promo List';
        if (!existing.dob && s.dob) existing.dob = s.dob;
        if (!existing.city && s.city) existing.city = s.city;
        if (!existing.phone && s.phone) existing.phone = s.phone;
      } else {
        byEmail.set(key, {
          record_type: 'subscriber',
          id: Number(s.id),
          subscriber_id: Number(s.id),
          name: s.name,
          email: s.email,
          phone: s.phone || '',
          dob: s.dob || null,
          city: s.city || '',
          source: 'Promo List',
          marketing_opt_in: s.status === 'subscribed' ? 1 : 0,
          orders_count: 0,
          total_spent: 0,
          created_at: s.created_at,
        });
      }
    }

    const rows = [...byEmail.values()];
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
    const summary = {
      total: rows.length,
      opted_in: rows.filter((r) => r.marketing_opt_in === 1).length,
      with_dob: rows.filter((r) => Boolean(r.dob)).length,
      birthday_this_month: rows.filter((r) => r.dob && r.dob.slice(5, 7) === currentMonth).length,
    };
    return { rows, summary };
  }

  app.get('/api/admin/customers', requireAdmin, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const filter = String(req.query.filter || 'all').trim();
    const { rows, summary } = getAdminCustomerDirectory();
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');

    const filtered = rows.filter((r) => {
      if (filter === 'opted_in' && r.marketing_opt_in !== 1) return false;
      if (filter === 'birthday_month' && !(r.dob && r.dob.slice(5, 7) === currentMonth)) return false;
      if (filter === 'accounts' && r.record_type !== 'account') return false;
      if (filter === 'subscribers' && r.record_type !== 'subscriber' && !r.subscriber_id) return false;
      if (q) {
        const hay = `${r.name} ${r.email} ${r.phone} ${r.city} ${r.dob || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    ok(res, { rows: filtered, summary });
  });

  app.patch('/api/admin/customers/:recordType/:id', requireAdmin, (req, res) => {
    const recordType = req.params.recordType === 'subscriber' ? 'subscriber' : 'account';
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'INVALID_ID', 'Valid customer ID required.');
    }
    const actor = (req as RequestWithAuth).authSession!.user!;
    const hasOpt = req.body?.marketing_opt_in !== undefined;
    const nextOpt = hasOpt ? parseMarketingOptIn(req.body.marketing_opt_in, 1) : undefined;
    const dobParsed = req.body?.dob !== undefined ? parseDob(req.body.dob) : null;
    if (dobParsed && !dobParsed.valid) {
      return fail(res, 400, 'VALIDATION_ERROR', dobParsed.error || 'Invalid date of birth.');
    }
    const nextCity = req.body?.city !== undefined ? String(req.body.city || '').trim().slice(0, 100) : undefined;

    if (recordType === 'subscriber') {
      const existing = db.prepare('SELECT id, email, dob, city, status FROM promotional_subscribers WHERE id = ?').get(id) as
        | { id: number; email: string; dob: string | null; city: string; status: string }
        | undefined;
      if (!existing) return fail(res, 404, 'NOT_FOUND', 'Subscriber not found.');
      const status = nextOpt !== undefined ? (nextOpt === 1 ? 'subscribed' : 'unsubscribed') : existing.status;
      const dob = dobParsed ? dobParsed.value : existing.dob;
      const city = nextCity !== undefined ? nextCity : existing.city;
      db.prepare(`UPDATE promotional_subscribers SET status = ?, dob = ?, city = ?, updated_at = datetime('now') WHERE id = ?`).run(
        status,
        dob,
        city,
        id
      );
      writeAuditLog(actor.id, 'customer.promo_updated', 'promotional_subscribers', id, { status });
      return ok(res, { updated: true });
    }

    const existing = db
      .prepare(`SELECT id, email, dob, COALESCE(city, '') AS city, COALESCE(marketing_opt_in, 1) AS marketing_opt_in FROM users WHERE id = ?`)
      .get(id) as
      | { id: number; email: string; dob: string | null; city: string; marketing_opt_in: number }
      | undefined;
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Customer account not found.');
    const marketingOptIn = nextOpt !== undefined ? nextOpt : Number(existing.marketing_opt_in ?? 1);
    const dob = dobParsed ? dobParsed.value : existing.dob;
    const city = nextCity !== undefined ? nextCity : existing.city;
    db.prepare(
      `UPDATE users SET marketing_opt_in = ?, marketing_updated_at = datetime('now'), dob = ?, city = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(marketingOptIn, dob, city, id);
    db.prepare(
      `UPDATE promotional_subscribers SET status = ?, updated_at = datetime('now') WHERE lower(email) = lower(?)`
    ).run(marketingOptIn === 1 ? 'subscribed' : 'unsubscribed', existing.email);
    writeAuditLog(actor.id, 'customer.promo_updated', 'users', id, { marketing_opt_in: marketingOptIn });
    return ok(res, { updated: true });
  });

  app.delete('/api/admin/customers/subscriber/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail(res, 400, 'INVALID_ID', 'Valid subscriber ID required.');
    }
    const actor = (req as RequestWithAuth).authSession!.user!;
    const existing = db.prepare('SELECT id, email FROM promotional_subscribers WHERE id = ?').get(id) as
      | { id: number; email: string }
      | undefined;
    if (!existing) return fail(res, 404, 'NOT_FOUND', 'Subscriber not found.');
    db.prepare('DELETE FROM promotional_subscribers WHERE id = ?').run(id);
    writeAuditLog(actor.id, 'customer.subscriber_deleted', 'promotional_subscribers', id, { email: existing.email });
    return ok(res, { deleted: true });
  });

  app.post('/api/admin/promotions/send', requireAdmin, (req, res) => {
    const actor = (req as RequestWithAuth).authSession!.user!;
    const audience = req.body?.audience === 'birthday_month' ? 'birthday_month' : 'opted_in';
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();

    if (subject.length < 3 || subject.length > 160) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Email subject must be between 3 and 160 characters.');
    }
    if (message.length < 10 || message.length > 5000) {
      return fail(res, 400, 'VALIDATION_ERROR', 'Promotional message must be between 10 and 5000 characters.');
    }

    const { rows } = getAdminCustomerDirectory();
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
    const recipients = rows.filter((r) => {
      if (r.marketing_opt_in !== 1) return false;
      if (audience === 'birthday_month') {
        return Boolean(r.dob && r.dob.slice(5, 7) === currentMonth);
      }
      return true;
    });

    if (recipients.length === 0) {
      return fail(res, 400, 'NO_RECIPIENTS', 'No opted-in recipients match this audience.');
    }

    for (const r of recipients) {
      const personalized = `Hi ${r.name || 'Friend'},\n\n${message}\n\nWarm regards,\n24 Karat Metals`;
      sendDevEmail(r.email, subject, personalized);
    }

    writeAuditLog(actor.id, 'promotions.campaign_queued', 'promotional_subscribers', null, {
      audience,
      subject,
      recipient_count: recipients.length,
    });

    ok(res, {
      sent_count: recipients.length,
      audience,
      recipients: recipients.map((r) => ({ name: r.name, email: r.email, dob: r.dob })),
    });
  });

  // Local development email outbox (never available in production)
  if (APP_ENV === 'local') {
    app.get('/api/dev/outbox', (_req, res) => {
      const rows = db.prepare('SELECT * FROM dev_outbox ORDER BY id DESC LIMIT 50').all();
      ok(res, rows);
    });
  }

  // Dynamic robots.txt and sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin.html',
        'Disallow: /api/',
        'Disallow: /account',
        'Disallow: /cart',
        `Sitemap: ${origin}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    const cats = db.prepare(`SELECT slug FROM categories WHERE status = 'active'`).all() as Array<{ slug: string }>;
    const prods = db
      .prepare(
        `SELECT p.id, p.updated_at FROM products p JOIN categories c ON c.id = p.category_id WHERE p.status = 'published' AND c.status = 'active'`
      )
      .all() as Array<{ id: number; updated_at: string }>;

    const urls = [
      `<url><loc>${origin}/</loc></url>`,
      `<url><loc>${origin}/policies</loc></url>`,
      `<url><loc>${origin}/faqs</loc></url>`,
      ...cats.map((c) => `<url><loc>${origin}/category/${encodeURIComponent(c.slug)}</loc></url>`),
      ...prods.map(
        (p) =>
          `<url><loc>${origin}/product/${p.id}</loc><lastmod>${String(p.updated_at).slice(0, 10)}</lastmod></url>`
      ),
    ];

    res
      .type('application/xml')
      .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`);
  });

  // Unknown API routes -> JSON 404
  app.use('/api', (_req, res) => {
    fail(res, 404, 'NOT_FOUND', 'API endpoint not found.');
  });

  // Frontend serving (Vite dev middleware in dev, dist/ in production)
  const isProd = process.env.NODE_ENV === 'production';
  const storefrontRoutes = [
    '/',
    '/cart',
    '/checkout',
    '/track-order',
    '/policies',
    '/faqs',
    '/account',
    '/account/orders',
    '/category/:slug',
    '/product/:id',
  ];

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.get(storefrontRoutes, async (req, res, next) => {
      try {
        const htmlPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(htmlPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200)
          .setHeader('Content-Type', 'text/html')
          .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
          .send(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      },
    }));
    app.get(storefrontRoutes, (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Global error handler (no stack trace leaks)
  app.use((err: unknown, _req: Request, res: Response, _next: unknown) => {
    console.error('[server error]', err);
    if (err instanceof multer.MulterError) {
      return fail(res, 400, 'UPLOAD_ERROR', err.message);
    }
    if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed') {
      return fail(res, 400, 'INVALID_JSON', 'Invalid JSON request body.');
    }
    return fail(res, 500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`24 Karat Metals server listening on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
