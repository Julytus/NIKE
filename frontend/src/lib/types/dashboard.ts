/** Hai kỳ thống kê được backend hỗ trợ (plan dashboard-giay §5.1). */
export type DashboardDays = 7 | 30;

/** Doanh thu và số đơn đã giao của một ngày trong kỳ (`daily[]`). */
export interface DashboardDay {
  /** Ngày theo giờ Việt Nam, định dạng `yyyy-MM-dd`. */
  date: string;
  revenue: number;
  deliveredOrders: number;
}

/** Một dòng trong bảng "Top products" (`topProducts[]`, 0 → 5 phần tử). */
export interface DashboardTopProduct {
  productId: number;
  name: string;
  imageUrl: string | null;
  quantity: number;
  revenue: number;
}

/** Một sản phẩm cần nhập thêm tồn (`lowStock.products[]`, 0 → 5 phần tử). */
export interface DashboardLowStockProduct {
  productId: number;
  name: string;
  imageUrl: string | null;
  soldOutSizes: number;
  lowSizes: number;
  totalStock: number;
}

/** Tổng hợp size hết hàng / sắp hết của các sản phẩm `PUBLISHED` (`lowStock`). */
export interface DashboardLowStock {
  soldOutSizes: number;
  lowSizes: number;
  products: DashboardLowStockProduct[];
}

/** Response `result` của `GET /api/dashboard/summary?days=7|30` (plan dashboard-giay §5.1). */
export interface DashboardSummaryDTO {
  days: DashboardDays;
  from: string;
  to: string;
  revenue: number;
  deliveredOrders: number;
  placedOrders: number;
  cancelledOrders: number;
  pendingOrders: number;
  daily: DashboardDay[];
  topProducts: DashboardTopProduct[];
  lowStock: DashboardLowStock;
}
