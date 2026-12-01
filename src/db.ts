import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  return path.resolve(process.cwd(), process.env.DB_PATH || 'data/24karat.db');
}

export function getDb(): DatabaseSync {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDb() first.');
  }
  return dbInstance;
}

export function slugify(value: string): string {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function initDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.mkdirSync(path.resolve(process.cwd(), 'data/uploads/products'), { recursive: true });
  fs.mkdirSync(path.resolve(process.cwd(), 'data/uploads/banners'), { recursive: true });
  fs.mkdirSync(path.resolve(process.cwd(), 'data/uploads/categories'), { recursive: true });
  fs.mkdirSync(path.resolve(process.cwd(), 'data/uploads/branding'), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT UNIQUE,
      dob TEXT,
      city TEXT NOT NULL DEFAULT '',
      marketing_opt_in INTEGER NOT NULL DEFAULT 1,
      marketing_updated_at TEXT,
      password_hash TEXT NOT NULL,
      email_verified_at TEXT,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
      PRIMARY KEY (user_id, role_id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient TEXT NOT NULL,
      phone TEXT NOT NULL,
      line1 TEXT NOT NULL,
      line2 TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      country TEXT NOT NULL DEFAULT 'India',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      image_path TEXT NOT NULL DEFAULT '',
      image_alt TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      metal_type TEXT NOT NULL DEFAULT 'Brass',
      size_label TEXT NOT NULL DEFAULT 'One size',
      sku TEXT NOT NULL UNIQUE,
      price REAL NOT NULL CHECK (price > 0),
      compare_at_price REAL,
      stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
      badge TEXT NOT NULL DEFAULT 'CRAFTED FOR YOU',
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
      featured INTEGER NOT NULL DEFAULT 0,
      whatsapp_enabled INTEGER NOT NULL DEFAULT 0,
      display_order INTEGER,
      category_flag TEXT NOT NULL DEFAULT '',
      flagged_category_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      image_path TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      variant TEXT NOT NULL DEFAULT '',
      UNIQUE(cart_id, product_id, variant)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      idempotency_key TEXT NOT NULL,
      recipient TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_json TEXT NOT NULL,
      subtotal REAL NOT NULL,
      shipping REAL NOT NULL,
      tax REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'cod',
      payment_gateway TEXT NOT NULL DEFAULT 'cod_only',
      payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
      fulfilment_status TEXT NOT NULL DEFAULT 'pending' CHECK (fulfilment_status IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled')),
      delivery_partner TEXT NOT NULL DEFAULT 'manual',
      tracking_number TEXT NOT NULL DEFAULT '',
      tracking_url TEXT NOT NULL DEFAULT '',
      shipment_status TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      variant_label TEXT NOT NULL DEFAULT '',
      unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'cod',
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'unpaid',
      gateway_order_id TEXT NOT NULL DEFAULT '',
      gateway_payment_id TEXT NOT NULL DEFAULT '',
      gateway_signature TEXT NOT NULL DEFAULT '',
      method_detail TEXT NOT NULL DEFAULT '',
      metadata_json TEXT NOT NULL DEFAULT '{}',
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      quantity_delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      reference_type TEXT NOT NULL DEFAULT 'manual',
      reference_id INTEGER,
      actor_user_id INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      contact TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'password_reset')),
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      reset_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS store_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      theme_preset TEXT NOT NULL DEFAULT 'heritage',
      theme_config_json TEXT NOT NULL DEFAULT '{}',
      whatsapp_number TEXT NOT NULL DEFAULT '',
      trust_strip_json TEXT NOT NULL DEFAULT '[]',
      filter_sidebar_json TEXT NOT NULL DEFAULT '{}',
      integrations_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS banners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      image_path TEXT NOT NULL,
      alt_text TEXT NOT NULL DEFAULT '',
      is_festive INTEGER NOT NULL DEFAULT 0,
      starts_at INTEGER,
      ends_at INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft', 'inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id),
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS dev_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      event_type TEXT NOT NULL DEFAULT 'transactional',
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'local_outbox',
      provider_message_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'local_outbox', 'failed')),
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hero_banner (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      eyebrow TEXT NOT NULL DEFAULT 'THE ART OF METAL, REIMAGINED',
      title_line1 TEXT NOT NULL DEFAULT 'Tradition in every',
      title_emphasis TEXT NOT NULL DEFAULT 'beautiful detail.',
      description TEXT NOT NULL DEFAULT 'Discover copper and brass treasures, crafted to bring warmth, meaning and enduring beauty into your home.',
      cta_label TEXT NOT NULL DEFAULT 'Explore collection',
      cta_url TEXT NOT NULL DEFAULT '/#productsSection',
      hero_note TEXT NOT NULL DEFAULT 'Thoughtfully made. Forever cherished.',
      proof_title TEXT NOT NULL DEFAULT 'Made for generations',
      proof_subtitle TEXT NOT NULL DEFAULT 'Heritage craft, everyday living',
      tag_title TEXT NOT NULL DEFAULT 'THE HERITAGE EDIT',
      tag_subtitle TEXT NOT NULL DEFAULT 'Objects with a story',
      art_caption TEXT NOT NULL DEFAULT 'COPPER · BRASS · CRAFT',
      media_type TEXT NOT NULL DEFAULT 'image',
      image_path TEXT NOT NULL DEFAULT '',
      image_alt TEXT NOT NULL DEFAULT 'Decorative brass and copper vessels',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hero_slides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      media_type TEXT NOT NULL DEFAULT 'image' CHECK (media_type IN ('image', 'video')),
      media_path TEXT NOT NULL,
      media_alt TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL DEFAULT '',
      subtitle TEXT NOT NULL DEFAULT '',
      cta_label TEXT NOT NULL DEFAULT 'Explore collection',
      target_url TEXT NOT NULL DEFAULT '/#productsSection',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      reviewer_name TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      title TEXT NOT NULL DEFAULT '',
      comment TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS promotional_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      dob TEXT,
      city TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'newsletter',
      status TEXT NOT NULL DEFAULT 'subscribed' CHECK (status IN ('subscribed', 'unsubscribed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_notification_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      enabled INTEGER NOT NULL DEFAULT 1,
      notify_email INTEGER NOT NULL DEFAULT 1,
      notify_sms INTEGER NOT NULL DEFAULT 0,
      phone TEXT NOT NULL DEFAULT '',
      events_json TEXT NOT NULL DEFAULT '["out_for_delivery"]',
      last_notified_status TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sms_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
      event_type TEXT NOT NULL DEFAULT 'shipment_alert',
      recipient_phone TEXT NOT NULL,
      message TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'local_outbox',
      provider_message_id TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'local_outbox', 'failed')),
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_products_status_cat ON products(status, category_id);
    CREATE INDEX IF NOT EXISTS idx_product_reviews_product ON product_reviews(product_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_hero_slides_order ON hero_slides(status, sort_order, id);
    CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(fulfilment_status, created_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_promo_subscribers_status ON promotional_subscribers(status, id DESC);
    CREATE INDEX IF NOT EXISTS idx_email_logs_order ON email_logs(order_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_order_notify_order ON order_notification_subscriptions(order_id);
    CREATE INDEX IF NOT EXISTS idx_sms_logs_order ON sms_logs(order_id, id DESC);
  `);

  const userCols = new Set(
    (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map(col => col.name)
  );
  if (!userCols.has('dob')) {
    db.exec(`ALTER TABLE users ADD COLUMN dob TEXT;`);
  }
  if (!userCols.has('city')) {
    db.exec(`ALTER TABLE users ADD COLUMN city TEXT NOT NULL DEFAULT '';`);
  }
  if (!userCols.has('marketing_opt_in')) {
    db.exec(`ALTER TABLE users ADD COLUMN marketing_opt_in INTEGER NOT NULL DEFAULT 1;`);
  }
  if (!userCols.has('marketing_updated_at')) {
    db.exec(`ALTER TABLE users ADD COLUMN marketing_updated_at TEXT;`);
  }

  const categoryCols = new Set(
    (db.prepare('PRAGMA table_info(categories)').all() as Array<{ name: string }>).map(col => col.name)
  );
  if (!categoryCols.has('image_path')) {
    db.exec(`ALTER TABLE categories ADD COLUMN image_path TEXT NOT NULL DEFAULT '';`);
  }
  if (!categoryCols.has('image_alt')) {
    db.exec(`ALTER TABLE categories ADD COLUMN image_alt TEXT NOT NULL DEFAULT '';`);
  }
  if (!categoryCols.has('updated_at')) {
    db.exec(`ALTER TABLE categories ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';`);
    db.exec(`UPDATE categories SET updated_at = COALESCE(NULLIF(updated_at, ''), created_at);`);
  }

  const productTableInfo = db
    .prepare('PRAGMA table_info(products)')
    .all() as Array<{ name: string; notnull: number }>;
  const productCols = new Set(productTableInfo.map(col => col.name));
  const categoryIdCol = productTableInfo.find(col => col.name === 'category_id');

  const productsMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products'`)
    .get() as { sql?: string } | undefined;
  const needsProductRebuild =
    Boolean(productsMeta?.sql && productsMeta.sql.includes('CHECK (metal_type IN')) ||
    Boolean(categoryIdCol && categoryIdCol.notnull === 1);

  if (needsProductRebuild) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE products_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          description TEXT NOT NULL,
          metal_type TEXT NOT NULL DEFAULT 'Brass',
          size_label TEXT NOT NULL DEFAULT 'One size',
          sku TEXT NOT NULL UNIQUE,
          price REAL NOT NULL CHECK (price > 0),
          compare_at_price REAL,
          stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
          badge TEXT NOT NULL DEFAULT 'CRAFTED FOR YOU',
          status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
          featured INTEGER NOT NULL DEFAULT 0,
          whatsapp_enabled INTEGER NOT NULL DEFAULT 0,
          display_order INTEGER,
          category_flag TEXT NOT NULL DEFAULT '',
          flagged_category_name TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO products_new (id, category_id, name, slug, description, metal_type, size_label, sku, price, compare_at_price, stock, badge, status, featured, whatsapp_enabled, display_order, category_flag, flagged_category_name, created_at, updated_at)
        SELECT id, category_id, name, slug, description, metal_type, size_label, sku, price, compare_at_price, stock, badge, status, featured,
               ${productCols.has('whatsapp_enabled') ? 'COALESCE(whatsapp_enabled, 0)' : '0'},
               ${productCols.has('display_order') ? 'display_order' : 'NULL'},
               ${productCols.has('category_flag') ? "COALESCE(category_flag, '')" : "''"},
               ${productCols.has('flagged_category_name') ? "COALESCE(flagged_category_name, '')" : "''"},
               created_at, updated_at
        FROM products;
        DROP TABLE products;
        ALTER TABLE products_new RENAME TO products;
        CREATE INDEX IF NOT EXISTS idx_products_status_cat ON products(status, category_id);
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  } else {
    if (!productCols.has('whatsapp_enabled')) {
      db.exec(`ALTER TABLE products ADD COLUMN whatsapp_enabled INTEGER NOT NULL DEFAULT 0;`);
    }
    if (!productCols.has('display_order')) {
      db.exec(`ALTER TABLE products ADD COLUMN display_order INTEGER;`);
    }
    if (!productCols.has('category_flag')) {
      db.exec(`ALTER TABLE products ADD COLUMN category_flag TEXT NOT NULL DEFAULT '';`);
    }
    if (!productCols.has('flagged_category_name')) {
      db.exec(`ALTER TABLE products ADD COLUMN flagged_category_name TEXT NOT NULL DEFAULT '';`);
    }
  }

  const heroBannerCols = new Set(
    (db.prepare('PRAGMA table_info(hero_banner)').all() as Array<{ name: string }>).map(col => col.name)
  );
  if (!heroBannerCols.has('cta_url')) {
    db.exec(`ALTER TABLE hero_banner ADD COLUMN cta_url TEXT NOT NULL DEFAULT '/#productsSection';`);
  }
  if (!heroBannerCols.has('media_type')) {
    db.exec(`ALTER TABLE hero_banner ADD COLUMN media_type TEXT NOT NULL DEFAULT 'image';`);
  }

  const bannerCols = new Set(
    (db.prepare('PRAGMA table_info(banners)').all() as Array<{ name: string }>).map(col => col.name)
  );
  if (!bannerCols.has('media_type')) {
    db.exec(`ALTER TABLE banners ADD COLUMN media_type TEXT NOT NULL DEFAULT 'image';`);
  }
  if (!bannerCols.has('target_url')) {
    db.exec(`ALTER TABLE banners ADD COLUMN target_url TEXT NOT NULL DEFAULT '';`);
  }
  if (!bannerCols.has('cta_label')) {
    db.exec(`ALTER TABLE banners ADD COLUMN cta_label TEXT NOT NULL DEFAULT '';`);
  }

  const orderCols = new Set(
    (db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>).map(col => col.name)
  );
  if (!orderCols.has('payment_gateway')) {
    db.exec(`ALTER TABLE orders ADD COLUMN payment_gateway TEXT NOT NULL DEFAULT 'cod_only';`);
  }
  if (!orderCols.has('delivery_partner')) {
    db.exec(`ALTER TABLE orders ADD COLUMN delivery_partner TEXT NOT NULL DEFAULT 'manual';`);
  }
  if (!orderCols.has('tracking_number')) {
    db.exec(`ALTER TABLE orders ADD COLUMN tracking_number TEXT NOT NULL DEFAULT '';`);
  }
  if (!orderCols.has('tracking_url')) {
    db.exec(`ALTER TABLE orders ADD COLUMN tracking_url TEXT NOT NULL DEFAULT '';`);
  }
  if (!orderCols.has('shipment_status')) {
    db.exec(`ALTER TABLE orders ADD COLUMN shipment_status TEXT NOT NULL DEFAULT '';`);
  }

  const paymentCols = new Set(
    (db.prepare('PRAGMA table_info(payments)').all() as Array<{ name: string }>).map(col => col.name)
  );
  if (!paymentCols.has('gateway_order_id')) {
    db.exec(`ALTER TABLE payments ADD COLUMN gateway_order_id TEXT NOT NULL DEFAULT '';`);
  }
  if (!paymentCols.has('gateway_payment_id')) {
    db.exec(`ALTER TABLE payments ADD COLUMN gateway_payment_id TEXT NOT NULL DEFAULT '';`);
  }
  if (!paymentCols.has('gateway_signature')) {
    db.exec(`ALTER TABLE payments ADD COLUMN gateway_signature TEXT NOT NULL DEFAULT '';`);
  }
  if (!paymentCols.has('method_detail')) {
    db.exec(`ALTER TABLE payments ADD COLUMN method_detail TEXT NOT NULL DEFAULT '';`);
  }
  if (!paymentCols.has('metadata_json')) {
    db.exec(`ALTER TABLE payments ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}';`);
  }

  const storeSettingsMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'store_settings'`)
    .get() as { sql?: string } | undefined;
  const storeSettingsCols = new Set(
    (db.prepare('PRAGMA table_info(store_settings)').all() as Array<{ name: string }>).map(col => col.name)
  );

  if (storeSettingsMeta?.sql && storeSettingsMeta.sql.includes('CHECK (theme_preset IN')) {
    const hasWhatsapp = storeSettingsCols.has('whatsapp_number');
    const hasConfig = storeSettingsCols.has('theme_config_json');
    const hasTrustStrip = storeSettingsCols.has('trust_strip_json');
    const hasFilterSidebar = storeSettingsCols.has('filter_sidebar_json');
    const hasIntegrations = storeSettingsCols.has('integrations_json');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE store_settings_new (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          theme_preset TEXT NOT NULL DEFAULT 'heritage',
          theme_config_json TEXT NOT NULL DEFAULT '{}',
          whatsapp_number TEXT NOT NULL DEFAULT '',
          trust_strip_json TEXT NOT NULL DEFAULT '[]',
          filter_sidebar_json TEXT NOT NULL DEFAULT '{}',
          integrations_json TEXT NOT NULL DEFAULT '{}',
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO store_settings_new (id, theme_preset, theme_config_json, whatsapp_number, trust_strip_json, filter_sidebar_json, integrations_json, updated_at)
        SELECT id,
               theme_preset,
               ${hasConfig ? "COALESCE(NULLIF(theme_config_json, ''), '{}')" : "'{}'"},
               ${hasWhatsapp ? "COALESCE(whatsapp_number, '')" : "''"},
               ${hasTrustStrip ? "COALESCE(NULLIF(trust_strip_json, ''), '[]')" : "'[]'"},
               ${hasFilterSidebar ? "COALESCE(NULLIF(filter_sidebar_json, ''), '{}')" : "'{}'"},
               ${hasIntegrations ? "COALESCE(NULLIF(integrations_json, ''), '{}')" : "'{}'"},
               updated_at
        FROM store_settings;
        DROP TABLE store_settings;
        ALTER TABLE store_settings_new RENAME TO store_settings;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } else {
    if (!storeSettingsCols.has('whatsapp_number')) {
      db.exec(`ALTER TABLE store_settings ADD COLUMN whatsapp_number TEXT NOT NULL DEFAULT '';`);
    }
    if (!storeSettingsCols.has('theme_config_json')) {
      db.exec(`ALTER TABLE store_settings ADD COLUMN theme_config_json TEXT NOT NULL DEFAULT '{}';`);
    }
    if (!storeSettingsCols.has('trust_strip_json')) {
      db.exec(`ALTER TABLE store_settings ADD COLUMN trust_strip_json TEXT NOT NULL DEFAULT '[]';`);
    }
    if (!storeSettingsCols.has('filter_sidebar_json')) {
      db.exec(`ALTER TABLE store_settings ADD COLUMN filter_sidebar_json TEXT NOT NULL DEFAULT '{}';`);
    }
    if (!storeSettingsCols.has('integrations_json')) {
      db.exec(`ALTER TABLE store_settings ADD COLUMN integrations_json TEXT NOT NULL DEFAULT '{}';`);
    }
  }

  const reviewCols = new Set(
    (db.prepare('PRAGMA table_info(product_reviews)').all() as Array<{ name: string }>).map(col => col.name)
  );
  if (!reviewCols.has('order_id')) {
    db.exec(`ALTER TABLE product_reviews ADD COLUMN order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL;`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_product_reviews_order_product ON product_reviews(order_id, product_id, user_id);`);

  seedInitialData(db);
  dbInstance = db;
  return db;
}

function seedInitialData(db: DatabaseSync): void {
  const insertRole = db.prepare('INSERT OR IGNORE INTO roles (name) VALUES (?)');
  for (const role of ['customer', 'admin', 'super_admin']) {
    insertRole.run(role);
  }

  db.prepare(
    `INSERT OR IGNORE INTO store_settings (id, theme_preset) VALUES (1, 'heritage')`
  ).run();

  const existingSettings = db
    .prepare('SELECT theme_preset, theme_config_json FROM store_settings WHERE id = 1')
    .get() as { theme_preset?: string; theme_config_json?: string } | undefined;
  if (existingSettings?.theme_config_json && existingSettings.theme_config_json !== '{}') {
    try {
      const parsed = JSON.parse(existingSettings.theme_config_json) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const isDarkHex = (hex: unknown): boolean => {
          if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex.trim())) return false;
          const clean = hex.trim().slice(1);
          const toLin = (c: number) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          };
          const lum =
            0.2126 * toLin(parseInt(clean.slice(0, 2), 16)) +
            0.7152 * toLin(parseInt(clean.slice(2, 4), 16)) +
            0.0722 * toLin(parseInt(clean.slice(4, 6), 16));
          return lum <= 0.18;
        };
        const presetDarkHeaders: Record<string, { bg: string; text: string }> = {
          heritage: { bg: '#13332c', text: '#f8f5ec' },
          'temple-gold': { bg: '#3b2210', text: '#fdf6e7' },
          'sindoor-crimson': { bg: '#581620', text: '#fff6ee' },
          'peacock-bronze': { bg: '#0f3c42', text: '#f4fbfb' },
          indigo: { bg: '#1c283e', text: '#f6f8fc' },
          terracotta: { bg: '#593025', text: '#fdf6ee' },
        };
        const fallback = presetDarkHeaders[existingSettings.theme_preset || 'heritage'] || presetDarkHeaders.heritage;
        let changed = false;
        if (!isDarkHex(parsed.header_bg)) {
          parsed.header_bg = fallback.bg;
          changed = true;
        }
        if (parsed.header_text === undefined || isDarkHex(parsed.header_text)) {
          parsed.header_text = fallback.text;
          changed = true;
        }
        if (changed) {
          db.prepare(`UPDATE store_settings SET theme_config_json = ?, updated_at = datetime('now') WHERE id = 1`).run(
            JSON.stringify(parsed)
          );
        }
      }
    } catch {
      // Ignore malformed JSON; server resolver will fall back safely
    }
  }

  db.prepare(
    `INSERT OR IGNORE INTO hero_banner (id) VALUES (1)`
  ).run();

  // Provision local development staff admin when running in local mode or via env vars
  const appEnv = (process.env.APP_ENV || 'local').toLowerCase();
  if (appEnv === 'local' || (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD)) {
    const email = (process.env.ADMIN_EMAIL || 'admin@example.com').toLowerCase().trim();
    const password = process.env.ADMIN_PASSWORD || '24Karat@123';
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
    let userId = existing?.id;
    if (!userId) {
      const res = db.prepare(
        `INSERT INTO users (name, email, phone, password_hash, email_verified_at, status)
         VALUES (?, ?, ?, ?, datetime('now'), 'active')`
      ).run('Store administrator', email, '9876543210', hashPassword(password));
      userId = Number(res.lastInsertRowid);
    }
    const adminRole = db.prepare(`SELECT id FROM roles WHERE name = 'admin'`).get() as { id: number };
    db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)').run(userId, adminRole.id);
  }
}
