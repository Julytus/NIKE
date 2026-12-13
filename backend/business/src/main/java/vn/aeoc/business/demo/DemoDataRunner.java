package vn.aeoc.business.demo;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Tự nạp dữ liệu demo khi khởi động sau {@code ShoeSeedRunner} ({@code @Order(1)}) nếu
 * {@code app.demo-data.enabled=true} và bảng {@code shop_order} chưa có đơn nào (plan du-lieu-demo §3 bước 1).
 * Mọi lỗi khi nạp chỉ ghi log {@code ERROR} kèm stack trace, không làm dừng ứng dụng.
 */
@Slf4j
@Component
@Order(2)
public class DemoDataRunner implements ApplicationRunner {
    private final DemoDataService demoDataService;
    private final boolean enabled;

    public DemoDataRunner(DemoDataService demoDataService,
                          @Value("${app.demo-data.enabled:false}") boolean enabled) {
        this.demoDataService = demoDataService;
        this.enabled = enabled;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!enabled) {
            return;
        }
        try {
            if (demoDataService.hasOrders()) {
                log.info("Demo data: skipped (orders exist)");
                return;
            }
            DemoSummary summary = demoDataService.seed();
            log.info("Demo data: {} customers, {} orders, {} favorites",
                    summary.customers(), summary.orders(), summary.favorites());
        } catch (Exception e) {
            log.error("Demo data: failed to seed", e);
        }
    }
}
