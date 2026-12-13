package vn.aeoc.business.favorite.repository;

import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.jooq.impl.TableImpl;
import org.springframework.stereotype.Repository;
import vn.aeoc.base.repo.AbsMysqlRepository;
import vn.aeoc.base.util.SearchConditions;
import vn.aeoc.entity.data.mysql.favorite.Favorite;
import vn.entity.backend.tables.records.FavoriteRecord;

import java.time.LocalDateTime;

import static vn.entity.backend.tables.Favorite.FAVORITE;
import static vn.entity.backend.tables.UserApp.USER_APP;

/** Bảng {@code favorite} (plan yeu-thich §4): unique {@code (user_id, product_id)}, xoá cứng. */
@Repository
public class FavoriteRepository extends AbsMysqlRepository<FavoriteRecord, Favorite, Integer> {
    public FavoriteRepository(DSLContext dslContext) {
        super(dslContext);
    }

    @Override
    protected TableImpl<FavoriteRecord> getTable() {
        return FAVORITE;
    }

    public Favorite getByUserAndProduct(Integer userId, Integer productId) {
        return getOne(FAVORITE.USER_ID.eq(userId).and(FAVORITE.PRODUCT_ID.eq(productId)));
    }

    /**
     * Thêm nếu chưa có ({@code INSERT … ON DUPLICATE KEY IGNORE}): gọi lặp hay đồng thời vẫn chỉ ra một dòng và
     * {@code created_time} giữ lần đầu. Viết tay vì {@code AbsMysqlRepository} chưa có hàm insert-ignore.
     */
    public void insertIgnore(Integer userId, Integer productId, LocalDateTime now) {
        dslContext.insertInto(FAVORITE)
                .set(FAVORITE.USER_ID, userId)
                .set(FAVORITE.PRODUCT_ID, productId)
                .set(FAVORITE.CREATED_TIME, now)
                .onDuplicateKeyIgnore()
                .execute();
    }

    public void deleteByUserAndProduct(Integer userId, Integer productId) {
        delete(FAVORITE.USER_ID.eq(userId).and(FAVORITE.PRODUCT_ID.eq(productId)));
    }

    /** Đếm số lượt yêu thích của các tài khoản có email chứa {@code emailKeyword} (cho tóm tắt dữ liệu demo). */
    public long countByCustomerEmail(String emailKeyword) {
        return getCountWithCriteria(DSL.exists(DSL.selectOne()
                .from(USER_APP)
                .where(USER_APP.ID.eq(FAVORITE.USER_ID)
                        .and(SearchConditions.containsAny(emailKeyword, USER_APP.EMAIL)))));
    }

    /** Xoá toàn bộ — cho {@code test-support/reset} (xoá trước bảng sản phẩm). */
    public void deleteAll() {
        delete(DSL.trueCondition());
    }
}
