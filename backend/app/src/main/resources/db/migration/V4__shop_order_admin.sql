-- Lát quan-ly-don-hang (plan/quan-ly-don-hang.md §4):
--   - Thêm 4 cột mốc / người huỷ trên shop_order (sau cancelled_time): confirmed_time, shipped_time, delivered_time, cancelled_by
--   - Thêm index idx_shop_order_status_time (status, created_time)
--   - Thêm dòng resource SHOP_ORDER (uri /shop-order/, actions VIEW / UPDATE, module CATALOG)
-- Viết idempotent (MySQL 8 không có ADD COLUMN / ADD INDEX IF NOT EXISTS → kiểm information_schema + PREPARE/EXECUTE).

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'confirmed_time'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `confirmed_time` DATETIME NULL AFTER `cancelled_time`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'shipped_time'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `shipped_time` DATETIME NULL AFTER `confirmed_time`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'delivered_time'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `delivered_time` DATETIME NULL AFTER `shipped_time`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'cancelled_by'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `cancelled_by` VARCHAR(10) NULL AFTER `delivered_time`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_idx := (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND INDEX_NAME = 'idx_shop_order_status_time'
);
SET @ddl := IF(@has_idx = 0,
    'ALTER TABLE `shop_order` ADD INDEX `idx_shop_order_status_time` (`status`, `created_time`)',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO `resource` (`name`, `description`, `code`, `uri`, `actions`, `active`, `module_id`)
SELECT 'Order Management', 'Customer orders: review, confirm, ship, cancel', 'SHOP_ORDER', '/shop-order/',
       '["VIEW", "UPDATE"]', 1, (SELECT `id` FROM `module` WHERE `code` = 'CATALOG')
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `resource` WHERE `code` = 'SHOP_ORDER');
