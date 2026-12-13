import { expect } from '@playwright/test';

import { uniqueName } from './unique.js';

/** Id chức vụ seed "No Access" (V1). */
const NO_ACCESS_ROLE_ID = 2;

/**
 * Tìm resource theo `code` (đọc toàn bộ danh sách).
 * @param {import('../api/index.js').Api} admin
 * @param {string} code
 */
export async function resourceOf(admin, code) {
  const page = await admin.client.expectOk(await admin.resource.list());
  const found = page.items.find((/** @type {{ code: string }} */ r) => r.code === code);
  expect(found, `resource ${code}`).toBeTruthy();
  return found;
}

/**
 * Chức vụ tạm `AUTO-<prefix>-…` với quyền cho trước (plan quan-ly-nguoi-dung §7.1 bước 3). Trả `{ role, cleanup }`:
 * `cleanup(users)` chuyển các tài khoản về "No Access" rồi xoá đúng chức vụ này (chức vụ còn người thì không xoá
 * được). Không dùng `role.deleteAuto()` vì nó xoá cả chức vụ tạm của test khác đang chạy song song.
 * @param {import('../api/index.js').Api} admin
 * @param {string} prefix
 * @param {{ code: string, actions: string[] }[]} grants
 */
export async function tempRole(admin, prefix, grants) {
  const role = await admin.role.create(uniqueName(prefix));
  const items = [];
  for (const g of grants) {
    const resource = await resourceOf(admin, g.code);
    items.push({ roleId: role.id, resourceId: resource.id, actions: g.actions });
  }
  await admin.permission.updateOk(items);
  return {
    role,
    /** @param {{ id: number, name: string, phone?: string | null }[]} users */
    async cleanup(users) {
      for (const u of users) {
        await admin.userAdmin.update(u.id, {
          name: u.name,
          phone: u.phone ?? null,
          roleId: NO_ACCESS_ROLE_ID,
        });
      }
      await admin.role.delete(role.id);
    },
  };
}
