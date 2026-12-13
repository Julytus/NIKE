import { createApi } from '../../api/index.js';
import { WRONG_PASSWORD, accounts } from '../../data/accounts.js';
import {
  ADMIN_PHONE,
  SEED_ROLE,
  SEED_USER,
  STAFF_PASSWORD,
  USER_MESSAGES as M,
  USER_RESOURCE,
  USER_VIEW_KEYS,
  randomPhone,
} from '../../data/user-admin.js';
import invalid from '../../data/user-invalid.json' with { type: 'json' };
import { expect, test } from '../../fixtures/index.js';
import { newCustomer, newStaff } from '../../utils/accounts.js';
import { resourceOf, tempRole } from '../../utils/roles.js';
import { uniqueTitle } from '../../utils/unique.js';

/**
 * Lát `quan-ly-nguoi-dung` (plan/quan-ly-nguoi-dung.md §5, §9 TC-01 → TC-12): API quản lý người dùng
 * `GET /user/list`, `GET /user/role-options`, `POST /user/create`, `POST /user/update/{id}`, `POST /user/status/{id}`
 * (resource `USER`, VIEW / ADD / UPDATE) + chặn tài khoản bị khoá ở `JwtAuthenticationFilter`.
 * Pha thường (không đổi tồn kho). Khoá / đổi chức vụ chỉ dùng tài khoản do test tạo (`newStaff`, `newCustomer`);
 * chức vụ tạm tên `AUTO-…` do test tự tạo và tự xoá (chuyển người dùng về "No Access" trước khi xoá).
 */

const INVALID_TOKEN = 'abc.def.ghi';
const UNKNOWN_ID = 999999;

/** @typedef {import('../../api/index.js').Api} Api */
/** @typedef {Record<string, any>} UserView */

/**
 * Body tạo hợp lệ (email + SĐT duy nhất).
 * @param {import('@playwright/test').TestInfo} testInfo
 */
function validBody(testInfo) {
  return {
    name: 'QA Invalid',
    email: `qa-invalid-${testInfo.project.name}-${uniqueTitle('x').split(' ')[1]}@nike.local`,
    phone: randomPhone(),
    roleId: SEED_ROLE.noaccess.id,
    plainPassword: STAFF_PASSWORD,
  };
}

/** `{{c*n}}` → chuỗi n ký tự c. @param {unknown} value */
function expand(value) {
  if (typeof value !== 'string') return value;
  const m = /^\{\{(.)\*(\d+)\}\}$/.exec(value);
  return m ? m[1].repeat(Number(m[2])) : value;
}

test.describe('Quản lý người dùng — API', () => {
  test('TC-01 danh sách + tìm', { tag: '@smoke' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');

    const all = await admin.userAdmin.listOk();
    expect(all.total).toBeGreaterThanOrEqual(5);
    expect(all.page).toBe(1);
    expect(all.items.length).toBeGreaterThan(0);
    expect(all.items.length).toBeLessThanOrEqual(10);
    const ids = all.items.map((/** @type {UserView} */ u) => u.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    for (const item of all.items) {
      for (const key of USER_VIEW_KEYS) expect(item, `khoá ${key}`).toHaveProperty(key);
      expect(item).not.toHaveProperty('password');
      expect(item).not.toHaveProperty('plainPassword');
      expect(item).not.toHaveProperty('token');
    }

    const khach1 = await admin.userAdmin.listOk({ keyword: 'khach1' });
    expect(khach1.total).toBe(1);
    expect(khach1.items).toHaveLength(1);
    expect(khach1.items[0]).toMatchObject({
      id: SEED_USER.khach1,
      email: accounts.khach1.email,
      roleId: SEED_ROLE.customer.id,
      roleName: SEED_ROLE.customer.name,
      isOperator: 0,
      active: 1,
    });

    const upper = await admin.userAdmin.listOk({ keyword: '  KHACH1 ' });
    expect(upper.items.map((/** @type {UserView} */ u) => u.id)).toEqual([SEED_USER.khach1]);

    const byPhone = await admin.userAdmin.listOk({ keyword: ADMIN_PHONE });
    expect(byPhone.items.map((/** @type {UserView} */ u) => u.email)).toEqual([
      accounts.admin.email,
    ]);
    expect(byPhone.items[0]).toMatchObject({
      roleName: SEED_ROLE.admin.name,
      isOperator: 1,
      phone: ADMIN_PHONE,
    });
  });

  test(
    'TC-02 lọc chức vụ / trạng thái / phân trang',
    { tag: '@regression' },
    async ({ apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      // 4 tài khoản chung một tên duy nhất → phân trang ổn định dù test khác tạo tài khoản song song (§12).
      const tag = uniqueTitle('QA Page');
      const staff = [];
      for (let i = 0; i < 4; i += 1) {
        staff.push(await newStaff(admin, testInfo, { prefix: 'page', name: tag, login: false }));
      }
      const locked = staff[0];
      await admin.userAdmin.setStatusOk(locked.id, 0);

      const operators = await admin.userAdmin.listOk({ roleId: SEED_ROLE.admin.id, limit: 100 });
      expect(operators.items.length).toBeGreaterThan(0);
      for (const u of operators.items) expect(u.roleName).toBe(SEED_ROLE.admin.name);
      expect(operators.items.map((/** @type {UserView} */ u) => u.id)).toContain(SEED_USER.admin);

      const none = await admin.userAdmin.listOk({ roleId: 999 });
      expect(none.total).toBe(0);
      expect(none.items).toEqual([]);

      const lockedRows = await admin.userAdmin.listOk({ status: 'LOCKED', keyword: locked.email });
      expect(lockedRows.items).toHaveLength(1);
      expect(lockedRows.items[0]).toMatchObject({ id: locked.id, active: 0 });

      const activeRows = await admin.userAdmin.listOk({ status: 'ACTIVE', keyword: locked.email });
      expect(activeRows.total).toBe(0);

      const foo = await admin.userAdmin.listOk({ status: 'FOO', keyword: locked.email });
      expect(foo.total).toBe(0);

      const whole = await admin.userAdmin.listOk({ keyword: tag, limit: 100 });
      expect(whole.total).toBe(4);
      const page2 = await admin.userAdmin.listOk({ keyword: tag, limit: 2, page: 2 });
      expect(page2.page).toBe(2);
      expect(page2.total).toBe(whole.total);
      expect(page2.items.map((/** @type {UserView} */ u) => u.id)).toEqual(
        whole.items.slice(2, 4).map((/** @type {UserView} */ u) => u.id)
      );

      const capped = await admin.userAdmin.listOk({ limit: 500 });
      expect(capped.items.length).toBeLessThanOrEqual(100);
    }
  );

  test('TC-03 role-options', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    const options = await admin.userAdmin.roleOptionsOk();
    const names = options.map((o) => o.name);
    const seedOrder = names.filter((n) =>
      [SEED_ROLE.admin.name, SEED_ROLE.customer.name, SEED_ROLE.noaccess.name].includes(n)
    );
    expect(seedOrder).toEqual(['Administrator', 'Customer', 'No Access']);

    const byName = Object.fromEntries(options.map((o) => [o.name, o]));
    expect(byName.Administrator).toMatchObject({ id: 1, isOperator: 1 });
    expect(byName.Customer).toMatchObject({ id: 3, isOperator: 0, isDefault: 1 });
    expect(byName.Customer.userCount).toBeGreaterThanOrEqual(3);
    expect(byName['No Access']).toMatchObject({ id: 2, isOperator: 0, isDefault: 0 });
    expect(byName['No Access'].userCount).toBeGreaterThanOrEqual(1);
    for (const o of options) {
      expect(Object.keys(o).sort()).toEqual(
        ['id', 'isDefault', 'isOperator', 'name', 'userCount'].sort()
      );
    }
  });

  test('TC-04 tạo tài khoản nhân viên', { tag: '@smoke' }, async ({ apiAs, api }, testInfo) => {
    const admin = await apiAs('admin');
    const before = (await admin.userAdmin.roleOptionsOk()).find(
      (o) => o.id === SEED_ROLE.noaccess.id
    );
    const local = `qa-create-${testInfo.project.name}-${uniqueTitle('x').split(' ')[1]}`;
    const spaced = randomPhone({ spaced: true });

    const created = await admin.userAdmin.createOk({
      name: '  Linh Tran ',
      email: ` ${local.toUpperCase()}@NIKE.local `,
      phone: spaced,
      roleId: SEED_ROLE.noaccess.id,
      plainPassword: STAFF_PASSWORD,
    });
    expect(Object.keys(created).sort()).toEqual([...USER_VIEW_KEYS].sort());
    expect(created).toMatchObject({
      name: 'Linh Tran',
      email: `${local}@nike.local`,
      phone: spaced.replaceAll(' ', ''),
      roleId: SEED_ROLE.noaccess.id,
      roleName: SEED_ROLE.noaccess.name,
      isOperator: 0,
      active: 1,
    });
    expect(created.id).toBeGreaterThan(0);
    expect(created.regisDate).toEqual(expect.any(String));

    const session = await api.auth.loginOk({
      email: `${local}@nike.local`,
      password: STAFF_PASSWORD,
    });
    const me = createApi(api.client.request, session.token);
    const profile = await me.client.expectOk(await me.account.me());
    expect(profile.name).toBe('Linh Tran');

    const after = (await admin.userAdmin.roleOptionsOk()).find(
      (o) => o.id === SEED_ROLE.noaccess.id
    );
    // Test khác có thể tạo nhân viên "No Access" song song → tối thiểu +1 (§12).
    expect(after?.userCount).toBeGreaterThanOrEqual((before?.userCount ?? 0) + 1);

    const phoneNull = await admin.userAdmin.createOk({
      name: 'QA No Phone',
      email: `${local}-nophone@nike.local`,
      phone: ' ',
      roleId: SEED_ROLE.noaccess.id,
      plainPassword: STAFF_PASSWORD,
    });
    expect(phoneNull.phone).toBeNull();
  });

  for (const c of invalid.cases) {
    test(`TC-05 validate tạo: ${c.case}`, { tag: '@regression' }, async ({ apiAs }, testInfo) => {
      const admin = await apiAs('admin');
      const valid = validBody(testInfo);
      /** @type {unknown} */
      let body;
      if ('rawBody' in c) {
        body = c.rawBody;
      } else {
        /** @type {Record<string, unknown>} */
        const draft = { ...valid };
        for (const [k, v] of Object.entries(c.override ?? {})) draft[k] = expand(v);
        for (const k of c.remove ?? []) delete draft[k];
        body = draft;
      }
      await admin.client.expectError(await admin.userAdmin.create(body), c.status, c.message);
      // Email duy nhất của body hợp lệ không được tạo ra (ca thay email thì càng không có).
      const rows = await admin.userAdmin.listOk({ keyword: valid.email });
      expect(rows.total, 'không tạo dở').toBe(0);
    });
  }

  test(
    'TC-06 đổi chức vụ có hiệu lực ngay',
    { tag: '@regression' },
    async ({ apiAs, request }, testInfo) => {
      const admin = await apiAs('admin');
      const staff = await newStaff(admin, testInfo, { prefix: 'role' });
      const t = createApi(request, staff.token);
      const temp = await tempRole(admin, 'product-view', [{ code: 'PRODUCT', actions: ['VIEW'] }]);
      try {
        await t.client.expectError(await t.productAdmin.list(), 403);

        const promoted = await admin.userAdmin.updateOk(staff.id, {
          name: staff.name,
          phone: null,
          roleId: temp.role.id,
          email: 'changed-by-test@nike.local',
        });
        expect(promoted).toMatchObject({
          id: staff.id,
          email: staff.email,
          roleId: temp.role.id,
          roleName: temp.role.name,
        });
        await t.client.expectOk(await t.productAdmin.list());

        const back = await admin.userAdmin.updateOk(staff.id, {
          name: staff.name,
          phone: null,
          roleId: SEED_ROLE.noaccess.id,
        });
        expect(back.roleName).toBe(SEED_ROLE.noaccess.name);
        await t.client.expectError(await t.productAdmin.list(), 403);

        const rows = await admin.userAdmin.listOk({ keyword: staff.email });
        expect(rows.items).toHaveLength(1);
        expect(rows.items[0].email).toBe(staff.email);
      } finally {
        await temp.cleanup([{ id: staff.id, name: staff.name, phone: null }]);
      }
    }
  );

  test('TC-07 404 + sửa SĐT trùng', { tag: '@regression' }, async ({ apiAs }, testInfo) => {
    const admin = await apiAs('admin');
    const staff = await newStaff(admin, testInfo, { prefix: 'dup', login: false });

    await admin.client.expectError(
      await admin.userAdmin.update(UNKNOWN_ID, {
        name: 'QA',
        phone: null,
        roleId: SEED_ROLE.noaccess.id,
      }),
      404,
      M.notFound
    );
    await admin.client.expectError(await admin.userAdmin.setStatus(UNKNOWN_ID, 0), 404, M.notFound);
    await admin.client.expectError(
      await admin.userAdmin.update(staff.id, {
        name: staff.name,
        phone: ADMIN_PHONE,
        roleId: SEED_ROLE.noaccess.id,
      }),
      400,
      M.phoneExists
    );

    const phone = randomPhone();
    const updated = await admin.userAdmin.updateOk(staff.id, {
      name: 'QA Dup Renamed',
      phone: phone.replace(/^(\d{3})(\d{3})/, '$1.$2-'),
      roleId: SEED_ROLE.noaccess.id,
    });
    expect(updated).toMatchObject({ name: 'QA Dup Renamed', phone });
  });

  test(
    'TC-08 khoá / mở khoá chặn ngay',
    { tag: '@smoke' },
    async ({ api, apiAs, request }, testInfo) => {
      const admin = await apiAs('admin');
      const customer = await newCustomer(api, testInfo, { prefix: 'lock', name: 'QA Lock' });
      const a = createApi(request, customer.token);
      await a.client.expectOk(await a.account.me());

      const lockedView = await admin.userAdmin.setStatusOk(customer.userId, 0);
      expect(lockedView).toMatchObject({ id: customer.userId, active: 0 });

      for (const res of [await a.account.me(), await a.order.myList()]) {
        const body = await a.client.expectError(res, 403, M.locked);
        expect(body.errorCode).toBe(M.lockedCode);
      }
      await a.client.expectOk(await a.product.list());

      await api.client.expectError(
        await api.auth.refresh(customer.refreshToken),
        401,
        M.sessionExpired
      );
      await api.client.expectError(
        await api.auth.login({ email: customer.email, password: customer.password }),
        403,
        M.locked
      );
      await api.client.expectError(
        await api.auth.login({ email: customer.email, password: WRONG_PASSWORD }),
        400,
        M.wrongPassword
      );

      const again = await admin.userAdmin.setStatusOk(customer.userId, 0);
      expect(again.active).toBe(0);

      const unlocked = await admin.userAdmin.setStatusOk(customer.userId, 1);
      expect(unlocked.active).toBe(1);
      const relog = await api.auth.loginOk({ email: customer.email, password: customer.password });
      const b = createApi(request, relog.token);
      await b.client.expectOk(await b.account.me());

      await admin.client.expectError(
        await admin.userAdmin.setStatus(customer.userId, 2),
        400,
        M.invalidRequest
      );
      await admin.client.expectError(
        await admin.userAdmin.setStatus(customer.userId, null),
        400,
        M.invalidRequest
      );
    }
  );

  test('TC-09 tự bảo vệ', { tag: '@regression' }, async ({ apiAs }) => {
    const admin = await apiAs('admin');
    await admin.client.expectError(
      await admin.userAdmin.update(SEED_USER.admin, {
        name: 'Administrator',
        phone: ADMIN_PHONE,
        roleId: SEED_ROLE.noaccess.id,
      }),
      400,
      M.ownRole
    );
    await admin.client.expectError(
      await admin.userAdmin.setStatus(SEED_USER.admin, 0),
      400,
      M.ownLock
    );
    try {
      const renamed = await admin.userAdmin.updateOk(SEED_USER.admin, {
        name: 'Administrator QA',
        phone: ADMIN_PHONE,
        roleId: SEED_ROLE.admin.id,
      });
      expect(renamed).toMatchObject({ name: 'Administrator QA', roleId: 1, isOperator: 1 });
    } finally {
      await admin.userAdmin.updateOk(SEED_USER.admin, {
        name: 'Administrator',
        phone: ADMIN_PHONE,
        roleId: SEED_ROLE.admin.id,
      });
    }
    const unlockSelf = await admin.userAdmin.setStatusOk(SEED_USER.admin, 1);
    expect(unlockSelf.active).toBe(1);
  });

  test('TC-10 luật operator', { tag: '@regression' }, async ({ apiAs, request }, testInfo) => {
    const admin = await apiAs('admin');
    const temp = await tempRole(admin, 'user-mgr', [
      { code: 'USER', actions: ['VIEW', 'ADD', 'UPDATE'] },
    ]);
    const manager = await newStaff(admin, testInfo, {
      prefix: 'mgr',
      name: 'QA User Manager',
      roleId: temp.role.id,
    });
    const m = createApi(request, manager.token);
    try {
      await m.client.expectOk(await m.userAdmin.list());
      const options = await m.userAdmin.roleOptionsOk();
      expect(options.map((o) => o.id)).toContain(SEED_ROLE.admin.id);

      const body = (/** @type {number} */ roleId) => ({
        name: 'QA Managed',
        email: `qa-managed-${testInfo.project.name}-${uniqueTitle('x').split(' ')[1]}@nike.local`,
        phone: null,
        roleId,
        plainPassword: STAFF_PASSWORD,
      });
      await m.client.expectError(
        await m.userAdmin.create(body(SEED_ROLE.admin.id)),
        403,
        M.operatorOnly
      );
      const managed = await m.userAdmin.createOk(body(SEED_ROLE.noaccess.id));
      expect(managed.roleName).toBe(SEED_ROLE.noaccess.name);

      await m.client.expectError(
        await m.userAdmin.update(SEED_USER.admin, {
          name: 'Administrator',
          phone: ADMIN_PHONE,
          roleId: SEED_ROLE.admin.id,
        }),
        403,
        M.operatorOnly
      );
      await m.client.expectError(
        await m.userAdmin.setStatus(SEED_USER.admin, 0),
        403,
        M.operatorOnly
      );
      await m.client.expectError(
        await m.userAdmin.update(managed.id, {
          name: managed.name,
          phone: null,
          roleId: SEED_ROLE.admin.id,
        }),
        403,
        M.operatorOnly
      );

      const renamed = await m.userAdmin.updateOk(managed.id, {
        name: 'QA Managed 2',
        phone: null,
        roleId: SEED_ROLE.noaccess.id,
      });
      expect(renamed.name).toBe('QA Managed 2');
      expect((await m.userAdmin.setStatusOk(managed.id, 0)).active).toBe(0);
    } finally {
      await temp.cleanup([{ id: manager.id, name: manager.name, phone: null }]);
    }
  });

  test('TC-11 quyền + chưa đăng nhập', { tag: '@regression' }, async ({ api, apiAs }) => {
    const noaccess = await apiAs('noaccess');
    const khach1 = await apiAs('khach1');
    const someBody = { name: 'QA', phone: null, roleId: 2 };

    await noaccess.client.expectError(await noaccess.userAdmin.list(), 403, M.deny('VIEW'));
    await noaccess.client.expectError(await noaccess.userAdmin.roleOptions(), 403, M.deny('VIEW'));
    await noaccess.client.expectError(
      await noaccess.userAdmin.create({ ...someBody, email: 'x@nike.local' }),
      403,
      M.deny('ADD')
    );
    await noaccess.client.expectError(
      await noaccess.userAdmin.update(SEED_USER.khach1, someBody),
      403,
      M.deny('UPDATE')
    );
    await noaccess.client.expectError(
      await noaccess.userAdmin.setStatus(SEED_USER.khach1, 0),
      403,
      M.deny('UPDATE')
    );
    await khach1.client.expectError(await khach1.userAdmin.list(), 403, M.deny('VIEW'));

    await api.client.expectError(await api.userAdmin.list(), 401, M.signIn);
    api.useToken(INVALID_TOKEN);
    await api.client.expectError(await api.userAdmin.list(), 401, M.invalidToken);
  });

  test(
    'TC-12 resource USER + hồi quy /user/* có sẵn',
    { tag: '@regression' },
    async ({ apiAs }) => {
      const admin = await apiAs('admin');
      const resource = await resourceOf(admin, USER_RESOURCE.code);
      expect(resource).toMatchObject({
        name: USER_RESOURCE.name,
        uri: USER_RESOURCE.uri,
        description: USER_RESOURCE.description,
      });
      expect(JSON.parse(resource.actions)).toEqual(USER_RESOURCE.actions);
      const modules = await admin.client.expectOk(await admin.resource.listModules());
      const system = modules.items.find(
        (/** @type {{ code: string }} */ m) => m.code === USER_RESOURCE.moduleCode
      );
      expect(resource.moduleId).toBe(system.id);
      expect(system.name).toBe('System');

      const khach1 = await apiAs('khach1');
      const info = await khach1.client.expectOk(await khach1.client.get('/user/info'));
      expect(info.email).toBe(accounts.khach1.email);
    }
  );
});
