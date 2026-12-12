import axiosInstance from "@/lib/axios/instance";
import type { ApiResponse } from "@/lib/types/common";
import type { DashboardDays, DashboardSummaryDTO } from "@/lib/types/dashboard";

/** `GET /dashboard/summary?days=7|30` (plan dashboard-giay §5.1). */
export async function getDashboardSummary(days: DashboardDays): Promise<DashboardSummaryDTO> {
  const res = await axiosInstance.get<ApiResponse<DashboardSummaryDTO>>("/dashboard/summary", {
    params: { days }
  });
  return res.data.result;
}
