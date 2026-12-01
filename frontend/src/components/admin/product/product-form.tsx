import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useBlocker, useNavigate } from "@tanstack/react-router";

import {
  HideProductDialog,
  ProductStatusActions
} from "@/components/admin/product/product-status-actions";
import { ImageManager } from "@/components/admin/product/image-manager";
import {
  BADGES,
  EMPTY_VALUES,
  formatAmountInput,
  GENDERS,
  hasErrors,
  snapshotOf,
  toFormValues,
  toUpsertRequest,
  validateProduct,
  type ProductFormErrors,
  type ProductFormValues
} from "@/components/admin/product/product-schema";
import { ProductStatusBadge } from "@/components/admin/product/product-status-badge";
import { SizeStockEditor } from "@/components/admin/product/size-stock-editor";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCanView } from "@/hooks/use-can-view";
import { getLastListSearch } from "@/lib/admin-product-search";
import { apiErrorOf } from "@/lib/axios/error";
import { discountPercent } from "@/lib/shop/product-detail";
import { slugify } from "@/lib/slugify";
import { productCategoriesQueryOptions } from "@/lib/tanstack/options/product";
import {
  changeAdminProductStatusMutationOptions,
  createUpsertAdminProductMutationOptions,
  SLUG_IN_USE,
  STYLE_CODE_IN_USE
} from "@/lib/tanstack/options/product-admin";
import type { AdminProduct } from "@/lib/types/product-admin";

const NO_ERRORS: ProductFormErrors = { fields: {}, sizes: {} };

/** Ô nhập một dòng: nhãn, ô, gợi ý và lỗi (plan quan-ly-giay §6.3). */
function TextField({
  id,
  label,
  error,
  description,
  children
}: {
  id: string;
  label: string;
  error?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {description && <FieldDescription>{description}</FieldDescription>}
      <FieldError>{error}</FieldError>
    </Field>
  );
}

/** Ô tiền: nhập chữ số, hiện nhóm nghìn `2.500.000`, hậu tố "₫". */
function MoneyInput({
  id,
  value,
  readOnly,
  invalid,
  onChange
}: {
  id: string;
  value: string;
  readOnly: boolean;
  invalid: boolean;
  onChange: (digits: string) => void;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        inputMode="numeric"
        className="pr-8"
        value={formatAmountInput(value)}
        readOnly={readOnly}
        aria-invalid={invalid}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 12))}
      />
      <span
        aria-hidden
        className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm"
      >
        ₫
      </span>
    </div>
  );
}

/**
 * Form thêm / sửa giày (plan quan-ly-giay §6.3). `product` null = thêm mới. Giá trị form giữ trong state và
 * chỉ đồng bộ lại từ server sau khi Save; trạng thái và ảnh luôn lấy từ `product` (query) nên đổi ngay.
 * Lỗi định dạng kiểm ở đây (backend không kiểm); slug / style code trùng do server báo, hiện dưới ô.
 */
export function ProductForm({ product }: { product: AdminProduct | null }) {
  const isEdit = product !== null;
  const navigate = useNavigate();
  const { can } = useCanView();
  const canUpdate = can("PRODUCT", "UPDATE");
  const canEdit = isEdit ? canUpdate : can("PRODUCT", "ADD");

  const [baseline, setBaseline] = useState<ProductFormValues>(() =>
    product ? toFormValues(product) : EMPTY_VALUES
  );
  const [values, setValues] = useState<ProductFormValues>(baseline);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [hiding, setHiding] = useState(false);
  // Thêm mới: slug tự theo Name cho tới khi admin sửa tay ô Slug
  const [slugEdited, setSlugEdited] = useState(false);
  const leaving = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  const categories = useQuery(productCategoriesQueryOptions);
  const errors = useMemo(
    () => (submitted ? validateProduct(values) : NO_ERRORS),
    [submitted, values]
  );
  const dirty = snapshotOf(values) !== snapshotOf(baseline);

  const blocker = useBlocker({
    shouldBlockFn: () => !leaving.current,
    disabled: !dirty,
    enableBeforeUnload: dirty,
    withResolver: true
  });

  const upsert = useMutation({
    ...createUpsertAdminProductMutationOptions(isEdit),
    onSuccess: (saved) => {
      const next = toFormValues(saved);
      setBaseline(next);
      setValues(next);
      setSubmitted(false);
      setServerErrors({});
      if (!isEdit) {
        leaving.current = true; // vừa lưu xong: chuyển sang trang sửa không hỏi "Discard"
        void navigate({
          to: "/admin/products/$id",
          params: { id: String(saved.id) },
          replace: true
        });
      }
    },
    onError: (error) => {
      const message = apiErrorOf(error).message;
      if (message === SLUG_IN_USE) setServerErrors({ slug: message });
      else if (message === STYLE_CODE_IN_USE) setServerErrors({ styleCode: message });
    }
  });
  const changeStatus = useMutation(changeAdminProductStatusMutationOptions);

  useEffect(() => {
    document.title = `${product?.name ?? "New Product"} | Nike Admin`;
  }, [product?.name]);

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    // Sửa ô nào thì bỏ lỗi server của ô đó
    setServerErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleName = (name: string) =>
    setValues((current) => ({
      ...current,
      name,
      slug: isEdit || slugEdited ? current.slug : slugify(name)
    }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSubmitted(true);
    if (hasErrors(validateProduct(values))) {
      // Đưa con trỏ tới ô lỗi đầu tiên sau khi lỗi đã hiện
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      );
      return;
    }
    upsert.mutate(toUpsertRequest(values, product?.id));
  };

  const fieldError = (key: string) => errors.fields[key] ?? serverErrors[key];
  const salePrice = values.salePrice ? Number(values.salePrice) : null;
  const percentOff =
    salePrice && !errors.fields.salePrice && values.price
      ? discountPercent({ price: Number(values.price), salePrice })
      : 0;
  const title = product?.name ?? "New Product";
  const backSearch = getLastListSearch();

  return (
    <form
      ref={formRef}
      noValidate
      data-testid="admin-product-form"
      onSubmit={handleSubmit}
      className="flex flex-col gap-6"
    >
      <div className="flex flex-col gap-3">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/admin/products" search={backSearch}>
                  Products
                </Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <h1 className="truncate text-3xl font-bold tracking-tight">{title}</h1>
            {product && (
              <ProductStatusBadge status={product.status} data-testid="admin-product-status" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {product && (
              <ProductStatusActions
                slug={product.slug}
                status={product.status}
                canUpdate={canUpdate}
                isPending={changeStatus.isPending}
                onPublish={() => changeStatus.mutate({ id: product.id, status: "PUBLISHED" })}
                onHide={() => setHiding(true)}
              />
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => void navigate({ to: "/admin/products", search: backSearch })}
            >
              Cancel
            </Button>
            {canEdit && (
              <Button type="submit" disabled={upsert.isPending}>
                {upsert.isPending ? "Saving…" : "Save"}
              </Button>
            )}
          </div>
        </div>
        {!canEdit && (
          <p className="text-muted-foreground text-sm">
            You can view this product but not edit it.
          </p>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>General</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <TextField id="product-name" label="Name" error={fieldError("name")}>
                <Input
                  id="product-name"
                  value={values.name}
                  readOnly={!canEdit}
                  aria-invalid={!!fieldError("name")}
                  onChange={(e) => handleName(e.target.value)}
                />
              </TextField>
              <TextField
                id="product-slug"
                label="Slug"
                error={fieldError("slug")}
                description="Used in the store URL: /t/<slug>"
              >
                <Input
                  id="product-slug"
                  value={values.slug}
                  readOnly={!canEdit}
                  aria-invalid={!!fieldError("slug")}
                  onChange={(e) => {
                    setSlugEdited(true);
                    set("slug", e.target.value);
                  }}
                />
              </TextField>
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  id="product-style-code"
                  label="Style Code"
                  error={fieldError("styleCode")}
                >
                  <Input
                    id="product-style-code"
                    value={values.styleCode}
                    readOnly={!canEdit}
                    aria-invalid={!!fieldError("styleCode")}
                    onChange={(e) => set("styleCode", e.target.value)}
                  />
                </TextField>
                <TextField id="product-subtitle" label="Subtitle" error={fieldError("subtitle")}>
                  <Input
                    id="product-subtitle"
                    placeholder="Men's Shoes"
                    value={values.subtitle}
                    readOnly={!canEdit}
                    aria-invalid={!!fieldError("subtitle")}
                    onChange={(e) => set("subtitle", e.target.value)}
                  />
                </TextField>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField id="product-category" label="Category" error={fieldError("categoryId")}>
                  <Select
                    value={values.categoryId}
                    disabled={!canEdit}
                    onValueChange={(value) => set("categoryId", value)}
                  >
                    <SelectTrigger
                      id="product-category"
                      className="w-full"
                      aria-invalid={!!fieldError("categoryId")}
                    >
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {(categories.data ?? []).map((category) => (
                        <SelectItem key={category.id} value={String(category.id)}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TextField>
                <TextField id="product-gender" label="Gender" error={fieldError("gender")}>
                  <Select
                    value={values.gender}
                    disabled={!canEdit}
                    onValueChange={(value) => set("gender", value)}
                  >
                    <SelectTrigger
                      id="product-gender"
                      className="w-full"
                      aria-invalid={!!fieldError("gender")}
                    >
                      <SelectValue placeholder="Select a gender" />
                    </SelectTrigger>
                    <SelectContent>
                      {GENDERS.map((gender) => (
                        <SelectItem key={gender.value} value={gender.value}>
                          {gender.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TextField>
              </div>
              <TextField
                id="product-description"
                label="Description"
                error={fieldError("description")}
              >
                <Textarea
                  id="product-description"
                  rows={6}
                  value={values.description}
                  readOnly={!canEdit}
                  aria-invalid={!!fieldError("description")}
                  onChange={(e) => set("description", e.target.value)}
                />
              </TextField>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sizes &amp; Stock</CardTitle>
            </CardHeader>
            <CardContent>
              <SizeStockEditor
                rows={values.sizes}
                gender={values.gender}
                errors={errors.sizes}
                readOnly={!canEdit}
                onChange={(sizes) => set("sizes", sizes)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Images</CardTitle>
            </CardHeader>
            <CardContent>
              <ImageManager
                productId={product?.id ?? null}
                images={product?.images ?? []}
                readOnly={!canUpdate}
              />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Pricing</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <TextField id="product-price" label="Price" error={fieldError("price")}>
              <MoneyInput
                id="product-price"
                value={values.price}
                readOnly={!canEdit}
                invalid={!!fieldError("price")}
                onChange={(digits) => set("price", digits)}
              />
            </TextField>
            <TextField
              id="product-sale-price"
              label="Sale Price"
              error={fieldError("salePrice")}
              description="Leave empty if not on sale."
            >
              <MoneyInput
                id="product-sale-price"
                value={values.salePrice}
                readOnly={!canEdit}
                invalid={!!fieldError("salePrice")}
                onChange={(digits) => set("salePrice", digits)}
              />
              {percentOff > 0 && (
                <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  {percentOff}% off
                </p>
              )}
            </TextField>
            <TextField id="product-badge" label="Badge">
              <Select
                value={values.badge}
                disabled={!canEdit}
                onValueChange={(value) => set("badge", value as ProductFormValues["badge"])}
              >
                <SelectTrigger id="product-badge" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BADGES.map((badge) => (
                    <SelectItem key={badge.value} value={badge.value}>
                      {badge.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </TextField>
          </CardContent>
        </Card>
      </div>

      <HideProductDialog
        open={hiding}
        onOpenChange={setHiding}
        onConfirm={() => {
          if (product) changeStatus.mutate({ id: product.id, status: "HIDDEN" });
        }}
      />

      <AlertDialog
        open={blocker.status === "blocked"}
        onOpenChange={(open) => {
          if (!open && blocker.status === "blocked") blocker.reset();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes to this product haven&apos;t been saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (blocker.status === "blocked") blocker.proceed();
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
