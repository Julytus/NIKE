package vn.aeoc.entity.data.mysql.favorite;

import lombok.Data;

import java.time.LocalDateTime;

/** Giày yêu thích của một khách (bảng {@code favorite}, plan yeu-thich §4, §5). */
@Data
public class Favorite {
    private Integer id;
    private Integer userId;
    private Integer productId;
    private LocalDateTime createdTime;
}
