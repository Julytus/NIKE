package vn.aeoc.business.product.service;

import org.springframework.stereotype.Service;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.service.BaseService;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.business.product.repository.ProductSizeRepository;
import vn.aeoc.entity.data.mysql.dashboard.DashboardSummary;
import vn.aeoc.entity.data.mysql.product.ProductSize;

/**
 * Tồn kho theo size (plan dat-hang §7.2 bước 5): gói khác (đơn hàng, test-support) đổi kho qua service này,
 * không gọi thẳng repository của gói {@code product}.
 */
@Service
public class ProductStockService extends BaseService<ProductSizeRepository, ProductSize, Integer> {
    public static final String INVALID_STOCK = "Stock must be 0 or more.";
    /** Ngưỡng sắp hết hàng ("Just a few left": 1 ≤ stock ≤ 3, plan dashboard-giay §3). */
    public static final int LOW_STOCK_MAX = 3;

    public ProductStockService(ProductSizeRepository repository, QueryExecutor queryExecutor) {
        super(repository, queryExecutor);
    }

    /**
     * Trừ {@code quantity} đôi của size nếu còn đủ (một câu UPDATE có điều kiện, an toàn khi nhiều đơn đồng thời).
     * @return {@code false} khi không còn đủ hàng (hoặc size không tồn tại) — không có gì bị trừ.
     */
    public boolean decrease(int sizeId, int quantity) {
        return repository.decreaseStock(sizeId, quantity) == 1;
    }

    /** Cộng trả {@code quantity} đôi vào size (huỷ đơn — plan don-cua-toi §4); size đã bị xoá thì bỏ qua. */
    public void increase(int sizeId, int quantity) {
        repository.increaseStock(sizeId, quantity);
    }

    /** Đặt tồn kho một size (chuẩn bị dữ liệu test, plan dat-hang §5.4); chỉ đọc {@code id}, {@code stock}. */
    public ProductSize setStock(ProductSize request) {
        Integer id = request == null ? null : request.getId();
        if (id == null || getById(id) == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND);
        }
        Integer stock = request.getStock();
        if (stock == null || stock < 0) {
            throw new AppException(ErrorCode.BAD_REQUEST, INVALID_STOCK);
        }
        repository.updateStock(id, stock);
        return getById(id);
    }

    /** Thống kê size hết / sắp hết và top sản phẩm cần nhập trên mọi sản phẩm PUBLISHED (plan dashboard-giay §5.1). */
    public DashboardSummary.LowStock lowStock(int limit) {
        return repository.lowStock(LOW_STOCK_MAX, limit);
    }
}
