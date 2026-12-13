import * as React from "react";
import { AlertCircle } from "lucide-react";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import type {
  RoleOptionDTO,
  UserAdminDTO,
  UserCreateRequest,
  UserUpdateRequest
} from "@/lib/types/user-admin";
import { toFieldErrors } from "@/lib/utils/form-errors";

// Message trùng với lỗi backend (plan quan-ly-nguoi-dung §5.6 / §6.3).
const NAME_REQUIRED = "Please enter a full name.";
const EMAIL_INVALID = "Please enter a valid email address.";
const PHONE_INVALID = "Enter a valid 10-digit phone number starting with 0.";
const ROLE_INVALID = "Please choose a valid role.";
const PASSWORD_LENGTH = "Password must be 8 to 72 characters.";

/** Bỏ khoảng trắng / `.` / `-` trong SĐT như backend chuẩn hoá (§5.3); rỗng → null. */
const normalizePhone = (value: string) => value.replace(/[\s.-]/g, "") || null;

const baseShape = {
  name: z.string().trim().min(1, NAME_REQUIRED).max(100, "Name must be at most 100 characters."),
  phone: z
    .string()
    .transform(normalizePhone)
    .refine((v) => v === null || /^0\d{9}$/.test(v), PHONE_INVALID),
  roleId: z.number({ error: ROLE_INVALID }).int().positive(ROLE_INVALID)
};

const createSchema = z.object({
  ...baseShape,
  email: z.string().trim().toLowerCase().max(255, EMAIL_INVALID).email(EMAIL_INVALID),
  plainPassword: z.string().min(8, PASSWORD_LENGTH).max(72, PASSWORD_LENGTH)
});

const updateSchema = z.object(baseShape);

/**
 * Dialog "Add User" / "Edit User" dùng chung (plan quan-ly-nguoi-dung §6.3).
 * `user === null` = thêm mới. Dialog không gọi API: trang cha giữ mutation, truyền `serverError`
 * (message nguyên văn của backend) để hiện phía trên nút, dữ liệu đã nhập giữ nguyên.
 */
export function UserFormDialog({
  open,
  user,
  isSelf,
  roles,
  isLoading,
  serverError,
  onOpenChange,
  onCreate,
  onUpdate
}: {
  open: boolean;
  user: UserAdminDTO | null;
  /** Hàng của chính người đang đăng nhập: khoá ô Role. */
  isSelf: boolean;
  /** Chức vụ được phép chọn (đã bỏ chức vụ operator khi người xem không phải operator). */
  roles: RoleOptionDTO[];
  isLoading?: boolean;
  serverError?: string;
  onOpenChange: (open: boolean) => void;
  onCreate: (values: UserCreateRequest) => void;
  onUpdate: (id: number, values: UserUpdateRequest) => void;
}) {
  const isEdit = user !== null;
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [roleId, setRoleId] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    setName(user?.name ?? "");
    setEmail(user?.email ?? "");
    setPhone(user?.phone ?? "");
    setRoleId(user ? String(user.roleId) : "");
    setPassword("");
    setErrors({});
  }, [user, open]);

  // Chức vụ hiện tại của tài khoản đang sửa luôn có trong danh sách để ô chọn hiện đúng tên
  const roleItems = React.useMemo(() => {
    if (!user || roles.some((r) => r.id === user.roleId)) return roles;
    return [
      ...roles,
      {
        id: user.roleId,
        name: user.roleName,
        isOperator: user.isOperator,
        isDefault: 0,
        userCount: 0
      }
    ];
  }, [roles, user]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = { name, phone, roleId: roleId ? Number(roleId) : undefined };
    if (user) {
      const parsed = updateSchema.safeParse(values);
      if (!parsed.success) {
        setErrors(toFieldErrors(parsed.error));
        return;
      }
      setErrors({});
      onUpdate(user.id, parsed.data);
      return;
    }
    const parsed = createSchema.safeParse({ ...values, email, plainPassword: password });
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error));
      return;
    }
    setErrors({});
    onCreate(parsed.data);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit User" : "Add User"}
      onSubmit={handleSubmit}
      submitLabel={isEdit ? "Save Changes" : "Create User"}
      loadingLabel="Saving…"
      isLoading={isLoading}
    >
      <Field data-invalid={!!errors.name}>
        <FieldLabel htmlFor="user-name">Full Name</FieldLabel>
        <Input
          id="user-name"
          name="name"
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={!!errors.name}
        />
        <FieldError>{errors.name}</FieldError>
      </Field>

      <Field data-invalid={!!errors.email}>
        <FieldLabel htmlFor="user-email">Email</FieldLabel>
        <Input
          id="user-email"
          name="email"
          type="email"
          autoComplete="off"
          value={email}
          disabled={isEdit}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={!!errors.email}
        />
        {isEdit && <FieldDescription>Email can&apos;t be changed.</FieldDescription>}
        <FieldError>{errors.email}</FieldError>
      </Field>

      <Field data-invalid={!!errors.phone}>
        <FieldLabel htmlFor="user-phone">Phone Number</FieldLabel>
        <Input
          id="user-phone"
          name="phone"
          type="tel"
          autoComplete="off"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={!!errors.phone}
        />
        <FieldDescription>Optional</FieldDescription>
        <FieldError>{errors.phone}</FieldError>
      </Field>

      <Field data-invalid={!!errors.roleId}>
        <FieldLabel htmlFor="user-role">Role</FieldLabel>
        <Select value={roleId} disabled={isSelf} onValueChange={setRoleId}>
          <SelectTrigger id="user-role" className="w-full" aria-invalid={!!errors.roleId}>
            <SelectValue placeholder="Select a role" />
          </SelectTrigger>
          <SelectContent>
            {roleItems.map((r) => (
              <SelectItem key={r.id} value={String(r.id)}>
                {r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isSelf && <FieldDescription>You can&apos;t change your own role.</FieldDescription>}
        <FieldError>{errors.roleId}</FieldError>
      </Field>

      {!isEdit && (
        <Field data-invalid={!!errors.plainPassword}>
          <FieldLabel htmlFor="user-password">Password</FieldLabel>
          <Input
            id="user-password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.plainPassword}
          />
          <FieldDescription>
            8 to 72 characters. Share it with the user so they can sign in.
          </FieldDescription>
          <FieldError>{errors.plainPassword}</FieldError>
        </Field>
      )}

      {serverError && (
        <Alert variant="destructive" data-testid="user-dialog-error">
          <AlertCircle />
          <AlertDescription>{serverError}</AlertDescription>
        </Alert>
      )}
    </FormDialog>
  );
}
