import { z } from "zod";

import type { DashboardDays } from "@/lib/types/dashboard";

/**
 * Tham số URL của `/admin` (plan dashboard-giay §6.2, §8): chỉ nhận `days=30`;
 * mọi giá trị khác (`abc`, `8`, `7`) bỏ qua bằng `.catch(undefined)` để dùng mặc định 7 ngày.
 */
export const dashboardSearchSchema = z.object({
  days: z
    .union([z.literal(30), z.literal("30")])
    .transform((): 30 => 30)
    .optional()
    .catch(undefined)
});

export type DashboardSearch = z.output<typeof dashboardSearchSchema>;

/** Chuẩn hoá kỳ đang chọn từ URL (chỉ 30 hoặc mặc định 7). */
export const dashboardDaysOf = (search: DashboardSearch): DashboardDays =>
  search.days === 30 ? 30 : 7;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COUNT_FORMAT = new Intl.NumberFormat("vi-VN");

/**
 * `"2026-12-06"` → `"Dec 6"` (nhãn trục X, plan dashboard-giay §6.2).
 * Đọc thẳng chuỗi, không qua `Date` để tránh lệch ngày theo múi giờ trình duyệt.
 */
export function shortDay(date: string): string {
  const [, m, d] = date.slice(0, 10).split("-").map(Number);
  return `${MONTHS[(m ?? 1) - 1]} ${d}`;
}

function trimDecimal(value: number): string {
  return Number(value.toFixed(1)).toString();
}

/** Rút gọn trục Y tiền VND: `0` → `"0"`, `500000` → `"500K"`, `10000000` → `"10M"`. */
export function compactVnd(amount: number): string {
  if (amount === 0) return "0";
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${trimDecimal(abs / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `${sign}${trimDecimal(abs / 1_000_000)}M`;
  if (abs >= 1_000) return `${sign}${trimDecimal(abs / 1_000)}K`;
  return `${sign}${Math.round(abs)}`;
}

/** Số đếm có dấu chấm ngăn nghìn giống tiền: `1234` → `"1.234"`. */
export const formatCount = (n: number): string => COUNT_FORMAT.format(Math.round(n));

/** `"1 order delivered"` / `"<n> orders delivered"` (plan dashboard-giay §6.2). */
export const deliveredOrdersLabel = (n: number): string =>
  `${formatCount(n)} ${n === 1 ? "order" : "orders"} delivered`;

/** Nhãn phạm vi trên thẻ Revenue / Orders theo kỳ. */
export const periodScopeLabel = (days: DashboardDays): string =>
  days === 30 ? "Last 30 days" : "Last 7 days";
