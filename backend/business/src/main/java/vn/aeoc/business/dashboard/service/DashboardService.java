package vn.aeoc.business.dashboard.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.product.service.ProductStockService;
import vn.aeoc.business.shoporder.service.ShopOrderService;
import vn.aeoc.entity.data.mysql.dashboard.DashboardSummary;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Tổng quan cửa hàng cho /admin (plan dashboard-giay §3, §5.1): doanh thu đơn đã giao, số đơn đặt / huỷ / chờ,
 * top 5 sản phẩm bán chạy, tồn kho thấp. Chỉ gọi qua {@link ShopOrderService} và {@link ProductStockService}.
 */
@Service
public class DashboardService {
    public static final String INVALID_PERIOD = "Invalid period.";

    private static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int TOP_PRODUCTS_LIMIT = 5;
    private static final int LOW_STOCK_LIMIT = 5;

    private final ShopOrderService shopOrderService;
    private final ProductStockService productStockService;
    private final Clock clock;

    @Autowired
    public DashboardService(ShopOrderService shopOrderService, ProductStockService productStockService) {
        this(shopOrderService, productStockService, Clock.system(DEFAULT_ZONE));
    }

    /** Cho unit test truyền {@link Clock} cố định. */
    public DashboardService(ShopOrderService shopOrderService, ProductStockService productStockService, Clock clock) {
        this.shopOrderService = shopOrderService;
        this.productStockService = productStockService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public DashboardSummary summary(int days) {
        if (days != 7 && days != 30) {
            throw new AppException(ErrorCode.BAD_REQUEST, INVALID_PERIOD);
        }
        LocalDate to = LocalDate.now(clock);
        LocalDate from = to.minusDays(days - 1L);
        LocalDateTime fromTime = from.atStartOfDay();
        LocalDateTime toTime = to.plusDays(1L).atStartOfDay();

        List<DashboardSummary.Day> rawDaily = shopOrderService.deliveredByDay(fromTime, toTime);
        Map<LocalDate, DashboardSummary.Day> byDate = new HashMap<>();
        if (rawDaily != null) {
            for (DashboardSummary.Day day : rawDaily) {
                if (day != null && day.getDate() != null) {
                    byDate.put(day.getDate(), day);
                }
            }
        }

        List<DashboardSummary.Day> daily = new ArrayList<>(days);
        long revenue = 0L;
        long deliveredOrders = 0L;
        for (int i = 0; i < days; i++) {
            LocalDate date = from.plusDays(i);
            DashboardSummary.Day found = byDate.get(date);
            long dayRevenue = found != null && found.getRevenue() != null ? found.getRevenue() : 0L;
            long dayDelivered = found != null && found.getDeliveredOrders() != null ? found.getDeliveredOrders() : 0L;
            daily.add(new DashboardSummary.Day(date, dayRevenue, dayDelivered));
            revenue += dayRevenue;
            deliveredOrders += dayDelivered;
        }

        long placedOrders = shopOrderService.countPlacedBetween(fromTime, toTime);
        long cancelledOrders = shopOrderService.countPlacedBetween(fromTime, toTime, ShopOrder.STATUS_CANCELLED);
        Map<String, Long> statusCounts = shopOrderService.statusCount(null);
        long pendingOrders = statusCounts == null ? 0L : statusCounts.getOrDefault(ShopOrder.STATUS_PLACED, 0L);
        List<DashboardSummary.TopProduct> topProducts = shopOrderService.topDelivered(fromTime, toTime, TOP_PRODUCTS_LIMIT);
        DashboardSummary.LowStock lowStock = productStockService.lowStock(LOW_STOCK_LIMIT);

        return new DashboardSummary(
                days,
                from,
                to,
                revenue,
                deliveredOrders,
                placedOrders,
                cancelledOrders,
                pendingOrders,
                daily,
                topProducts,
                lowStock);
    }
}
