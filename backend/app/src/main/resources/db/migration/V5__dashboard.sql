-- Lát dashboard-giay (plan/dashboard-giay.md §4):
--   - Thêm dòng resource DASHBOARD (uri /dashboard/, actions VIEW, module CATALOG)

INSERT INTO `resource` (`name`, `description`, `code`, `uri`, `actions`, `active`, `module_id`)
SELECT 'Dashboard', 'Store overview: revenue, orders, best sellers, low stock', 'DASHBOARD', '/dashboard/',
       '["VIEW"]', 1, (SELECT `id` FROM `module` WHERE `code` = 'CATALOG')
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `resource` WHERE `code` = 'DASHBOARD');
