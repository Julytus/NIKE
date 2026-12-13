import { faker } from '@faker-js/faker';

/**
 * Dữ liệu + kết quả mong đợi của lát `quan-ly-nguoi-dung` (plan/quan-ly-nguoi-dung.md §5, §6, §9).
 */

/** Chức vụ seed (V1 / V20): id cố định. */
export const SEED_ROLE = Object.freeze({
  admin: { id: 1, name: 'Administrator' },
  noaccess: { id: 2, name: 'No Access' },
  customer: { id: 3, name: 'Customer' },
});

/** Id tài khoản seed. */
export const SEED_USER = Object.freeze({ admin: 1, noaccess: 2, khach1: 4 });

/** SĐT của `admin@nike.local` (seed V1_1). */
export const ADMIN_PHONE = '0900000000';

/** Mật khẩu tạm của nhân viên do test tạo (§5.3: 8–72 ký tự). */
export const STAFF_PASSWORD = 'Staff@2026';

/** Khoá của `UserAdminView` (§5), đúng 9 khoá. */
export const USER_VIEW_KEYS = Object.freeze([
  'id',
  'name',
  'email',
  'phone',
  'roleId',
  'roleName',
  'isOperator',
  'active',
  'regisDate',
]);

/** Resource `USER` (V7, §4). */
export const USER_RESOURCE = Object.freeze({
  name: 'User Management',
  code: 'USER',
  uri: '/user/',
  actions: ['VIEW', 'ADD', 'UPDATE'],
  description: 'Staff and customer accounts, roles and lock status',
  moduleCode: 'SYSTEM',
});

/** Message lỗi §5.6 (nguyên văn). */
export const USER_MESSAGES = Object.freeze({
  signIn: 'Please sign in',
  invalidToken: 'Invalid or tampered token',
  deny: (/** @type {string} */ action) =>
    `You don't have permission to perform this action. Path: /user/, Action: ${action}`,
  locked: 'This account has been locked',
  lockedCode: 'LOCK_ACCOUNT',
  nameRequired: 'Please enter a full name.',
  nameTooLong: 'Name must be at most 100 characters.',
  emailInvalid: 'Please enter a valid email address.',
  emailExists: 'This email is already registered.',
  phoneInvalid: 'Enter a valid 10-digit phone number starting with 0.',
  phoneExists: 'This phone number is already registered.',
  roleInvalid: 'Please choose a valid role.',
  password: 'Password must be 8 to 72 characters.',
  ownRole: "You can't change your own role.",
  ownLock: "You can't lock your own account.",
  operatorOnly: 'Only administrators can manage administrator accounts.',
  notFound: 'Account not found.',
  invalidRequest: 'Invalid request',
  malformed: 'Malformed request body',
  sessionExpired: 'Your session has expired. Please sign in again.',
  wrongPassword: 'Incorrect email or password.',
});

/** Chuỗi giao diện §6 (nguyên văn). */
export const USER_TEXT = Object.freeze({
  title: 'Users | Nike Admin',
  heading: 'Users',
  description: 'Manage staff and customer accounts, their roles and access.',
  search: 'Search by name, email or phone...',
  allRoles: 'All roles',
  allStatuses: 'All statuses',
  active: 'Active',
  locked: 'Locked',
  add: 'Add User',
  columns: ['Name', 'Email', 'Phone', 'Role', 'Status', 'Joined'],
  you: '(You)',
  fullAccess: 'Full access',
  empty: 'No users found.',
  edit: 'Edit',
  lock: 'Lock Account',
  unlock: 'Unlock Account',
  addTitle: 'Add User',
  editTitle: 'Edit User',
  fullName: 'Full Name',
  email: 'Email',
  phone: 'Phone Number',
  role: 'Role',
  password: 'Password',
  emailLocked: "Email can't be changed.",
  optional: 'Optional',
  selectRole: 'Select a role',
  passwordHint: '8 to 72 characters. Share it with the user so they can sign in.',
  create: 'Create User',
  save: 'Save Changes',
  cancel: 'Cancel',
  created: 'User created',
  updated: 'User updated',
  lockTitle: 'Lock this account?',
  lockBody: (/** @type {string} */ name) =>
    `${name} will be signed out and won't be able to sign in until you unlock the account.`,
  lockedToast: 'Account locked',
  unlockedToast: 'Account unlocked',
  accessDenied: 'Access Denied',
});

/**
 * SĐT ngẫu nhiên hợp lệ `097xxxxxxx` (không trùng SĐT seed `0900…`).
 * @param {{ spaced?: boolean }} [options] `spaced`: dạng "097 123 4567" (§5.3 chuẩn hoá bỏ khoảng trắng)
 */
export function randomPhone({ spaced = false } = {}) {
  const digits = `097${faker.string.numeric(7)}`;
  return spaced ? `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}` : digits;
}

/** Ngày dạng `Dec 13, 2026` (cột Joined §6.2). @param {string} iso */
export function formatJoined(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
