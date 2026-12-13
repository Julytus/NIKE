package vn.aeoc.authenticate.config.security.filter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import vn.aeoc.authenticate.config.security.principal.impl.SimplePrincipal;
import vn.aeoc.authenticate.service.auth.JWTService;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.entity.data.mysql.auth.User;

import jakarta.servlet.http.HttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Plan quan-ly-nguoi-dung §9 TC-16: filter chặn tài khoản bị khoá ở request kế tiếp (đường cần đăng nhập → 403
 * LOCK_ACCOUNT; đường công khai → đi tiếp như khách vãng lai), tài khoản hoạt động đi tiếp có principal.
 */
class JwtAuthenticationFilterTest {
    private static final String TOKEN = "token-test";
    private static final int USER_ID = 7;

    private final JWTService jwtService = mock(JWTService.class);
    private final UserService userService = mock(UserService.class);
    private final FilterChain chain = mock(FilterChain.class);
    private JwtAuthenticationFilter filter;

    @BeforeEach
    void setUp() {
        filter = new JwtAuthenticationFilter(jwtService, userService);
        SimplePrincipal principal = SimplePrincipal.builder().id(USER_ID).build();
        when(jwtService.isTokenExpired(TOKEN)).thenReturn(false);
        when(jwtService.extractPrincipal(eq(TOKEN), any())).thenReturn(principal);
    }

    private void stubActive(int active) {
        User user = new User();
        user.setId(USER_ID);
        user.setActive(active);
        when(userService.getUserById(USER_ID)).thenReturn(user);
    }

    private static MockHttpServletRequest request(String path) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
        request.addHeader("Authorization", "Bearer " + TOKEN);
        return request;
    }

    private HttpServletRequest passedRequest() throws Exception {
        ArgumentCaptor<ServletRequest> captor = ArgumentCaptor.forClass(ServletRequest.class);
        verify(chain).doFilter(captor.capture(), any());
        return (HttpServletRequest) captor.getValue();
    }

    @Test
    void tc16_khoaGoiDuongCanDangNhap403() throws Exception {
        stubActive(0);
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request("/account/me"), response, chain);

        assertThat(response.getStatus()).isEqualTo(403);
        assertThat(response.getContentAsString())
                .contains("\"errorCode\":\"LOCK_ACCOUNT\"")
                .contains("\"message\":\"This account has been locked\"");
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void tc16_khoaGoiDuongCongKhaiDiTiepKhongPrincipal() throws Exception {
        stubActive(0);
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request("/product/public/list"), response, chain);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(passedRequest().getUserPrincipal()).isNull();
    }

    @Test
    void tc16_hoatDongDiTiepCoPrincipal() throws Exception {
        stubActive(1);
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request("/account/me"), response, chain);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(passedRequest().getUserPrincipal()).isInstanceOf(SimplePrincipal.class);
    }
}
