package vn.aeoc.business.product.repository;

import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.jooq.impl.TableImpl;
import org.springframework.stereotype.Repository;
import vn.aeoc.base.repo.AbsMysqlRepository;
import vn.aeoc.entity.data.mysql.product.ProductImage;
import vn.entity.backend.tables.records.ProductImageRecord;

import java.util.Collection;
import java.util.List;

import static vn.entity.backend.tables.ProductImage.PRODUCT_IMAGE;

@Repository
public class ProductImageRepository extends AbsMysqlRepository<ProductImageRecord, ProductImage, Integer> {
    public ProductImageRepository(DSLContext dslContext) {
        super(dslContext);
    }

    @Override
    protected TableImpl<ProductImageRecord> getTable() {
        return PRODUCT_IMAGE;
    }

    public long countAll() {
        return getCountWithCriteria(DSL.trueCondition());
    }

    public List<String> listAllUrls() {
        return dslContext.select(PRODUCT_IMAGE.URL).from(PRODUCT_IMAGE).orderBy(PRODUCT_IMAGE.ID).fetch(PRODUCT_IMAGE.URL);
    }

    public List<ProductImage> listByProduct(Integer productId) {
        return getListByCriteria(PRODUCT_IMAGE.PRODUCT_ID.eq(productId), PRODUCT_IMAGE.SORT_ORDER.asc());
    }

    public int countByProduct(Integer productId) {
        return getCountWithCriteria(PRODUCT_IMAGE.PRODUCT_ID.eq(productId)).intValue();
    }

    public void deleteByIds(Collection<Integer> ids) {
        if (!ids.isEmpty()) {
            delete(PRODUCT_IMAGE.ID.in(ids));
        }
    }

    /**
     * Đặt lại {@code sort_order} = 1..n theo thứ tự {@code orderedIds} (ảnh của {@code productId}). Hai bước để không
     * đụng unique (product_id, sort_order): đảo dấu toàn bộ rồi gán lại.
     */
    public void reorder(Integer productId, List<Integer> orderedIds) {
        // biểu thức SQL riêng (sort_order = -sort_order) nên viết tay
        dslContext.update(PRODUCT_IMAGE)
                .set(PRODUCT_IMAGE.SORT_ORDER, PRODUCT_IMAGE.SORT_ORDER.neg())
                .where(PRODUCT_IMAGE.PRODUCT_ID.eq(productId))
                .execute();
        for (int k = 0; k < orderedIds.size(); k++) {
            updateFieldByCondition(PRODUCT_IMAGE.ID.eq(orderedIds.get(k)), PRODUCT_IMAGE.SORT_ORDER, (byte) (k + 1));
        }
    }

    public void deleteAll() {
        delete(DSL.trueCondition());
    }
}
