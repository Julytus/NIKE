package vn.aeoc.business.demo;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.DefaultApplicationArguments;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Plan du-lieu-demo §9: TC-11 — kiểm tra {@link DemoDataRunner} với 4 tình huống khởi động.
 */
@ExtendWith(MockitoExtension.class)
class DemoDataRunnerTest {
    @Mock
    private DemoDataService demoDataService;

    private final DefaultApplicationArguments args = new DefaultApplicationArguments();

    @Test
    void tc11_disabled_khongGoiNap() {
        DemoDataRunner runner = new DemoDataRunner(demoDataService, false);

        runner.run(args);

        verifyNoInteractions(demoDataService);
    }

    @Test
    void tc11_enabledVaDaCoDon_boQua() {
        when(demoDataService.hasOrders()).thenReturn(true);
        DemoDataRunner runner = new DemoDataRunner(demoDataService, true);

        runner.run(args);

        verify(demoDataService).hasOrders();
        verify(demoDataService, never()).seed();
    }

    @Test
    void tc11_enabledVaChuaCoDon_goiNapMotLan() {
        when(demoDataService.hasOrders()).thenReturn(false);
        when(demoDataService.seed()).thenReturn(new DemoSummary(
                36, 2, 180, Map.of("DELIVERED", 140L), 115, 500_000_000L, "2026-12-13T15:30:00"));
        DemoDataRunner runner = new DemoDataRunner(demoDataService, true);

        runner.run(args);

        verify(demoDataService).hasOrders();
        verify(demoDataService).seed();
    }

    @Test
    void tc11_serviceNemLoi_khongLamDungApp() {
        when(demoDataService.hasOrders()).thenReturn(false);
        when(demoDataService.seed()).thenThrow(new IllegalStateException("DB error"));
        DemoDataRunner runner = new DemoDataRunner(demoDataService, true);

        assertThatCode(() -> runner.run(args)).doesNotThrowAnyException();

        verify(demoDataService).seed();
    }
}
