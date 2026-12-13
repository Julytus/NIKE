package vn.aeoc.business.shoporder.repository;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Table;
import org.jooq.UpdateSetMoreStep;
import org.jooq.impl.DSL;
import org.jooq.impl.SQLDataType;
import org.jooq.impl.TableImpl;
import org.springframework.stereotype.Repository;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.repo.AbsMysqlRepository;
import vn.aeoc.base.util.SearchConditions;
import vn.aeoc.entity.data.mysql.dashboard.DashboardSummary;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;
import vn.entity.backend.tables.records.ShopOrderRecord;

import java.math.BigDecimal;
import java.time.LocalDate;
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
            condition = condition.and(
                    SearchConditions.containsAny(keyword, SHOP_ORDER.CODE, SHOP_ORDER.RECEIVER_NAME, SHOP_ORDER.PHONE)
                            .or(DSL.exists(DSL.selectOne()
                                    .from(USER_APP)
                                    .where(USER_APP.ID.eq(SHOP_ORDER.USER_ID)
                                            .and(SearchConditions.containsAny(keyword, USER_APP.EMAIL))))));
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

    /* ---------- Dashboard (plan dashboard-giay §5, §7.2) ---------- */

    /**
     * Doanh thu và số đơn đã giao theo từng ngày trong khoảng {@code [from, to)}.
     * Đơn {@code DELIVERED} có {@code delivered_time} NULL tự bị loại bởi phép so sánh thời gian (E4).
     */
    public List<DashboardSummary.Day> deliveredByDay(LocalDateTime from, LocalDateTime to) {
        Field<LocalDate> day = DSL.field("DATE({0})", SQLDataType.LOCALDATE, SHOP_ORDER.DELIVERED_TIME);
        Field<BigDecimal> revenue = DSL.sum(SHOP_ORDER.TOTAL).as("revenue");
        Field<Integer> orders = DSL.count().as("delivered_orders");
        return dslContext.select(day, revenue, orders)
                .from(SHOP_ORDER)
                .where(SHOP_ORDER.STATUS.eq(ShopOrder.STATUS_DELIVERED)
                        .and(SHOP_ORDER.DELIVERED_TIME.ge(from))
                        .and(SHOP_ORDER.DELIVERED_TIME.lt(to)))
                .groupBy(day)
                .orderBy(day.asc())
                .fetch(r -> new DashboardSummary.Day(
                        r.get(day),
                        r.get(revenue) == null ? 0L : r.get(revenue).longValue(),
                        r.get(orders, Long.class)));
    }

    /**
     * Số đơn đặt trong khoảng {@code [from, to)} theo {@code created_time}, mọi trạng thái; bỏ đơn payOS chưa từng
     * thanh toán (plan thanh-toan-payos §5.5).
     */
    public long countPlacedBetween(LocalDateTime from, LocalDateTime to) {
        return getCountWithCriteria(SHOP_ORDER.CREATED_TIME.ge(from)
                .and(SHOP_ORDER.CREATED_TIME.lt(to))
                .and(notUnpaidPayos()));
    }

    /**
     * Số đơn đặt trong khoảng {@code [from, to)} theo {@code created_time} đang ở trạng thái {@code status}; bỏ đơn payOS
     * chưa từng thanh toán (vd huỷ vì quá hạn).
     */
    public long countPlacedBetween(LocalDateTime from, LocalDateTime to, String status) {
        return getCountWithCriteria(SHOP_ORDER.CREATED_TIME.ge(from)
                .and(SHOP_ORDER.CREATED_TIME.lt(to))
                .and(SHOP_ORDER.STATUS.eq(status))
                .and(notUnpaidPayos()));
    }

    /** Không phải đơn payOS chưa từng trả ({@code payment_method = 'PAYOS' AND paid_time IS NULL}). */
    private static Condition notUnpaidPayos() {
        return DSL.not(SHOP_ORDER.PAYMENT_METHOD.eq(ShopOrder.PAYMENT_PAYOS).and(SHOP_ORDER.PAID_TIME.isNull()));
    }

    /* ---------- Thanh toán payOS (plan thanh-toan-payos §7.2) ---------- */

    public ShopOrder getByPayosOrderCode(long payosOrderCode) {
        return getOne(SHOP_ORDER.PAYOS_ORDER_CODE.eq(payosOrderCode));
    }

    /** Ghi thông tin link sau khi cổng tạo xong (trong transaction tạo đơn). */
    public void updatePayment(Integer id, long payosOrderCode, String paymentUrl, LocalDateTime expiresAt) {
        ShopOrder payment = new ShopOrder();
        payment.setPayosOrderCode(payosOrderCode);
        payment.setPaymentUrl(paymentUrl);
        payment.setPaymentExpiresAt(expiresAt);
        updateByCondition(SHOP_ORDER.ID.eq(id), payment,
                SHOP_ORDER.PAYOS_ORDER_CODE, SHOP_ORDER.PAYMENT_URL, SHOP_ORDER.PAYMENT_EXPIRES_AT);
    }

    /**
     * Ghi nhận đã trả: {@code PENDING_PAYMENT → PLACED} chỉ khi còn chờ (UPDATE có điều kiện — webhook lặp, nhiều webhook
     * cùng lúc, webhook đua job: đúng một bên đổi được).
     * @return số dòng đổi (0 hoặc 1)
     */
    public int markPaid(Integer id, LocalDateTime now, String paymentRef) {
        ShopOrder paid = new ShopOrder();
        paid.setStatus(ShopOrder.STATUS_PLACED);
        paid.setPaidTime(now);
        paid.setPaymentRef(paymentRef);
        paid.setUpdatedTime(now);
        return updateByCondition(
                SHOP_ORDER.ID.eq(id).and(SHOP_ORDER.STATUS.eq(ShopOrder.STATUS_PENDING_PAYMENT)), paid,
                SHOP_ORDER.STATUS, SHOP_ORDER.PAID_TIME, SHOP_ORDER.PAYMENT_REF, SHOP_ORDER.UPDATED_TIME);
    }

    /** Đơn còn chờ trả đã quá hạn, hạn sớm nhất trước (index {@code idx_shop_order_pay_expiry}). */
    public List<ShopOrder> listOverdue(LocalDateTime now) {
        return getListByCriteria(SHOP_ORDER.STATUS.eq(ShopOrder.STATUS_PENDING_PAYMENT)
                        .and(SHOP_ORDER.PAYMENT_EXPIRES_AT.lt(now)),
                SHOP_ORDER.PAYMENT_EXPIRES_AT.asc());
    }

    /** test-support/payment-expire: đặt thẳng hạn thanh toán. */
    public void expirePayment(Integer id, LocalDateTime at) {
        updateFieldByCondition(SHOP_ORDER.ID.eq(id), SHOP_ORDER.PAYMENT_EXPIRES_AT, at);
    }

    /**
     * Đặt thẳng {@code created_time} / {@code delivered_time} cho test-support (plan dashboard-giay §5.2).
     * Chỉ SET cột khác null; không đụng {@code status}, {@code updated_time}, {@code code}.
     */
    public void updateTimes(Integer id, LocalDateTime createdTime, LocalDateTime deliveredTime) {
        if (createdTime == null && deliveredTime == null) {
            return;
        }
        UpdateSetMoreStep<ShopOrderRecord> step = null;
        if (createdTime != null) {
            step = dslContext.update(SHOP_ORDER).set(SHOP_ORDER.CREATED_TIME, createdTime);
        }
        if (deliveredTime != null) {
            step = step == null
                    ? dslContext.update(SHOP_ORDER).set(SHOP_ORDER.DELIVERED_TIME, deliveredTime)
                    : step.set(SHOP_ORDER.DELIVERED_TIME, deliveredTime);
        }
        step.where(SHOP_ORDER.ID.eq(id)).execute();
    }

    public void updateCode(Integer id, String code) {
        updateFieldByCondition(SHOP_ORDER.ID.eq(id), SHOP_ORDER.CODE, code);
    }

    /* ---------- Dữ liệu demo (plan du-lieu-demo §3, §5.2, §5.3) ---------- */

    public boolean existsAny() {
        return exists(DSL.trueCondition());
    }

    /** Ghi cả {@code code} và {@code payment_ref} sau khi chèn đơn demo PAYOS. */
    public void updateCodeAndPaymentRef(Integer id, String code, String paymentRef) {
        ShopOrder patch = new ShopOrder();
        patch.setCode(code);
        patch.setPaymentRef(paymentRef);
        updateByCondition(SHOP_ORDER.ID.eq(id), patch, SHOP_ORDER.CODE, SHOP_ORDER.PAYMENT_REF);
    }

    private static Condition byCustomerEmail(String emailKeyword) {
        return DSL.exists(DSL.selectOne()
                .from(USER_APP)
                .where(USER_APP.ID.eq(SHOP_ORDER.USER_ID)
                        .and(SearchConditions.containsAny(emailKeyword, USER_APP.EMAIL))));
    }

    /** Số đơn theo trạng thái của các khách có email chứa {@code emailKeyword}. */
    public Map<String, Long> countByStatusForCustomerEmail(String emailKeyword) {
        Field<Integer> total = DSL.count().as("total");
        return dslContext.select(SHOP_ORDER.STATUS, total)
                .from(SHOP_ORDER)
                .where(byCustomerEmail(emailKeyword))
                .groupBy(SHOP_ORDER.STATUS)
                .fetchMap(SHOP_ORDER.STATUS, r -> r.get(total, Long.class));
    }

    /** Tổng {@code total} các đơn {@code DELIVERED} của các khách có email chứa {@code emailKeyword}. */
    public long sumDeliveredTotalForCustomerEmail(String emailKeyword) {
        BigDecimal sum = dslContext.select(DSL.sum(SHOP_ORDER.TOTAL))
                .from(SHOP_ORDER)
                .where(byCustomerEmail(emailKeyword).and(SHOP_ORDER.STATUS.eq(ShopOrder.STATUS_DELIVERED)))
                .fetchOne(0, BigDecimal.class);
        return sum == null ? 0L : sum.longValue();
    }

    public void deleteAll() {
        delete(DSL.trueCondition());
    }

    private static Condition byUser(Integer userId) {
        return SHOP_ORDER.USER_ID.eq(userId);
    }
}
