-- Lát quan-ly-nguoi-dung (plan/quan-ly-nguoi-dung.md §4):
--   - Thêm dòng resource USER (uri /user/, actions VIEW / ADD / UPDATE, module SYSTEM). Không có DELETE: không xoá tài khoản.
--   - Không thêm cột: dùng user_app.active (1 = hoạt động, 0 = khoá), role_id, regis_date có sẵn.

INSERT INTO `resource` (`name`, `description`, `code`, `uri`, `actions`, `active`, `module_id`)
SELECT 'User Management', 'Staff and customer accounts, roles and lock status', 'USER', '/user/',
       '["VIEW", "ADD", "UPDATE"]', 1, (SELECT `id` FROM `module` WHERE `code` = 'SYSTEM')
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `resource` WHERE `code` = 'USER');
