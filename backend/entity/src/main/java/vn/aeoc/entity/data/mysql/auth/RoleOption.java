package vn.aeoc.entity.data.mysql.auth;

import lombok.Data;

/** Chức vụ kèm số tài khoản đang giữ (ô lọc / ô chọn "Role" ở trang quản lý người dùng, plan §5.2). */
@Data
public class RoleOption {
    private Integer id;
    private String name;
    private Integer isOperator;
    private Integer isDefault;
    private Integer userCount;
}
