package vn.aeoc.entity.data.mysql.dashboard;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.util.List;

/**
 * Tổng quan cửa hàng cho /admin (plan dashboard-giay §5.1). Không phải bảng; gom số liệu doanh thu,
 * số đơn, sản phẩm bán chạy và tồn kho thấp trong kỳ 7 hoặc 30 ngày theo giờ Việt Nam.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class DashboardSummary {
    private Integer days;
    private LocalDate from;
    private LocalDate to;
    private Long revenue;
    private Long deliveredOrders;
    private Long placedOrders;
    private Long cancelledOrders;
    private Long pendingOrders;
    private List<Day> daily;
    private List<TopProduct> topProducts;
    private LowStock lowStock;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Day {
        private LocalDate date;
        private Long revenue;
        private Long deliveredOrders;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TopProduct {
        private Integer productId;
        private String name;
        private String imageUrl;
        private Long quantity;
        private Long revenue;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LowStock {
        private Long soldOutSizes;
        private Long lowSizes;
        private List<LowStockProduct> products;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LowStockProduct {
        private Integer productId;
        private String name;
        private String imageUrl;
        private Long soldOutSizes;
        private Long lowSizes;
        private Long totalStock;
    }
}
