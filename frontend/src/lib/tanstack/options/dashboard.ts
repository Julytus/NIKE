import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import { getDashboardSummary } from "@/lib/axios/dashboard";
import type { DashboardDays } from "@/lib/types/dashboard";

/** Gốc mọi query của dashboard quản trị. */
export const DASHBOARD_QUERY_KEY = ["dashboard"] as const;

/**
 * Tổng quan cửa hàng theo kỳ 7 hoặc 30 ngày (plan dashboard-giay §8).
 * Giữ `staleTime` mặc định 0 để bấm "Home" quay lại là tải số mới (TC-16, TC-17).
 */
export const createDashboardSummaryQueryOptions = (days: DashboardDays) =>
  queryOptions({
    queryKey: [...DASHBOARD_QUERY_KEY, "summary", days],
    queryFn: () => getDashboardSummary(days),
    placeholderData: keepPreviousData,
    retry: 1
  });
