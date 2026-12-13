package vn.aeoc.business.demo;

import java.util.List;

/**
 * Thông tin tối thiểu của một sản phẩm truyền vào {@link DemoDataGenerator} (không phụ thuộc trực tiếp vào tầng DB).
 */
public record DemoProduct(
        int id,
        String slug,
        String name,
        String subtitle,
        long price,
        Long salePrice,
        String imageUrl,
        String status,
        List<DemoSize> sizes
) {
    public record DemoSize(int id, String label) {
    }

    /** Constructor rút gọn cho sản phẩm đang bán (PUBLISHED). */
    public DemoProduct(int id, String slug, String name, String subtitle, long price, Long salePrice,
                       String imageUrl, List<DemoSize> sizes) {
        this(id, slug, name, subtitle, price, salePrice, imageUrl, "PUBLISHED", sizes);
    }

    /** Giá bán áp dụng: ưu tiên {@code salePrice} như {@code CartService}. */
    public long unitPrice() {
        return salePrice != null ? salePrice : price;
    }
}
