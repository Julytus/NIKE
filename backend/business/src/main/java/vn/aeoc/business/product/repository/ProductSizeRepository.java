package vn.aeoc.business.product.repository;

import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Record2;
import org.jooq.impl.DSL;
import org.jooq.impl.TableImpl;
import org.springframework.stereotype.Repository;
import vn.aeoc.base.repo.AbsMysqlRepository;
import vn.aeoc.entity.data.mysql.cart.CartLine;
import vn.aeoc.entity.data.mysql.dashboard.DashboardSummary;
import vn.aeoc.entity.data.mysql.product.ProductSize;
import vn.entity.backend.tables.records.ProductSizeRecord;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Map;

import static vn.entity.backend.tables.Product.PRODUCT;
import static vn.entity.backend.tables.ProductImage.PRODUCT_IMAGE;
import static vn.entity.backend.tables.ProductSize.PRODUCT_SIZE;

@Repository
public class ProductSizeRepository extends AbsMysqlRepository<ProductSizeRecord, ProductSize, Integer> {
    public ProductSizeRepository(DSLContext dslContext) {
        super(dslContext);
    }

    @Override
    protected TableImpl<ProductSizeRecord> getTable() {
        return PRODUCT_SIZE;
    }

    public long countAll() {
        return getCountWithCriteria(DSL.trueCondition());
    }

    public long countOutOfStock() {
        return getCountWithCriteria(PRODUCT_SIZE.STOCK.eq(0));
    }

    public long totalStock() {
        BigDecimal sum = dslContext.select(DSL.sum(PRODUCT_SIZE.STOCK)).from(PRODUCT_SIZE).fetchOne(0, BigDecimal.class);
        return sum == null ? 0 : sum.longValue();
    }

    /** Size của sản phẩm theo size_value tăng dần. */
    public List<ProductSize> listByProduct(Integer productId) {
        return getListByCriteria(PRODUCT_SIZE.PRODUCT_ID.eq(productId), PRODUCT_SIZE.SIZE_VALUE.asc());
    }

    /** Size của nhiều sản phẩm trong một truy vấn, nhóm theo {@code product_id} theo {@code size_value} tăng dần. */
    public Map<Integer, List<ProductSize>> listByProducts(Collection<Integer> productIds) {
        if (productIds == null || productIds.isEmpty()) {
            return Map.of();
        }
        return dslContext.select(getFields())
                .from(PRODUCT_SIZE)
                .where(PRODUCT_SIZE.PRODUCT_ID.in(productIds))
                .orderBy(PRODUCT_SIZE.SIZE_VALUE.asc(), PRODUCT_SIZE.ID.asc())
                .fetchGroups(PRODUCT_SIZE.PRODUCT_ID, ProductSize.class);
    }

    /**
     * Dòng giỏ hàng (plan gio-hang §7.2 bước 2): một truy vấn {@code product_size ⨝ product} + ảnh số 1,
     * lọc theo size id. Size không tồn tại thì không có dòng; mọi trạng thái sản phẩm đều trả (service xét).
     */
    public List<CartLine> listCartRows(Collection<Integer> sizeIds) {
        if (sizeIds.isEmpty()) {
            return List.of();
        }
        Field<String> imageUrl = DSL.field(DSL.select(PRODUCT_IMAGE.URL)
                .from(PRODUCT_IMAGE)
                .where(PRODUCT_IMAGE.PRODUCT_ID.eq(PRODUCT.ID).and(PRODUCT_IMAGE.SORT_ORDER.eq((byte) 1)))
                .limit(1));
        return dslContext.select(
                        PRODUCT_SIZE.ID.as("size_id"),
                        PRODUCT_SIZE.STOCK.as("stock"),
                        PRODUCT_SIZE.SIZE_LABEL.as("size_label"),
                        PRODUCT.ID.as("product_id"),
                        PRODUCT.SLUG.as("slug"),
                        PRODUCT.NAME.as("name"),
                        PRODUCT.SUBTITLE.as("subtitle"),
                        PRODUCT.PRICE.as("price"),
                        PRODUCT.SALE_PRICE.as("sale_price"),
                        imageUrl.as("image_url"),
                        PRODUCT.STATUS.as("product_status"))
                .from(PRODUCT_SIZE)
                .join(PRODUCT).on(PRODUCT.ID.eq(PRODUCT_SIZE.PRODUCT_ID))
                .where(PRODUCT_SIZE.ID.in(sizeIds))
                .fetchInto(CartLine.class);
    }

    /**
     * Trừ kho có điều kiện (plan dat-hang §5.3 bước 7): chỉ trừ khi còn đủ, nên hai đơn tranh đôi cuối thì một
     * đơn nhận 0 dòng và tồn kho không bao giờ âm. Trả số dòng được cập nhật (0 hoặc 1).
     */
    public int decreaseStock(Integer sizeId, int quantity) {
        return dslContext.update(PRODUCT_SIZE)
                .set(PRODUCT_SIZE.STOCK, PRODUCT_SIZE.STOCK.minus(quantity))
                .where(PRODUCT_SIZE.ID.eq(sizeId).and(PRODUCT_SIZE.STOCK.ge(quantity)))
                .execute();
    }

    /** Cộng trả {@code quantity} đôi (huỷ đơn, plan don-cua-toi §4). Size không còn → 0 dòng. */
    public int increaseStock(Integer sizeId, int quantity) {
        return dslContext.update(PRODUCT_SIZE)
                .set(PRODUCT_SIZE.STOCK, PRODUCT_SIZE.STOCK.plus(quantity))
                .where(PRODUCT_SIZE.ID.eq(sizeId))
                .execute();
    }

    public void updateStock(Integer sizeId, Integer stock) {
        updateFieldByCondition(PRODUCT_SIZE.ID.eq(sizeId), PRODUCT_SIZE.STOCK, stock);
    }

    /**
     * Tồn kho thấp trên mọi sản phẩm {@code PUBLISHED} (plan dashboard-giay §5.1):
     * (1) đếm tổng số size hết ({@code stock = 0}) và sắp hết ({@code 1 ≤ stock ≤ lowStockMax});
     * (2) top {@code limit} sản phẩm có ít nhất 1 size hết hoặc sắp hết, xếp theo (hết + sắp hết) DESC,
     * tổng tồn ASC, {@code product.id} ASC.
     */
    public DashboardSummary.LowStock lowStock(int lowStockMax, int limit) {
        Field<BigDecimal> soldOutExpr = DSL.sum(DSL.when(PRODUCT_SIZE.STOCK.eq(0), 1).otherwise(0));
        Field<BigDecimal> lowExpr = DSL.sum(DSL.when(PRODUCT_SIZE.STOCK.between(1, lowStockMax), 1).otherwise(0));
        Field<BigDecimal> affectedExpr = DSL.sum(DSL.when(PRODUCT_SIZE.STOCK.between(0, lowStockMax), 1).otherwise(0));
        Field<BigDecimal> totalStockExpr = DSL.sum(PRODUCT_SIZE.STOCK);

        Record2<BigDecimal, BigDecimal> totals = dslContext.select(soldOutExpr, lowExpr)
                .from(PRODUCT_SIZE)
                .join(PRODUCT).on(PRODUCT.ID.eq(PRODUCT_SIZE.PRODUCT_ID))
                .where(PRODUCT.STATUS.eq(ProductRepository.STATUS_PUBLISHED))
                .fetchOne();
        long totalSoldOut = totals == null || totals.value1() == null ? 0L : totals.value1().longValue();
        long totalLow = totals == null || totals.value2() == null ? 0L : totals.value2().longValue();

        Field<String> imageUrl = DSL.field(DSL.select(PRODUCT_IMAGE.URL)
                .from(PRODUCT_IMAGE)
                .where(PRODUCT_IMAGE.PRODUCT_ID.eq(PRODUCT.ID).and(PRODUCT_IMAGE.SORT_ORDER.eq((byte) 1)))
                .limit(1)).as("image_url");

        List<DashboardSummary.LowStockProduct> products = dslContext.select(
                        PRODUCT.ID,
                        PRODUCT.NAME,
                        imageUrl,
                        soldOutExpr.as("sold_out_sizes"),
                        lowExpr.as("low_sizes"),
                        totalStockExpr.as("total_stock"))
                .from(PRODUCT_SIZE)
                .join(PRODUCT).on(PRODUCT.ID.eq(PRODUCT_SIZE.PRODUCT_ID))
                .where(PRODUCT.STATUS.eq(ProductRepository.STATUS_PUBLISHED))
                .groupBy(PRODUCT.ID, PRODUCT.NAME)
                .having(affectedExpr.gt(BigDecimal.ZERO))
                .orderBy(affectedExpr.desc(), totalStockExpr.asc(), PRODUCT.ID.asc())
                .limit(limit)
                .fetch(r -> new DashboardSummary.LowStockProduct(
                        r.get(PRODUCT.ID),
                        r.get(PRODUCT.NAME),
                        r.get(imageUrl),
                        r.get("sold_out_sizes", BigDecimal.class) == null
                                ? 0L : r.get("sold_out_sizes", BigDecimal.class).longValue(),
                        r.get("low_sizes", BigDecimal.class) == null
                                ? 0L : r.get("low_sizes", BigDecimal.class).longValue(),
                        r.get("total_stock", BigDecimal.class) == null
                                ? 0L : r.get("total_stock", BigDecimal.class).longValue()));
        return new DashboardSummary.LowStock(totalSoldOut, totalLow, products);
    }

    /** Xoá các size theo id (FK của shop_order_item.size_id là ON DELETE SET NULL). */
    public void deleteByIds(Collection<Integer> ids) {
        if (!ids.isEmpty()) {
            delete(PRODUCT_SIZE.ID.in(ids));
        }
    }

    public void deleteAll() {
        delete(DSL.trueCondition());
    }
}
