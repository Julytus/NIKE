package vn.aeoc.business.shoporder.repository;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.jooq.impl.TableImpl;
import org.springframework.stereotype.Repository;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.repo.AbsMysqlRepository;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;
import vn.entity.backend.tables.records.ShopOrderRecord;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

import static vn.entity.backend.tables.ShopOrder.SHOP_ORDER;

@Repository
public class ShopOrderRepository extends AbsMysqlRepository<ShopOrderRecord, ShopOrder, Integer> {
    public ShopOrderRepository(DSLContext dslContext) {
        super(dslContext);
    }

    @Override
    protected TableImpl<ShopOrderRecord> getTable() {
        return SHOP_ORDER;
    }

    public ShopOrder getByCode(String code) {
        return getOne(SHOP_ORDER.CODE.eq(code));
    }

    /** Đơn của một người, mới nhất trước (plan don-cua-toi §5.1); dùng index (user_id, created_time). */
    public List<ShopOrder> listByUser(Integer userId, Pageable pageable) {
        return getListByCriteriaWithJoin(getFields(), SHOP_ORDER, byUser(userId),
                List.of(SHOP_ORDER.CREATED_TIME.desc(), SHOP_ORDER.ID.desc()), pageable);
    }

    public Long countByUser(Integer userId) {
        return getCountWithCriteria(byUser(userId));
    }

    /**
     * Chuyển đơn sang CANCELLED chỉ khi đang ở một trong {@code from} (UPDATE có điều kiện: hai request huỷ đồng thời
     * thì chỉ một câu UPDATE đổi được dòng). Ghi {@code cancelled_time} = {@code updated_time} = {@code now}.
     * @return số dòng đổi (0 hoặc 1)
     */
    public int cancelIfStatus(Integer id, Collection<String> from, LocalDateTime now) {
        return dslContext.update(SHOP_ORDER)
                .set(SHOP_ORDER.STATUS, ShopOrder.STATUS_CANCELLED)
                .set(SHOP_ORDER.CANCELLED_TIME, now)
                .set(SHOP_ORDER.UPDATED_TIME, now)
                .where(SHOP_ORDER.ID.eq(id).and(SHOP_ORDER.STATUS.in(from)))
                .execute();
    }

    /** Trạng thái hiện tại đọc có khoá (thấy bản đã commit mới nhất, không phải snapshot đầu transaction). */
    public String lockStatus(Integer id) {
        return dslContext.select(SHOP_ORDER.STATUS)
                .from(SHOP_ORDER)
                .where(SHOP_ORDER.ID.eq(id))
                .forUpdate()
                .fetchOne(SHOP_ORDER.STATUS);
    }

    /** Đặt thẳng trạng thái (test-support), không đụng {@code cancelled_time}. */
    public void updateStatus(Integer id, String status, LocalDateTime now) {
        dslContext.update(SHOP_ORDER)
                .set(SHOP_ORDER.STATUS, status)
                .set(SHOP_ORDER.UPDATED_TIME, now)
                .where(SHOP_ORDER.ID.eq(id))
                .execute();
    }

    public void updateCode(Integer id, String code) {
        updateFieldByCondition(SHOP_ORDER.ID.eq(id), SHOP_ORDER.CODE, code);
    }

    public void deleteAll() {
        delete(DSL.trueCondition());
    }

    private static Condition byUser(Integer userId) {
        return SHOP_ORDER.USER_ID.eq(userId);
    }
}
