-- Lát thanh-toan-payos (plan/thanh-toan-payos.md §4):
--   - shop_order thêm 5 cột thanh toán payOS (sau cancelled_by): payos_order_code (UNIQUE), payment_url,
--     payment_expires_at, paid_time, payment_ref. Đơn COD để NULL cả 5 cột.
--   - Giá trị mới (không đổi kiểu cột): status 'PENDING_PAYMENT', payment_method 'PAYOS', cancelled_by 'SYSTEM'.
--   - Index idx_shop_order_pay_expiry (status, payment_expires_at) cho job huỷ đơn quá hạn thanh toán.
-- Không có resource mới. Viết idempotent như V3 / V4 (kiểm information_schema + PREPARE/EXECUTE).

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'payos_order_code'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `payos_order_code` BIGINT NULL AFTER `cancelled_by`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'payment_url'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `payment_url` VARCHAR(500) NULL AFTER `payos_order_code`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'payment_expires_at'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `payment_expires_at` DATETIME NULL AFTER `payment_url`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'paid_time'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `paid_time` DATETIME NULL AFTER `payment_expires_at`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'payment_ref'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `payment_ref` VARCHAR(100) NULL AFTER `paid_time`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_idx := (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND INDEX_NAME = 'uk_shop_order_payos_code'
);
SET @ddl := IF(@has_idx = 0,
    'ALTER TABLE `shop_order` ADD UNIQUE INDEX `uk_shop_order_payos_code` (`payos_order_code`)',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_idx := (
    SELECT COUNT(*)
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND INDEX_NAME = 'idx_shop_order_pay_expiry'
);
SET @ddl := IF(@has_idx = 0,
    'ALTER TABLE `shop_order` ADD INDEX `idx_shop_order_pay_expiry` (`status`, `payment_expires_at`)',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
