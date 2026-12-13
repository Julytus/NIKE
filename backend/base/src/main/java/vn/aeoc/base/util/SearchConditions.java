package vn.aeoc.base.util;

import org.jooq.Condition;
import org.jooq.Field;
import org.jooq.impl.DSL;

import java.util.Arrays;
import java.util.List;
import java.util.Objects;

/**
 * Tiện ích dựng điều kiện tìm kiếm chứa chuỗi không phân biệt hoa thường cho jOOQ.
 * <p>
 * Không ghép tay ký tự {@code %} quanh từ khoá với {@code likeIgnoreCase} vì ký tự đại diện
 * {@code %}, {@code _} không được thoát (từ khoá {@code %} sẽ khớp mọi dòng). Dùng
 * {@link Field#containsIgnoreCase(String)} để jOOQ tự escape {@code %}, {@code _}, {@code !}
 * bằng ký tự thoát {@code '!'}.
 */
public final class SearchConditions {
    private SearchConditions() {
    }

    /**
     * Trả về điều kiện OR khớp khi ít nhất một cột chứa nguyên văn {@code keyword.trim()} (không phân biệt hoa thường).
     * Khi {@code keyword} null / rỗng hoặc không có cột hợp lệ → {@link DSL#noCondition()}.
     */
    @SafeVarargs
    public static Condition containsAny(String keyword, Field<String>... fields) {
        if (keyword == null || keyword.isBlank() || fields == null || fields.length == 0) {
            return DSL.noCondition();
        }
        String trimmed = keyword.trim();
        List<Condition> conditions = Arrays.stream(fields)
                .filter(Objects::nonNull)
                .map(field -> field.containsIgnoreCase(trimmed))
                .toList();
        return conditions.isEmpty() ? DSL.noCondition() : DSL.or(conditions);
    }
}
