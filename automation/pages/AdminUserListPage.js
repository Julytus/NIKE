import { USER_TEXT as T } from '../data/user-admin.js';
import { BasePage } from './BasePage.js';

/**
 * Trang quản trị người dùng `/admin/users` (plan quan-ly-nguoi-dung §6): ô tìm, lọc chức vụ / trạng thái (Select có
 * `aria-label` "Filter by role" / "Filter by status"), nút "Add User", bảng (cột Name / Email / Phone / Role / Status /
 * Joined, menu "⋯" `Actions for <email>`), dialog "Add User" / "Edit User", hộp "Lock this account?".
 * Bộ lọc nằm trên URL (`keyword`, `roleId`, `status`, `page`).
 * Dòng: `data-testid="admin-user-row"` + `data-user-email`; badge trạng thái `user-status-<id>`.
 */
export class AdminUserListPage extends BasePage {
  path = '/admin/users';

  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    super(page);
    this.heading = page.getByRole('heading', { name: T.heading, exact: true, level: 1 });
    this.description = page.getByText(T.description, { exact: true });
    this.search = page.getByPlaceholder(T.search);
    this.roleFilter = page.getByRole('combobox', { name: 'Filter by role' });
    this.statusFilter = page.getByRole('combobox', { name: 'Filter by status' });
    this.addButton = page.getByRole('button', { name: T.add, exact: true });
    this.rows = page.getByTestId('admin-user-row');
    this.empty = page.getByText(T.empty, { exact: true });
    this.headers = page.locator('table thead th');
    this.dialog = userDialogOf(page);
    this.lockDialog = lockDialogOf(page);
  }

  /**
   * Mở `/admin/users` với query và chờ tiêu đề.
   * @param {Record<string, string | number>} [query]
   */
  async open(query = {}) {
    const qs = new URLSearchParams(
      Object.entries(query).map(([k, v]) => /** @type {[string, string]} */ ([k, String(v)]))
    ).toString();
    await this.goto(qs ? `${this.path}?${qs}` : this.path);
    await this.heading.waitFor();
  }

  /**
   * Gõ vào ô tìm và chờ `user/list` trả về đúng từ khoá (ô tìm debounce 300 ms).
   * @param {string} keyword
   */
  async searchFor(keyword) {
    const loaded = this.page.waitForResponse((res) => {
      const url = new URL(res.url());
      return (
        url.pathname.endsWith('/user/list') && url.searchParams.get('keyword') === keyword.trim()
      );
    });
    await this.search.fill(keyword);
    await loaded;
  }

  /** Chọn một mục trong Select lọc chức vụ, vd "Administrator" (khớp "Administrator (1)"). @param {string} name */
  async filterRole(name) {
    await this.roleFilter.click();
    await this.page
      .getByRole('option', { name: new RegExp(`^${escapeRe(name)}( \\(\\d+\\))?$`) })
      .click();
  }

  /** Mục lọc chức vụ có số tài khoản, vd "Customer (4)" → trả số. @param {string} name */
  async roleCount(name) {
    await this.roleFilter.click();
    const option = this.page.getByRole('option', {
      name: new RegExp(`^${escapeRe(name)} \\(\\d+\\)$`),
    });
    const text = await option.innerText();
    await this.page.keyboard.press('Escape');
    return Number(/\((\d+)\)$/.exec(text.trim())?.[1]);
  }

  /** Chọn trạng thái: "All statuses" / "Active" / "Locked". @param {string} label */
  async filterStatus(label) {
    await this.statusFilter.click();
    await this.page.getByRole('option', { name: label, exact: true }).click();
  }

  /** Tiêu đề cột (bỏ cột rỗng cuối). */
  async columnTitles() {
    return (await this.headers.allInnerTexts()).map((h) => h.trim()).filter(Boolean);
  }

  /**
   * Dòng của tài khoản `email`: `root`, badge trạng thái, nút "⋯".
   * @param {string} email
   */
  row(email) {
    const root = this.page.locator(`[data-testid="admin-user-row"][data-user-email="${email}"]`);
    return {
      root,
      status: root.locator('[data-testid^="user-status-"]'),
      actions: root.getByRole('button', { name: `Actions for ${email}`, exact: true }),
    };
  }

  /**
   * Ô của dòng `email` ở cột `column` (vị trí đọc từ `<thead>`).
   * @param {string} email
   * @param {string} column
   */
  async cell(email, column) {
    const headers = (await this.headers.allInnerTexts()).map((h) => h.trim());
    const index = headers.indexOf(column);
    if (index < 0) throw new Error(`Không có cột "${column}" (đang có: ${headers.join(' | ')})`);
    return this.row(email).root.locator('td').nth(index);
  }

  /** Mở menu "⋯" của dòng `email`. @param {string} email */
  async openActions(email) {
    await this.row(email).actions.click();
  }

  /** Mục trong menu "⋯" đang mở. @param {string} name */
  menuItem(name) {
    return this.page.getByRole('menuitem', { name, exact: true });
  }

  /** Mọi mục của menu "⋯" đang mở. */
  menuItems() {
    return this.page.getByRole('menuitem');
  }

  /** Menu "⋯" → "Edit", trả dialog. @param {string} email */
  async edit(email) {
    await this.openActions(email);
    await this.menuItem(T.edit).click();
    await this.dialog.root.waitFor();
    return this.dialog;
  }

  /** Bấm "Add User", trả dialog. */
  async openCreate() {
    await this.addButton.click();
    await this.dialog.root.waitFor();
    return this.dialog;
  }
}

/**
 * Dialog "Add User" / "Edit User" (plan §6.3).
 * @param {import('@playwright/test').Page} page
 */
export function userDialogOf(page) {
  const root = page.getByRole('dialog', { name: /^(Add User|Edit User)$/ });
  return {
    root,
    title: root.getByRole('heading', { name: /^(Add User|Edit User)$/ }),
    name: root.getByLabel(T.fullName, { exact: true }),
    email: root.getByLabel(T.email, { exact: true }),
    phone: root.getByLabel(T.phone, { exact: true }),
    role: root.getByRole('combobox', { name: T.role, exact: true }),
    password: root.getByLabel(T.password, { exact: true }),
    submit: root.getByRole('button', { name: /^(Create User|Save Changes|Saving…)$/ }),
    cancel: root.getByRole('button', { name: T.cancel, exact: true }),
    /** Vùng lỗi server (trên nút). */
    serverError: root.getByTestId('user-dialog-error'),
    /** Chữ bất kỳ trong dialog. @param {string} text */
    text: (text) => root.getByText(text, { exact: true }),
    /** Chọn chức vụ trong ô "Role". @param {string} name */
    async chooseRole(name) {
      await root.getByRole('combobox', { name: T.role, exact: true }).click();
      await page.getByRole('option', { name, exact: true }).click();
    },
    /** Danh sách tên chức vụ khi mở ô "Role" (đóng lại sau khi đọc). */
    async roleOptions() {
      await root.getByRole('combobox', { name: T.role, exact: true }).click();
      const names = await page.getByRole('option').allInnerTexts();
      await page.keyboard.press('Escape');
      return names.map((n) => n.trim());
    },
  };
}

/**
 * Hộp "Lock this account?" (plan §6.4).
 * @param {import('@playwright/test').Page} page
 */
export function lockDialogOf(page) {
  const root = page.getByRole('alertdialog', { name: T.lockTitle });
  return {
    root,
    /** @param {string} name */
    body: (name) => root.getByText(T.lockBody(name), { exact: true }),
    confirm: root.getByRole('button', { name: T.lock, exact: true }),
    cancel: root.getByRole('button', { name: T.cancel, exact: true }),
  };
}

/** @param {string} s */
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
