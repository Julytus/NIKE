package vn.aeoc.business.favorite.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.service.BaseService;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.business.favorite.repository.FavoriteRepository;
import vn.aeoc.business.product.service.ProductCatalogService;
import vn.aeoc.entity.data.mysql.favorite.Favorite;
import vn.aeoc.entity.data.mysql.product.Product;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Giày yêu thích của khách đã đăng nhập (plan yeu-thich §5): {@code user_id} luôn lấy từ token (controller truyền
 * vào), thêm / bỏ đều không lỗi khi gọi lặp, danh sách chỉ gồm giày đang bán (PUBLISHED).
 */
@Service
public class FavoriteService extends BaseService<FavoriteRepository, Favorite, Integer> {
    public static final String PRODUCT_NOT_FOUND = "Product not found";

    private static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final ProductCatalogService catalogService;
    private final Clock clock;

    @Autowired
    public FavoriteService(FavoriteRepository repository, QueryExecutor queryExecutor,
                           ProductCatalogService catalogService) {
        this(repository, queryExecutor, catalogService, Clock.system(DEFAULT_ZONE));
    }

    /** Cho unit test truyền {@link Clock} cố định. */
    public FavoriteService(FavoriteRepository repository, QueryExecutor queryExecutor,
                           ProductCatalogService catalogService, Clock clock) {
        super(repository, queryExecutor);
        this.catalogService = catalogService;
        this.clock = clock;
    }

    /**
     * Thích giày {@code productId}. Không có / không PUBLISHED → 404 "Product not found", không ghi. Đã thích thì
     * trả dòng cũ (giữ {@code id} và {@code createdTime}).
     */
    public Favorite add(Integer userId, Integer productId) {
        if (!catalogService.isPublished(productId)) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, PRODUCT_NOT_FOUND);
        }
        repository.insertIgnore(userId, productId, LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS));
        return repository.getByUserAndProduct(userId, productId);
    }

    /** Bỏ thích; chưa có dòng (hoặc {@code productId} không tồn tại) vẫn thành công. */
    public Boolean remove(Integer userId, Integer productId) {
        repository.deleteByUserAndProduct(userId, productId);
        return true;
    }

    /** Giày đang bán đã thích, mới thích trước (thẻ + {@code favoritedTime}). */
    public List<Product> myList(Integer userId) {
        return catalogService.favoriteCards(userId);
    }

    /** Nhập sẵn một lượt yêu thích với mốc thời gian cho trước (dữ liệu demo, plan du-lieu-demo §7). */
    public void importFavorite(Integer userId, Integer productId, LocalDateTime createdTime) {
        repository.insertIgnore(userId, productId, createdTime);
    }

    /** Đếm số lượt yêu thích của các tài khoản có email chứa {@code emailKeyword}. */
    public long countByCustomerEmail(String emailKeyword) {
        return repository.countByCustomerEmail(emailKeyword);
    }

    /** Xoá mọi yêu thích — cho {@code test-support/reset} (xoá trước bảng sản phẩm). */
    public void deleteAll() {
        repository.deleteAll();
    }
}
