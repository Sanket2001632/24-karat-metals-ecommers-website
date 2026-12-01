-- ============================================================================
-- 24 Karat Metals — MySQL / MariaDB Initial Seed Data
-- Run AFTER mysql_schema.sql
-- Safe to re-run (uses INSERT IGNORE)
-- ============================================================================

SET NAMES utf8mb4;

-- Default Roles
INSERT IGNORE INTO `roles` (`name`) VALUES
  ('customer'),
  ('admin'),
  ('super_admin');

-- Default Singleton Store Settings
INSERT IGNORE INTO `store_settings`
  (`id`, `theme_preset`, `theme_config_json`, `whatsapp_number`, `trust_strip_json`, `filter_sidebar_json`, `integrations_json`)
VALUES
  (1, 'heritage', '{}', '', '[]', '{}', '{}');

-- Default Singleton Hero Banner
INSERT IGNORE INTO `hero_banner` (`id`) VALUES (1);

