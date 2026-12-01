-- Lát yeu-thich (plan/yeu-thich.md §4): giày yêu thích của khách đã đăng nhập.
-- Chống trùng bằng unique (user_id, product_id); xoá cứng; xoá user / sản phẩm thì xoá theo.
CREATE TABLE IF NOT EXISTS `favorite` (
    `id`           INT      NOT NULL AUTO_INCREMENT,
    `user_id`      INT      NOT NULL,
    `product_id`   INT      NOT NULL,
    `created_time` DATETIME NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_favorite_user_product` (`user_id`, `product_id`),
    KEY `idx_favorite_user_time` (`user_id`, `created_time`),
    CONSTRAINT `fk_favorite_user` FOREIGN KEY (`user_id`) REFERENCES `user_app` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_favorite_product` FOREIGN KEY (`product_id`) REFERENCES `product` (`id`) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci;
