package vn.aeoc.business.favorite.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.business.favorite.repository.FavoriteRepository;
import vn.aeoc.business.product.service.ProductCatalogService;
import vn.aeoc.entity.data.mysql.favorite.Favorite;
import vn.aeoc.entity.data.mysql.product.Product;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Plan yeu-thich §9: TC-15 (add), TC-16 (remove, myList). */
class FavoriteServiceTest {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 1, 10, 30, 15);
    private static final int USER_ID = 40;
    private static final int PRODUCT_ID = 1;

    private FavoriteRepository repository;
    private ProductCatalogService catalogService;
    private FavoriteService service;

    @BeforeEach
    void setUp() {
        repository = mock(FavoriteRepository.class);
        catalogService = mock(ProductCatalogService.class);
        Clock clock = Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE);
        service = new FavoriteService(repository, new QueryExecutor(Runnable::run), catalogService, clock);
    }

    private static Favorite row(int id, LocalDateTime createdTime) {
        Favorite favorite = new Favorite();
        favorite.setId(id);
        favorite.setUserId(USER_ID);
        favorite.setProductId(PRODUCT_ID);
        favorite.setCreatedTime(createdTime);
        return favorite;
    }

    @Test
    void add_khongPhaiGiayDangBan_404VaKhongGhi() {
        when(catalogService.isPublished(999999)).thenReturn(false);

        assertThatThrownBy(() -> service.add(USER_ID, 999999))
                .isInstanceOf(AppException.class)
                .hasMessage("Product not found");
        assertThatThrownBy(() -> service.add(USER_ID, null))
                .isInstanceOf(AppException.class)
                .hasMessage("Product not found");

        verify(repository, never()).insertIgnore(anyInt(), anyInt(), any());
        verify(repository, never()).getByUserAndProduct(anyInt(), anyInt());
    }

    @Test
    void add_giayDangBan_ghiVoiUserTuThamSoVaGioHienTai() {
        Favorite saved = row(7, NOW);
        when(catalogService.isPublished(PRODUCT_ID)).thenReturn(true);
        when(repository.getByUserAndProduct(USER_ID, PRODUCT_ID)).thenReturn(saved);

        Favorite result = service.add(USER_ID, PRODUCT_ID);

        verify(repository).insertIgnore(USER_ID, PRODUCT_ID, NOW);
        assertThat(result).isSameAs(saved);
    }

    @Test
    void add_daThich_traDongCuGiuNguyenCreatedTime() {
        LocalDateTime first = LocalDateTime.of(2026, 11, 20, 8, 0, 0);
        Favorite old = row(3, first);
        when(catalogService.isPublished(PRODUCT_ID)).thenReturn(true);
        when(repository.getByUserAndProduct(USER_ID, PRODUCT_ID)).thenReturn(old);

        Favorite result = service.add(USER_ID, PRODUCT_ID);

        // insertIgnore bỏ qua dòng trùng ở DB; service trả đúng dòng cũ
        assertThat(result.getId()).isEqualTo(3);
        assertThat(result.getCreatedTime()).isEqualTo(first);
    }

    @Test
    void remove_khongCoDong_vanTraTrueVaXoaDungUserVaSanPham() {
        assertThat(service.remove(USER_ID, 999999)).isTrue();

        verify(repository).deleteByUserAndProduct(USER_ID, 999999);
    }

    @Test
    void myList_traNguyenKetQuaCuaProductTheoUser() {
        Product card = new Product();
        card.setId(PRODUCT_ID);
        card.setFavoritedTime(NOW);
        when(catalogService.favoriteCards(USER_ID)).thenReturn(List.of(card));

        assertThat(service.myList(USER_ID)).containsExactly(card);
        verify(catalogService).favoriteCards(USER_ID);
    }

    @Test
    void deleteAll_goiRepository() {
        service.deleteAll();

        verify(repository).deleteAll();
    }
}
