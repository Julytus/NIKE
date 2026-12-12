package vn.aeoc.business.shoporder.repository;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Table;
import org.jooq.UpdateSetMoreStep;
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
import java.util.Map;

import static vn.entity.backend.tables.ShopOrder.SHOP_ORDER;
import static vn.entity.backend.tables.UserApp.USER_APP;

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

    /* ---------- Quản trị đơn hàng (plan quan-ly-don-hang §5, §7.2) ---------- */

    /**
     * Điều kiện lọc quản trị — chỉ tham chiếu {@code SHOP_ORDER}; lọc theo email tài khoản qua {@code DSL.exists}.
     * {@code status} khác null/rỗng thì so bằng (giá trị lạ → 0 dòng, không báo lỗi).
     */
    public Condition adminCondition(String keyword, String status) {
        Condition condition = DSL.noCondition();
        if (keyword != null && !keyword.isBlank()) {
            String like = "%" + keyword.trim() + "%";
            condition = condition.and(
                    SHOP_ORDER.CODE.likeIgnoreCase(like)
                            .or(SHOP_ORDER.RECEIVER_NAME.likeIgnoreCase(like))
                            .or(SHOP_ORDER.PHONE.likeIgnoreCase(like))
                            .or(DSL.exists(DSL.selectOne()
                                    .from(USER_APP)
                                    .where(USER_APP.ID.eq(SHOP_ORDER.USER_ID)
                                            .and(USER_APP.EMAIL.likeIgnoreCase(like))))));
        }
        if (status != null && !status.isBlank()) {
            condition = condition.and(SHOP_ORDER.STATUS.eq(status.trim()));
        }
        return condition;
    }

    private List<Field<?>> adminFields() {
        return mergeFields(USER_APP.NAME.as("customer_name"), USER_APP.EMAIL.as("customer_email"));
    }

    private static Table<?> adminJoined() {
        return SHOP_ORDER.join(USER_APP).on(USER_APP.ID.eq(SHOP_ORDER.USER_ID));
    }

    public List<ShopOrder> adminList(String keyword, String status, Pageable pageable) {
        return getListByCriteriaWithJoin(adminFields(), adminJoined(), adminCondition(keyword, status),
                List.of(SHOP_ORDER.CREATED_TIME.desc(), SHOP_ORDER.ID.desc()), pageable);
    }

    public Long adminCount(String keyword, String status) {
        return getCountWithCriteria(adminCondition(keyword, status));
    }

    /** Một câu {@code SELECT status, COUNT(*) ... GROUP BY status} với cùng điều kiện {@code keyword}. */
    public Map<String, Long> countByStatus(String keyword) {
        Field<Integer> total = DSL.count().as("total");
        return dslContext.select(SHOP_ORDER.STATUS, total)
                .from(SHOP_ORDER)
                .where(adminCondition(keyword, null))
                .groupBy(SHOP_ORDER.STATUS)
                .fetchMap(SHOP_ORDER.STATUS, r -> r.get(total, Long.class));
    }

    public ShopOrder adminGetByCode(String code) {
        return getOneByCriteriaWithJoin(adminFields(), adminJoined(), SHOP_ORDER.CODE.eq(code));
    }

    /**
     * Chuyển trạng thái đơn sang {@code to} chỉ khi đang ở một trong {@code from} (UPDATE có điều kiện chống đổi
     * đồng thời). Ghi {@code updated_time = now} và cột mốc tương ứng với {@code to}.
     * @return số dòng đổi (0 hoặc 1)
     */
    public int changeStatusIf(Integer id, Collection<String> from, String to, LocalDateTime now, String cancelledBy) {
        UpdateSetMoreStep<ShopOrderRecord> step = dslContext.update(SHOP_ORDER)
                .set(SHOP_ORDER.STATUS, to)
                .set(SHOP_ORDER.UPDATED_TIME, now);
        switch (to) {
            case ShopOrder.STATUS_CONFIRMED -> step = step.set(SHOP_ORDER.CONFIRMED_TIME, now);
            case ShopOrder.STATUS_SHIPPING -> step = step.set(SHOP_ORDER.SHIPPED_TIME, now);
            case ShopOrder.STATUS_DELIVERED -> step = step.set(SHOP_ORDER.DELIVERED_TIME, now);
            case ShopOrder.STATUS_CANCELLED -> step = step.set(SHOP_ORDER.CANCELLED_TIME, now)
                    .set(SHOP_ORDER.CANCELLED_BY, cancelledBy);
            default -> { }
        }
        return step.where(SHOP_ORDER.ID.eq(id).and(SHOP_ORDER.STATUS.in(from))).execute();
    }

    /** Trạng thái hiện tại đọc có khoá (thấy bản đã commit mới nhất, không phải snapshot đầu transaction). */
    public String lockStatus(Integer id) {
        return dslContext.select(SHOP_ORDER.STATUS)
                .from(SHOP_ORDER)
                .where(SHOP_ORDER.ID.eq(id))
                .forUpdate()
                .fetchOne(SHOP_ORDER.STATUS);
    }

    /** Đặt thẳng trạng thái (test-support), không đụng các cột mốc thời gian hay {@code cancelled_by}. */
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
