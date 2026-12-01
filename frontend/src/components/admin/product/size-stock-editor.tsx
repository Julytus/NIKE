import { Plus, Trash2 } from "lucide-react";

import {
  newSizeRow,
  type ProductFormErrors,
  type SizeRow
} from "@/components/admin/product/product-schema";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { isValidSize, standardSizes } from "@/lib/product-sizes";
import type { ProductGender } from "@/lib/types/product-admin";

/** Tổng tồn của các dòng có tồn hợp lệ (dòng gõ dở bỏ qua). */
export const totalStockOf = (rows: SizeRow[]): number =>
  rows.reduce((sum, row) => sum + (/^\d+$/.test(row.stock.trim()) ? Number(row.stock) : 0), 0);

/**
 * Khối "Sizes & Stock" (plan quan-ly-giay §6.3): bảng size + tồn kho, "Add Size", "Add Standard Sizes",
 * dòng tổng tồn. Dòng giữ thứ tự gõ; sắp tăng khi thêm size chuẩn và sau khi Save (server trả đã sắp).
 */
export function SizeStockEditor({
  rows,
  gender,
  errors,
  readOnly,
  onChange
}: {
  rows: SizeRow[];
  gender: string;
  errors: ProductFormErrors["sizes"];
  readOnly: boolean;
  onChange: (rows: SizeRow[]) => void;
}) {
  const update = (key: string, patch: Partial<SizeRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const addStandardSizes = () => {
    const have = new Set(rows.map((row) => Number(row.size)));
    const missing = standardSizes(gender as ProductGender)
      .filter((value) => !have.has(value))
      .map((value) => newSizeRow(String(value), "0"));
    const valid = [...rows.filter((row) => isValidSize(Number(row.size))), ...missing].sort(
      (a, b) => Number(a.size) - Number(b.size)
    );
    const invalid = rows.filter((row) => !isValidSize(Number(row.size)));
    onChange([...valid, ...invalid]);
  };

  return (
    <div className="flex flex-col gap-4">
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No sizes yet. Customers can&apos;t buy this product until you add sizes.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="text-muted-foreground grid grid-cols-[1fr_1fr_2.5rem] gap-3 text-sm font-medium">
            <span>Size (EU)</span>
            <span>Stock</span>
            <span />
          </div>
          {rows.map((row) => {
            const rowErrors = errors[row.key];
            const label = row.size.trim() ? `Remove size EU ${row.size.trim()}` : "Remove size";
            return (
              <div key={row.key} data-testid="size-row" className="flex flex-col gap-1">
                <div className="grid grid-cols-[1fr_1fr_2.5rem] items-center gap-3">
                  <Input
                    type="number"
                    inputMode="decimal"
                    step={0.5}
                    aria-label="Size (EU)"
                    aria-invalid={!!rowErrors?.size}
                    value={row.size}
                    readOnly={readOnly}
                    onChange={(e) => update(row.key, { size: e.target.value })}
                  />
                  <Input
                    type="number"
                    inputMode="numeric"
                    step={1}
                    aria-label="Stock"
                    aria-invalid={!!rowErrors?.stock}
                    value={row.stock}
                    readOnly={readOnly}
                    onChange={(e) => update(row.key, { stock: e.target.value })}
                  />
                  {!readOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={label}
                      onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
                {rowErrors && (
                  <FieldError>
                    {rowErrors.size && <p>{rowErrors.size}</p>}
                    {rowErrors.stock && <p>{rowErrors.stock}</p>}
                  </FieldError>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange([...rows, newSizeRow()])}
            >
              <Plus />
              Add Size
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!gender}
              onClick={addStandardSizes}
            >
              Add Standard Sizes
            </Button>
          </>
        )}
        <p className="text-muted-foreground ml-auto text-sm font-medium">
          Total stock: {totalStockOf(rows)}
        </p>
      </div>
    </div>
  );
}
