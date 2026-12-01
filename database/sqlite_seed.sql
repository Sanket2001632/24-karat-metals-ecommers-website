-- ============================================================================
-- 24 Karat Metals — SQLite Initial Seed Data
-- Run AFTER sqlite_schema.sql
-- ============================================================================

INSERT OR IGNORE INTO roles (name) VALUES
  ('customer'),
  ('admin'),
  ('super_admin');

INSERT OR IGNORE INTO store_settings (id, theme_preset) VALUES (1, 'heritage');

INSERT OR IGNORE INTO hero_banner (id) VALUES (1);

