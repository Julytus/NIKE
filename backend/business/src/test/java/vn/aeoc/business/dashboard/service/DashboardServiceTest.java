package vn.aeoc.business.dashboard.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.product.service.ProductStockService;
import vn.aeoc.business.shoporder.service.ShopOrderService;
import vn.aeoc.entity.data.mysql.dashboard.DashboardSummary;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Plan dashboard-giay §9: TC-20 → TC-22. */
class DashboardServiceTest {
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    /** 2026-12-12 10:00:00 giờ Việt Nam (UTC+7). */
    private static final Clock CLOCK_VN = Clock.fixed(Instant.parse("2026-12-12T03:00:00Z"), VN);

    private ShopOrderService shopOrderService;
    private ProductStockService productStockService;
    private DashboardService service;

    @BeforeEach
    void setUp() {
        shopOrderService = mock(ShopOrderService.class);
        productStockService = mock(ProductStockService.class);
        service = new DashboardService(shopOrderService, productStockService, CLOCK_VN);
    }

    @Test
    void tc20_summary_lapNgayTrongVaCongTong_7va30Ngay() {
        LocalDateTime from7 = LocalDateTime.of(2026, 12, 6, 0, 0);
        LocalDateTime toEnd = LocalDateTime.of(2026, 12, 13, 0, 0);
        LocalDateTime from30 = LocalDateTime.of(2026, 11, 13, 0, 0);

        List<DashboardSummary.TopProduct> top = List.of(
                new DashboardSummary.TopProduct(17, "Nike Zoom Fly 6", "http://img/17.webp", 2L, 10_000_000L));
        DashboardSummary.LowStock lowStock = new DashboardSummary.LowStock(58L, 3L, List.of(
                new DashboardSummary.LowStockProduct(9, "Nike P-6000", "http://img/9.webp", 11L, 0L, 0L)));

        when(shopOrderService.deliveredByDay(from7, toEnd)).thenReturn(List.of(
                new DashboardSummary.Day(LocalDate.of(2026, 12, 11), 10_000_000L, 1L),
                new DashboardSummary.Day(LocalDate.of(2026, 12, 12), 1_939_000L, 1L)));
        when(shopOrderService.countPlacedBetween(from7, toEnd)).thenReturn(5L);
        when(shopOrderService.countPlacedBetween(from7, toEnd, ShopOrder.STATUS_CANCELLED)).thenReturn(1L);
        when(shopOrderService.statusCount(null)).thenReturn(Map.of(ShopOrder.STATUS_PLACED, 2L));
        when(shopOrderService.topDelivered(from7, toEnd, 5)).thenReturn(top);
        when(productStockService.lowStock(5)).thenReturn(lowStock);

        DashboardSummary res7 = service.summary(7);

        verify(shopOrderService).deliveredByDay(from7, toEnd);
        verify(shopOrderService).countPlacedBetween(from7, toEnd);
        verify(shopOrderService).countPlacedBetween(from7, toEnd, ShopOrder.STATUS_CANCELLED);
        verify(shopOrderService).topDelivered(from7, toEnd, 5);
        verify(productStockService).lowStock(5);

        assertThat(res7.getDays()).isEqualTo(7);
        assertThat(res7.getFrom()).isEqualTo(LocalDate.of(2026, 12, 6));
        assertThat(res7.getTo()).isEqualTo(LocalDate.of(2026, 12, 12));
        assertThat(res7.getRevenue()).isEqualTo(11_939_000L);
        assertThat(res7.getDeliveredOrders()).isEqualTo(2L);
        assertThat(res7.getPlacedOrders()).isEqualTo(5L);
        assertThat(res7.getCancelledOrders()).isEqualTo(1L);
        assertThat(res7.getPendingOrders()).isEqualTo(2L);
        assertThat(res7.getTopProducts()).isEqualTo(top);
        assertThat(res7.getLowStock()).isEqualTo(lowStock);
        assertThat(res7.getDaily()).hasSize(7);
        assertThat(res7.getDaily().get(0)).isEqualTo(new DashboardSummary.Day(LocalDate.of(2026, 12, 6), 0L, 0L));
        assertThat(res7.getDaily().get(4)).isEqualTo(new DashboardSummary.Day(LocalDate.of(2026, 12, 10), 0L, 0L));
        assertThat(res7.getDaily().get(5)).isEqualTo(new DashboardSummary.Day(LocalDate.of(2026, 12, 11), 10_000_000L, 1L));
        assertThat(res7.getDaily().get(6)).isEqualTo(new DashboardSummary.Day(LocalDate.of(2026, 12, 12), 1_939_000L, 1L));
        assertThat(res7.getDaily().stream().mapToLong(DashboardSummary.Day::getRevenue).sum()).isEqualTo(res7.getRevenue());
        assertThat(res7.getDaily().stream().mapToLong(DashboardSummary.Day::getDeliveredOrders).sum())
                .isEqualTo(res7.getDeliveredOrders());

        // 30 ngày: [2026-11-13T00:00, 2026-12-13T00:00)
        when(shopOrderService.deliveredByDay(from30, toEnd)).thenReturn(List.of(
                new DashboardSummary.Day(LocalDate.of(2026, 11, 13), 3_000_000L, 2L),
                new DashboardSummary.Day(LocalDate.of(2026, 12, 1), 4_500_000L, 1L)));
        when(shopOrderService.countPlacedBetween(from30, toEnd)).thenReturn(9L);
        when(shopOrderService.countPlacedBetween(from30, toEnd, ShopOrder.STATUS_CANCELLED)).thenReturn(3L);
        when(shopOrderService.topDelivered(from30, toEnd, 5)).thenReturn(top);

        DashboardSummary res30 = service.summary(30);

        verify(shopOrderService).deliveredByDay(from30, toEnd);
        verify(shopOrderService).countPlacedBetween(from30, toEnd);
        verify(shopOrderService).countPlacedBetween(from30, toEnd, ShopOrder.STATUS_CANCELLED);
        verify(shopOrderService).topDelivered(from30, toEnd, 5);

        assertThat(res30.getDays()).isEqualTo(30);
        assertThat(res30.getFrom()).isEqualTo(LocalDate.of(2026, 11, 13));
        assertThat(res30.getTo()).isEqualTo(LocalDate.of(2026, 12, 12));
        assertThat(res30.getDaily()).hasSize(30);
        assertThat(res30.getDaily().get(0)).isEqualTo(new DashboardSummary.Day(LocalDate.of(2026, 11, 13), 3_000_000L, 2L));
        assertThat(res30.getDaily().get(18)).isEqualTo(new DashboardSummary.Day(LocalDate.of(2026, 12, 1), 4_500_000L, 1L));
        assertThat(res30.getDaily().get(29)).isEqualTo(new DashboardSummary.Day(LocalDate.of(2026, 12, 12), 0L, 0L));
        assertThat(res30.getRevenue()).isEqualTo(7_500_000L);
        assertThat(res30.getDeliveredOrders()).isEqualTo(3L);
        assertThat(res30.getDaily().stream().mapToLong(DashboardSummary.Day::getRevenue).sum()).isEqualTo(res30.getRevenue());
        assertThat(res30.getDaily().stream().mapToLong(DashboardSummary.Day::getDeliveredOrders).sum())
                .isEqualTo(res30.getDeliveredOrders());
    }

    @Test
    void tc21_daysKhongHopLe_400KhongGoiService() {
        for (int invalid : List.of(0, -7, 8, 31, 365)) {
            assertThatThrownBy(() -> service.summary(invalid))
                    .isInstanceOf(AppException.class)
                    .hasMessage("Invalid period.")
                    .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));
        }
        verifyNoInteractions(shopOrderService, productStockService);
    }

    @Test
    void tc22_homNayTheoGioVietNam_quaNuaDemUTC() {
        // 2026-12-31T17:30:00Z = 2027-01-01T00:30:00+07:00
        Clock newYearVn = Clock.fixed(Instant.parse("2026-12-31T17:30:00Z"), VN);
        DashboardService vnService = new DashboardService(shopOrderService, productStockService, newYearVn);
        when(shopOrderService.deliveredByDay(any(), any())).thenReturn(List.of());
        when(shopOrderService.statusCount(null)).thenReturn(Map.of(ShopOrder.STATUS_PLACED, 0L));
        when(shopOrderService.topDelivered(any(), any(), anyInt())).thenReturn(List.of());
        when(productStockService.lowStock(anyInt())).thenReturn(new DashboardSummary.LowStock(0L, 0L, List.of()));

        DashboardSummary res = vnService.summary(7);

        assertThat(res.getTo()).isEqualTo(LocalDate.of(2027, 1, 1));
        assertThat(res.getFrom()).isEqualTo(LocalDate.of(2026, 12, 26));
        assertThat(res.getDaily()).hasSize(7);
        assertThat(res.getDaily().get(0).getDate()).isEqualTo(LocalDate.of(2026, 12, 26));
        assertThat(res.getDaily().get(6).getDate()).isEqualTo(LocalDate.of(2027, 1, 1));
        verify(shopOrderService).deliveredByDay(
                LocalDateTime.of(2026, 12, 26, 0, 0),
                LocalDateTime.of(2027, 1, 2, 0, 0));
    }
}
