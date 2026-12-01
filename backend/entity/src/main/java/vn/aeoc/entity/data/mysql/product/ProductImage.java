package vn.aeoc.entity.data.mysql.product;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.Data;

import java.util.List;

@Data
public class ProductImage {
    private Integer id;
    private Integer productId;
    private String url;
    private Integer sortOrder;

    /** Không phải cột: danh sách id ảnh giữ lại theo thứ tự mới — chỉ có trong body {@code /product/image/update} (plan quan-ly-giay §5.5). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private List<Integer> imageIds;
}
