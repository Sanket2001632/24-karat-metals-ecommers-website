-- ============================================================================
-- 24 Karat Metals — Core Commerce Database Schema (MySQL 8+ / MariaDB 10.4+)
-- Tables: users, products, orders, order_items, reviews
-- Includes foreign key constraints and composite indexes optimized for
-- order history filtering and product review lookups.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Users
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(32) NULL,
  `dob` VARCHAR(32) NULL,
  `city` VARCHAR(120) NOT NULL DEFAULT '',
  `marketing_opt_in` TINYINT(1) NOT NULL DEFAULT 1,
  `marketing_updated_at` DATETIME NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `email_verified_at` DATETIME NULL,
  `status` VARCHAR(20) NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_phone` (`phone`),
  KEY `idx_users_status` (`status`),
  CONSTRAINT `chk_users_status` CHECK (`status` IN ('active', 'disabled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Products
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `products` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category_id` BIGINT UNSIGNED NULL,
  `name` VARCHAR(255) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `description` TEXT NOT NULL,
  `metal_type` VARCHAR(80) NOT NULL DEFAULT 'Brass',
  `size_label` VARCHAR(100) NOT NULL DEFAULT 'One size',
  `sku` VARCHAR(120) NOT NULL,
  `price` DECIMAL(12,2) NOT NULL,
  `compare_at_price` DECIMAL(12,2) NULL,
  `stock` INT NOT NULL DEFAULT 0,
  `badge` VARCHAR(120) NOT NULL DEFAULT 'CRAFTED FOR YOU',
  `status` VARCHAR(20) NOT NULL DEFAULT 'draft',
  `featured` TINYINT(1) NOT NULL DEFAULT 0,
  `whatsapp_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `display_order` INT NULL,
  `category_flag` VARCHAR(120) NOT NULL DEFAULT '',
  `flagged_category_name` VARCHAR(191) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_products_slug` (`slug`),
  UNIQUE KEY `uq_products_sku` (`sku`),
  KEY `idx_products_status_category` (`status`, `category_id`),
  KEY `idx_products_featured_status` (`featured`, `status`),
  KEY `idx_products_metal_price` (`metal_type`, `price`),
  CONSTRAINT `chk_products_price` CHECK (`price` > 0),
  CONSTRAINT `chk_products_stock` CHECK (`stock` >= 0),
  CONSTRAINT `chk_products_status` CHECK (`status` IN ('draft', 'published', 'archived'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Orders
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_number` VARCHAR(64) NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `idempotency_key` VARCHAR(128) NOT NULL,
  `recipient` VARCHAR(191) NOT NULL,
  `phone` VARCHAR(32) NOT NULL,
  `address_json` TEXT NOT NULL,
  `subtotal` DECIMAL(12,2) NOT NULL,
  `shipping` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `tax` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `discount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(12,2) NOT NULL,
  `payment_method` VARCHAR(64) NOT NULL DEFAULT 'cod',
  `payment_gateway` VARCHAR(64) NOT NULL DEFAULT 'cod_only',
  `payment_status` VARCHAR(24) NOT NULL DEFAULT 'unpaid',
  `fulfilment_status` VARCHAR(24) NOT NULL DEFAULT 'pending',
  `delivery_partner` VARCHAR(64) NOT NULL DEFAULT 'manual',
  `tracking_number` VARCHAR(128) NOT NULL DEFAULT '',
  `tracking_url` VARCHAR(500) NOT NULL DEFAULT '',
  `shipment_status` VARCHAR(64) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_orders_order_number` (`order_number`),
  UNIQUE KEY `uq_orders_user_idempotency` (`user_id`, `idempotency_key`),
  KEY `idx_orders_user_history` (`user_id`, `created_at`, `fulfilment_status`),
  KEY `idx_orders_status_created` (`fulfilment_status`, `created_at`),
  KEY `idx_orders_payment_status` (`payment_status`, `created_at`),
  KEY `idx_orders_tracking_number` (`tracking_number`),
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `chk_orders_payment_status` CHECK (`payment_status` IN ('unpaid', 'pending', 'paid', 'failed', 'refunded')),
  CONSTRAINT `chk_orders_fulfilment_status` CHECK (`fulfilment_status` IN ('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Order Items
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `order_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `product_id` BIGINT UNSIGNED NULL,
  `product_name` VARCHAR(255) NOT NULL,
  `sku` VARCHAR(120) NOT NULL,
  `variant_label` VARCHAR(120) NOT NULL DEFAULT '',
  `unit_price` DECIMAL(12,2) NOT NULL,
  `quantity` INT NOT NULL,
  `line_total` DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_order_items_order` (`order_id`),
  KEY `idx_order_items_product` (`product_id`),
  KEY `idx_order_items_order_product` (`order_id`, `product_id`),
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_order_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_order_items_qty` CHECK (`quantity` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Reviews
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `reviews` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NULL,
  `order_id` BIGINT UNSIGNED NULL,
  `reviewer_name` VARCHAR(120) NOT NULL,
  `rating` TINYINT UNSIGNED NOT NULL,
  `title` VARCHAR(191) NOT NULL DEFAULT '',
  `comment` TEXT NOT NULL,
  `verified_purchase` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reviews_order_product_user` (`order_id`, `product_id`, `user_id`),
  KEY `idx_reviews_product_created` (`product_id`, `created_at`, `id`),
  KEY `idx_reviews_product_rating` (`product_id`, `rating`),
  KEY `idx_reviews_order_product_user` (`order_id`, `product_id`, `user_id`),
  KEY `idx_reviews_user_created` (`user_id`, `created_at`),
  CONSTRAINT `fk_reviews_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_reviews_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_reviews_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_reviews_rating` CHECK (`rating` BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
