package vn.aeoc.business.demo;

import java.util.Map;

/**
 * Tóm tắt kết quả sau khi nạp dữ liệu demo (plan du-lieu-demo §5.3), đếm lại trực tiếp từ DB.
 * {@code byStatus} luôn có đủ 5 khoá theo thứ tự: PLACED, CONFIRMED, SHIPPING, DELIVERED, CANCELLED.
 */
public record DemoSummary(
        long customers,
        long lockedCustomers,
        long orders,
        Map<String, Long> byStatus,
        long favorites,
        long deliveredRevenue,
        String seededAt
) {
}
