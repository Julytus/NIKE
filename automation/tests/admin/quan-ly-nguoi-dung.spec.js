import { createApi } from '../../api/index.js';
import { accounts, storageStateOf } from '../../data/accounts.js';
import {
  SEED_ROLE,
  USER_MESSAGES as M,
  USER_TEXT as T,
  formatJoined,
  randomPhone,
} from '../../data/user-admin.js';
import { expect, test } from '../../fixtures/index.js';
import { AdminLayout } from '../../pages/AdminLayout.js';
import { AdminLoginPage } from '../../pages/AdminLoginPage.js';
import { AdminUserListPage } from '../../pages/AdminUserListPage.js';
import { SignInPage } from '../../pages/SignInPage.js';
import { HeaderComponent } from '../../pages/components/HeaderComponent.js';
import { newCustomer, newStaff } from '../../utils/accounts.js';
import { openProjectContext, openSignedIn } from '../../utils/contexts.js';
import { docShot } from '../../utils/doc-shot.js';
import { tempRole } from '../../utils/roles.js';
import { uniqueTitle } from '../../utils/unique.js';

/**
 * Lát `quan-ly-nguoi-dung` (plan/quan-ly-nguoi-dung.md §6, §9 TC-17 → TC-23): trang quản trị `/admin/users` (bảng,
 * bộ lọc trên URL, dialog "Add User" / "Edit User", khoá / mở khoá), mục "Users" ở sidebar nhóm "System", người bị
 * khoá tự đăng xuất ở cửa hàng. Pha thường. Chỉ desktop (giao diện quản trị). Khoá / đổi chức vụ chỉ dùng tài khoản
 * do test tạo; chức vụ tạm `AUTO-…` tự dọn. TC-24 (a11y) ở `tests/a11y/kiem-thu-giao-dien.spec.js`.
 */

/** @typedef {import('@playwright/test').Page} Page */

test.beforeEach(({ isMobile }) => {
  test.skip(isMobile, 'Giao diện quản trị chỉ kiểm thử trên desktop');
});

/** Email duy nhất `qa-ui-<project>-<số>@nike.local`. @param {import('@playwright/test').TestInfo} testInfo */
const uiEmail = (testInfo) =>
  `qa-ui-${testInfo.project.name}-${uniqueTitle('x').split(' ')[1]}@nike.local`;

/**
 * Đăng nhập quản trị qua `/login` trên `page` (context chưa có storageState) rồi chờ về `/admin`.
 * @param {Page} page
 * @param {{ email: string, password: string }} account
 */
async function adminSignIn(page, account) {
  const login = new AdminLoginPage(page);
  await login.goto('/login');
  await login.login(account);
  await expect(page).toHaveURL(/\/admin(\/|$)/);
  // Chờ trang chào /admin hiện xong rồi mới goto trang khác: Firefox huỷ goto nếu còn lượt tải dở (plan tai-lieu-kiem-thu §12)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test.describe('Quản lý người dùng — giao diện', () => {
  test.describe('admin', () => {
    test.use({ storageState: storageStateOf('admin') });

    test(
      'TC-17 trang danh sách + bộ lọc trên URL',
      { tag: '@smoke' },
      async ({ adminUserListPage: list, adminLayout, page }, testInfo) => {
        await list.open();
        await expect(page).toHaveTitle(T.title);
        await adminLayout.openSidebar();
        const systemLinks = await adminLayout.sidebar.getByRole('link').allInnerTexts();
        const names = systemLinks.map((s) => s.trim());
        expect(names).toContain('Users');
        expect(names.indexOf('Users')).toBeLessThan(names.indexOf('Roles'));
        await expect(list.heading).toBeVisible();
        await expect(list.description).toBeVisible();
        await expect(list.roleFilter).toHaveText(T.allRoles);
        await expect(list.statusFilter).toHaveText(T.allStatuses);
        await expect(list.addButton).toBeVisible();
        await expect(list.rows.first()).toBeVisible();
        expect(await list.columnTitles()).toEqual(T.columns);
        await docShot(page, testInfo, '01-danh-sach');

        await list.searchFor('khach1');
        await expect(list.rows).toHaveCount(1);
        await expect(list.row(accounts.khach1.email).root).toBeVisible();
        await expect(page).toHaveURL(/[?&]keyword=khach1(&|$)/);
        await page.reload({ waitUntil: 'load' });
        await expect(list.search).toHaveValue('khach1');
        await expect(list.rows).toHaveCount(1);
        await expect(await list.cell(accounts.khach1.email, 'Role')).toHaveText(
          SEED_ROLE.customer.name
        );

        await list.search.fill('');
        await expect(page).not.toHaveURL(/keyword=/);
        await list.filterRole(SEED_ROLE.admin.name);
        await expect(page).toHaveURL(/[?&]roleId=1(&|$)/);
        await expect(list.row(accounts.admin.email).root).toBeVisible();
        // Chỉ xét cột Role: tên tài khoản admin cũng là "Administrator" nên không lọc `td` theo chữ
        const roleColumn = (await list.columnTitles()).indexOf('Role') + 1;
        const roleCells = list.rows.locator(`td:nth-child(${roleColumn})`);
        await expect(roleCells.filter({ hasNotText: SEED_ROLE.admin.name })).toHaveCount(0);
        await expect(roleCells.first()).toContainText(T.fullAccess);

        await list.searchFor('khach1');
        await list.filterRole('All roles');
        await list.filterStatus(T.locked);
        await expect(page).toHaveURL(/[?&]status=LOCKED(&|$)/);
        await expect(list.empty).toBeVisible();
        await page.goBack();
        await expect(page).not.toHaveURL(/status=/);
        await expect(list.rows).toHaveCount(1);
      }
    );

    test(
      'TC-18 tạo tài khoản bằng dialog',
      { tag: '@regression' },
      async ({ adminUserListPage: list, page }, testInfo) => {
        await list.open();
        const dialog = await list.openCreate();
        await expect(dialog.title).toHaveText(T.addTitle);
        await expect(dialog.text(T.optional)).toBeVisible();
        await expect(dialog.text(T.passwordHint)).toBeVisible();
        await expect(dialog.role).toHaveText(T.selectRole);

        await dialog.submit.click();
        for (const msg of [M.nameRequired, M.emailInvalid, M.roleInvalid, M.password]) {
          await expect(dialog.text(msg)).toBeVisible();
        }
        await docShot(page, testInfo, '02-them-loi');

        const name = 'QA Dialog Staff';
        const phone = randomPhone();
        await dialog.name.fill(name);
        await dialog.email.fill(accounts.admin.email);
        await dialog.phone.fill(phone);
        await dialog.chooseRole(SEED_ROLE.noaccess.name);
        await dialog.password.fill('Staff@2026');
        await dialog.submit.click();
        await expect(dialog.serverError).toHaveText(M.emailExists);
        await expect(dialog.root).toBeVisible();
        await expect(dialog.name).toHaveValue(name);
        await expect(dialog.phone).toHaveValue(phone);
        await expect(dialog.role).toHaveText(SEED_ROLE.noaccess.name);

        const email = uiEmail(testInfo);
        await dialog.email.fill(email);
        await docShot(page, testInfo, '03-them-tai-khoan');
        await dialog.submit.click();
        await expect(list.toast(T.created)).toBeVisible();
        await expect(dialog.root).toBeHidden();

        await list.searchFor(email);
        await expect(list.rows).toHaveCount(1);
        await expect(await list.cell(email, 'Role')).toHaveText(SEED_ROLE.noaccess.name);
        await expect(list.row(email).status).toHaveText(T.active);
        await expect(await list.cell(email, 'Phone')).toHaveText(phone);
        await expect(await list.cell(email, 'Joined')).toHaveText(
          formatJoined(new Date().toISOString())
        );
      }
    );

    test(
      'TC-19 sửa tài khoản',
      { tag: '@regression' },
      async ({ adminUserListPage: list, apiAs, page }, testInfo) => {
        const admin = await apiAs('admin');
        const staff = await newStaff(admin, testInfo, { prefix: 'edit', login: false });
        await list.open({ keyword: staff.email });
        const before = await list.roleCount(SEED_ROLE.customer.name);

        const dialog = await list.edit(staff.email);
        await expect(dialog.title).toHaveText(T.editTitle);
        await expect(dialog.email).toBeDisabled();
        await expect(dialog.email).toHaveValue(staff.email);
        await expect(dialog.text(T.emailLocked)).toBeVisible();
        await expect(dialog.password).toHaveCount(0);
        const renamed = 'QA Edited Staff';
        await dialog.name.fill(renamed);
        await dialog.chooseRole(SEED_ROLE.customer.name);
        await docShot(page, testInfo, '04-sua-tai-khoan');
        await dialog.submit.click();
        await expect(list.toast(T.updated)).toBeVisible();
        await expect(dialog.root).toBeHidden();

        await expect(await list.cell(staff.email, 'Name')).toHaveText(renamed);
        await expect(await list.cell(staff.email, 'Role')).toHaveText(SEED_ROLE.customer.name);
        await expect.poll(() => list.roleCount(SEED_ROLE.customer.name)).toBeGreaterThan(before);
      }
    );

    test(
      'TC-20 khoá → người dùng bị đăng xuất → mở khoá',
      { tag: '@smoke' },
      async ({ adminUserListPage: list, api, browser, page }, testInfo) => {
        const customer = await newCustomer(api, testInfo, { prefix: 'lockui', name: 'QA Lock UI' });
        const b = await openSignedIn(browser, testInfo, customer, '/');
        try {
          const header = new HeaderComponent(b.page);
          await expect(header.accountButton(customer.name)).toBeVisible();

          await list.open({ keyword: customer.email });
          await expect(list.row(customer.email).status).toHaveText(T.active);
          await list.openActions(customer.email);
          await list.menuItem(T.lock).click();
          await expect(list.lockDialog.root).toBeVisible();
          await expect(list.lockDialog.body(customer.name)).toBeVisible();
          await expect(list.lockDialog.cancel).toBeVisible();
          await docShot(page, testInfo, '05-xac-nhan-khoa');
          await list.lockDialog.confirm.click();
          await expect(list.toast(T.lockedToast)).toBeVisible();
          await expect(list.row(customer.email).status).toHaveText(T.locked);
          await docShot(page, testInfo, '06-da-khoa');

          await b.page.goto('/orders', { waitUntil: 'load' });
          await expect(
            b.page.locator('[data-sonner-toast]').filter({ hasText: M.locked })
          ).toBeVisible();
          await expect(
            b.page.locator('[data-sonner-toast]').filter({ hasText: M.locked })
          ).toHaveCount(1);
          await new HeaderComponent(b.page).expectLoggedOut();
          await docShot(b.page, testInfo, '07-nguoi-bi-khoa');

          const signIn = new SignInPage(b.page);
          await signIn.goto();
          await signIn.signIn(customer);
          await expect(signIn.alert).toContainText(M.locked);

          await list.openActions(customer.email);
          await list.menuItem(T.unlock).click();
          await expect(list.toast(T.unlockedToast)).toBeVisible();
          await expect(list.row(customer.email).status).toHaveText(T.active);

          await signIn.goto({ redirect: '/' });
          await signIn.signIn(customer);
          await expect.poll(() => new URL(b.page.url()).pathname).toBe('/');
          await expect(new HeaderComponent(b.page).accountButton(customer.name)).toBeVisible();
        } finally {
          await b.context.close();
        }
      }
    );

    test(
      'TC-21 hàng của chính mình',
      { tag: '@regression' },
      async ({ adminUserListPage: list }) => {
        await list.open({ keyword: accounts.admin.email });
        await expect(list.rows).toHaveCount(1);
        await expect(await list.cell(accounts.admin.email, 'Name')).toContainText(T.you);
        await list.openActions(accounts.admin.email);
        await expect(list.menuItems()).toHaveText([T.edit]);
        await list.menuItem(T.edit).click();
        await expect(list.dialog.root).toBeVisible();
        await expect(list.dialog.role).toBeDisabled();
        await expect(list.dialog.text(M.ownRole)).toBeVisible();
        await list.dialog.cancel.click();
        await expect(list.dialog.root).toBeHidden();
      }
    );
  });

  test.describe('noaccess', () => {
    test.use({ storageState: storageStateOf('noaccess') });

    test(
      'TC-22a không quyền: "Access Denied", sidebar không có "Users"',
      { tag: '@regression' },
      async ({ adminLayout, page }) => {
        await adminLayout.goto();
        await expect(adminLayout.greeting).toBeVisible();
        await adminLayout.openSidebar();
        await expect(adminLayout.menuItem('Users')).toHaveCount(0);
        await page.goto('/admin/users', { waitUntil: 'load' });
        await expect(adminLayout.accessDenied).toBeVisible();
      }
    );
  });

  test(
    'TC-22b chỉ có VIEW: thấy bảng, không có "Add User" và "⋯"',
    { tag: '@regression' },
    async ({ apiAs, browser }, testInfo) => {
      const admin = await apiAs('admin');
      const temp = await tempRole(admin, 'user-view', [{ code: 'USER', actions: ['VIEW'] }]);
      const viewer = await newStaff(admin, testInfo, {
        prefix: 'viewer',
        name: 'QA User Viewer',
        roleId: temp.role.id,
        login: false,
      });
      const v = await openProjectContext(browser, testInfo);
      try {
        await adminSignIn(v.page, viewer);
        const layout = new AdminLayout(v.page);
        await layout.openSidebar();
        await expect(layout.menuItem('Users')).toBeVisible();
        const list = new AdminUserListPage(v.page);
        await list.open();
        await expect(list.rows.first()).toBeVisible();
        await expect(list.addButton).toHaveCount(0);
        await expect(v.page.getByRole('button', { name: /^Actions for / })).toHaveCount(0);
      } finally {
        await v.context.close();
        await temp.cleanup([{ id: viewer.id, name: viewer.name }]);
      }
    }
  );

  test(
    'TC-23 người quản lý không phải operator',
    { tag: '@regression' },
    async ({ apiAs, request, browser }, testInfo) => {
      const admin = await apiAs('admin');
      const temp = await tempRole(admin, 'user-mgr-ui', [
        { code: 'USER', actions: ['VIEW', 'ADD', 'UPDATE'] },
      ]);
      const manager = await newStaff(admin, testInfo, {
        prefix: 'mgr-ui',
        name: 'QA User Manager',
        roleId: temp.role.id,
        login: false,
      });
      const m = await openProjectContext(browser, testInfo);
      try {
        await adminSignIn(m.page, manager);
        const list = new AdminUserListPage(m.page);
        await list.open();
        const dialog = await list.openCreate();
        const roles = await dialog.roleOptions();
        expect(roles).not.toContain(SEED_ROLE.admin.name);
        expect(roles).toContain(SEED_ROLE.noaccess.name);

        const email = uiEmail(testInfo);
        await dialog.name.fill('QA Created By Manager');
        await dialog.email.fill(email);
        await dialog.chooseRole(SEED_ROLE.noaccess.name);
        await dialog.password.fill('Staff@2026');
        await dialog.submit.click();
        await expect(list.toast(T.created)).toBeVisible();

        await list.searchFor(accounts.admin.email);
        await expect(list.rows).toHaveCount(1);
        await expect(list.row(accounts.admin.email).actions).toHaveCount(0);

        const check = createApi(request, (await admin.auth.loginOk(manager)).token);
        const created = await check.userAdmin.listOk({ keyword: email });
        expect(created.items).toHaveLength(1);
        expect(created.items[0].roleName).toBe(SEED_ROLE.noaccess.name);
      } finally {
        await m.context.close();
        await temp.cleanup([{ id: manager.id, name: manager.name }]);
      }
    }
  );
});
