-- Lát don-cua-toi (plan/don-cua-toi.md §4): thời điểm khách huỷ đơn.
-- MySQL 8 không có ADD COLUMN IF NOT EXISTS → kiểm information_schema rồi PREPARE / EXECUTE (idempotent).
SET @has_col := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'shop_order'
      AND COLUMN_NAME = 'cancelled_time'
);
SET @ddl := IF(@has_col = 0,
    'ALTER TABLE `shop_order` ADD COLUMN `cancelled_time` DATETIME NULL AFTER `updated_time`',
    'DO 0');
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
