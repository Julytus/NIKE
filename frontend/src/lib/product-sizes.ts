import type { ProductGender } from "@/lib/types/product-admin";

/** Size người lớn EU 38.5 → 47 (13 size, đúng seed): Men / Unisex. */
const ADULT = [38.5, 39, 40, 40.5, 41, 42, 42.5, 43, 44, 44.5, 45, 46, 47];
/** Women EU 35.5 → 42 (11 size). */
const WOMEN = [35.5, 36, 36.5, 37.5, 38, 38.5, 39, 40, 40.5, 41, 42];
/** Boys / Girls EU 35.5 → 40 (8 size). */
const KIDS = [35.5, 36, 36.5, 37.5, 38, 38.5, 39, 40];

export const SIZE_MIN = 16;
export const SIZE_MAX = 50;
export const STOCK_MAX = 9999;

/** Size chuẩn theo giới tính (plan quan-ly-giay §6.3, khớp `ShoeSeedData`). */
export function standardSizes(gender: ProductGender): number[] {
  switch (gender) {
    case "WOMEN":
      return WOMEN;
    case "BOYS":
    case "GIRLS":
      return KIDS;
    default:
      return ADULT;
  }
}

/** 42 → "EU 42", 38.5 → "EU 38.5" (như `size_label` của backend). */
export const sizeLabel = (value: number): string => `EU ${value}`;

/** Size hợp lệ: trong 16 → 50 và là bội của 0.5. */
export const isValidSize = (value: number): boolean =>
  Number.isFinite(value) && value >= SIZE_MIN && value <= SIZE_MAX && Number.isInteger(value * 2);
