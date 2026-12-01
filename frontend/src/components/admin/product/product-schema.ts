import { z } from "zod";

import { isValidSize, STOCK_MAX } from "@/lib/product-sizes";
import { toFieldErrors } from "@/lib/utils/form-errors";
import type {
  AdminProduct,
  AdminProductUpsertRequest,
  ProductBadge,
  ProductGender
} from "@/lib/types/product-admin";

export const GENDERS: { value: ProductGender; label: string }[] = [
  { value: "MEN", label: "Men" },
  { value: "WOMEN", label: "Women" },
  { value: "UNISEX", label: "Unisex" },
  { value: "BOYS", label: "Boys" },
  { value: "GIRLS", label: "Girls" }
];

export const BADGES: { value: ProductBadge | "NONE"; label: string }[] = [
  { value: "NONE", label: "None" },
  { value: "JUST_IN", label: "Just In" },
  { value: "BESTSELLER", label: "Bestseller" }
];

export const MAX_PRICE = 100_000_000;
const PRICE_RANGE = "Price must be between 1 ₫ and 100.000.000 ₫.";

/** Một dòng size trong form: giữ chuỗi để gõ dở vẫn hiện được, `key` ổn định cho React. */
export interface SizeRow {
  key: string;
  size: string;
  stock: string;
}

/** Giá trị form: số giữ dạng chuỗi (giá chỉ gồm chữ số), `categoryId` / `gender` rỗng = chưa chọn. */
export interface ProductFormValues {
  name: string;
  slug: string;
  styleCode: string;
  subtitle: string;
  categoryId: string;
  gender: string;
  description: string;
  price: string;
  salePrice: string;
  badge: ProductBadge | "NONE";
  sizes: SizeRow[];
}

let rowSeq = 0;
export const newSizeRow = (size = "", stock = ""): SizeRow => ({
  key: `row-${++rowSeq}`,
  size,
  stock
});

export const EMPTY_VALUES: ProductFormValues = {
  name: "",
  slug: "",
  styleCode: "",
  subtitle: "",
  categoryId: "",
  gender: "",
  description: "",
  price: "",
  salePrice: "",
  badge: "NONE",
  sizes: []
};

/** Sản phẩm từ server → giá trị form (size đã sắp tăng theo `sizeValue`). */
export function toFormValues(product: AdminProduct): ProductFormValues {
  return {
    name: product.name,
    slug: product.slug,
    styleCode: product.styleCode,
    subtitle: product.subtitle,
    categoryId: String(product.categoryId),
    gender: product.gender,
    description: product.description,
    price: String(product.price),
    salePrice: product.salePrice == null ? "" : String(product.salePrice),
    badge: product.badge ?? "NONE",
    sizes: (product.sizes ?? []).map((s) => newSizeRow(String(s.sizeValue), String(s.stock)))
  };
}

const amount = (value: string): number | null => (/^\d+$/.test(value) ? Number(value) : null);

const generalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Please enter a product name.")
    .max(200, "Name must be 200 characters or fewer."),
  slug: z
    .string()
    .trim()
    .min(1, "Please enter a slug.")
    .max(150, "Slug must be 150 characters or fewer.")
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only."),
  styleCode: z
    .string()
    .trim()
    .min(1, "Please enter a style code.")
    .max(30, "Style code must be 30 characters or fewer."),
  subtitle: z
    .string()
    .trim()
    .min(1, "Please enter a subtitle.")
    .max(100, "Subtitle must be 100 characters or fewer."),
  categoryId: z.string().min(1, "Please choose a category."),
  gender: z.string().min(1, "Please choose a gender."),
  description: z.string().trim().min(1, "Please enter a description."),
  price: z.string().superRefine((value, ctx) => {
    if (!value) return ctx.addIssue({ code: "custom", message: "Please enter a price." });
    const n = amount(value);
    if (n === null || n < 1 || n > MAX_PRICE) ctx.addIssue({ code: "custom", message: PRICE_RANGE });
  }),
  salePrice: z.string().superRefine((value, ctx) => {
    if (!value) return;
    const n = amount(value);
    if (n === null || n < 1 || n > MAX_PRICE) ctx.addIssue({ code: "custom", message: PRICE_RANGE });
  })
});

/** Giá giảm phải nhỏ hơn giá (chỉ so khi cả hai hợp lệ). Tách khỏi zod để lỗi này hiện cùng lúc với lỗi các ô khác. */
function salePriceError(values: ProductFormValues): string | undefined {
  const sale = amount(values.salePrice);
  const price = amount(values.price);
  if (sale !== null && price !== null && sale >= price) {
    return "Sale price must be lower than the price.";
  }
  return undefined;
}

export interface SizeRowErrors {
  size?: string;
  stock?: string;
}

export interface ProductFormErrors {
  fields: Record<string, string>;
  /** Lỗi theo `SizeRow.key` */
  sizes: Record<string, SizeRowErrors>;
}

/** Kiểm tra toàn form (plan quan-ly-giay §6.3). Backend không kiểm định dạng nên đủ ràng buộc ở đây. */
export function validateProduct(values: ProductFormValues): ProductFormErrors {
  const parsed = generalSchema.safeParse(values);
  const fields: Record<string, string> = parsed.success ? {} : toFieldErrors(parsed.error);
  const saleError = salePriceError(values);
  if (saleError && !fields.salePrice) fields.salePrice = saleError;

  const sizes: Record<string, SizeRowErrors> = {};
  const seen = new Set<number>();
  for (const row of values.sizes) {
    const errors: SizeRowErrors = {};
    const size = row.size.trim() === "" ? NaN : Number(row.size);
    if (!isValidSize(size)) errors.size = "Enter a size between 16 and 50 (steps of 0.5).";
    else if (seen.has(size)) errors.size = "This size is already listed.";
    else seen.add(size);

    const stock = amount(row.stock.trim());
    if (stock === null || stock > STOCK_MAX) errors.stock = "Stock must be a whole number from 0 to 9999.";

    if (errors.size || errors.stock) sizes[row.key] = errors;
  }
  return { fields, sizes };
}

export const hasErrors = (errors: ProductFormErrors) =>
  Object.keys(errors.fields).length > 0 || Object.keys(errors.sizes).length > 0;

/** Giá trị form đã hợp lệ → body `POST /product/update` (chuỗi đã trim). */
export function toUpsertRequest(values: ProductFormValues, id?: number): AdminProductUpsertRequest {
  return {
    id,
    name: values.name.trim(),
    slug: values.slug.trim(),
    styleCode: values.styleCode.trim(),
    subtitle: values.subtitle.trim(),
    categoryId: Number(values.categoryId),
    gender: values.gender as ProductGender,
    description: values.description.trim(),
    price: Number(values.price),
    salePrice: values.salePrice ? Number(values.salePrice) : null,
    badge: values.badge === "NONE" ? null : values.badge,
    sizes: values.sizes.map((row) => ({ sizeValue: Number(row.size), stock: Number(row.stock) }))
  };
}

/** So sánh nội dung (bỏ `key`) để biết form có thay đổi chưa lưu không. */
export const snapshotOf = (values: ProductFormValues): string =>
  JSON.stringify({ ...values, sizes: values.sizes.map((r) => [r.size, r.stock]) });

/** Gom chữ số rồi nhóm nghìn kiểu `2.500.000` (hiển thị trong ô giá). */
export const formatAmountInput = (digits: string): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
