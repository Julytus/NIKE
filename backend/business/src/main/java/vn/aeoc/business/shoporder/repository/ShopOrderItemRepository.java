package vn.aeoc.business.shoporder.repository;

import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.impl.DSL;
import org.jooq.impl.TableImpl;
import org.springframework.stereotype.Repository;
import vn.aeoc.base.repo.AbsMysqlRepository;
import vn.aeoc.entity.data.mysql.dashboard.DashboardSummary;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrderItem;
import vn.entity.backend.tables.records.ShopOrderItemRecord;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static vn.entity.backend.tables.Product.PRODUCT;
import static vn.entity.backend.tables.ProductImage.PRODUCT_IMAGE;
import static vn.entity.backend.tables.ShopOrder.SHOP_ORDER;
import static vn.entity.backend.tables.ShopOrderItem.SHOP_ORDER_ITEM;

@Repository
public class ShopOrderItemRepository extends AbsMysqlRepository<ShopOrderItemRecord, ShopOrderItem, Integer> {
    public ShopOrderItemRepository(DSLContext dslContext) {
        super(dslContext);
    }

    @Override
    protected TableImpl<ShopOrderItemRecord> getTable() {
        return SHOP_ORDER_ITEM;
    }

    /** Dòng của đơn theo id tăng dần (= thứ tự dòng trong request lúc đặt). */
    public List<ShopOrderItem> listByOrder(Integer orderId) {
        return getListByCriteria(SHOP_ORDER_ITEM.ORDER_ID.eq(orderId), SHOP_ORDER_ITEM.ID.asc());
    }

    /** Dòng của nhiều đơn trong một truy vấn, nhóm theo {@code order_id} (plan don-cua-toi §5.1: không lặp N lần). */
    public Map<Integer, List<ShopOrderItem>> listByOrders(List<Integer> orderIds) {
        return dslContext.select(getFields())
                .from(SHOP_ORDER_ITEM)
                .where(SHOP_ORDER_ITEM.ORDER_ID.in(orderIds))
                .orderBy(SHOP_ORDER_ITEM.ID.asc())
                .fetchGroups(SHOP_ORDER_ITEM.ORDER_ID, ShopOrderItem.class);
    }

    public void insertAll(List<ShopOrderItem> items) {
        insertBatchReturning(items);
    }

    /**
     * Top sản phẩm bán chạy của các đơn {@code DELIVERED} có {@code delivered_time} trong {@code [from, to)}
     * (plan dashboard-giay §5.1). Bỏ dòng {@code product_id} NULL; tên và ảnh số 1 lấy theo sản phẩm hiện tại;
     * doanh thu là Σ {@code line_total} (không gồm phí giao).
     */
    public List<DashboardSummary.TopProduct> topDelivered(LocalDateTime from, LocalDateTime to, int limit) {
        Field<BigDecimal> quantity = DSL.sum(SHOP_ORDER_ITEM.QUANTITY).as("quantity");
        Field<BigDecimal> revenue = DSL.sum(SHOP_ORDER_ITEM.LINE_TOTAL).as("revenue");
        Field<String> imageUrl = DSL.field(DSL.select(PRODUCT_IMAGE.URL)
                .from(PRODUCT_IMAGE)
                .where(PRODUCT_IMAGE.PRODUCT_ID.eq(PRODUCT.ID).and(PRODUCT_IMAGE.SORT_ORDER.eq((byte) 1)))
                .limit(1)).as("image_url");
        return dslContext.select(
                        PRODUCT.ID,
                        PRODUCT.NAME,
                        imageUrl,
                        quantity,
                        revenue)
                .from(SHOP_ORDER_ITEM)
                .join(SHOP_ORDER).on(SHOP_ORDER.ID.eq(SHOP_ORDER_ITEM.ORDER_ID))
                .join(PRODUCT).on(PRODUCT.ID.eq(SHOP_ORDER_ITEM.PRODUCT_ID))
                .where(SHOP_ORDER.STATUS.eq(ShopOrder.STATUS_DELIVERED)
                        .and(SHOP_ORDER.DELIVERED_TIME.ge(from))
                        .and(SHOP_ORDER.DELIVERED_TIME.lt(to)))
                .groupBy(PRODUCT.ID, PRODUCT.NAME)
                .orderBy(quantity.desc(), revenue.desc(), PRODUCT.ID.asc())
                .limit(limit)
                .fetch(r -> new DashboardSummary.TopProduct(
                        r.get(PRODUCT.ID),
                        r.get(PRODUCT.NAME),
                        r.get(imageUrl),
                        r.get(quantity) == null ? 0L : r.get(quantity).longValue(),
                        r.get(revenue) == null ? 0L : r.get(revenue).longValue()));
    }

    public void deleteAll() {
        delete(DSL.trueCondition());
    }
}
