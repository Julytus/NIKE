package vn.aeoc.entity.data.mysql.auth;

import lombok.Data;

import java.time.LocalDateTime;

/**
 * Một tài khoản trong trang quản lý người dùng (plan quan-ly-nguoi-dung §5): đúng 9 field, luôn có mặt kể cả khi
 * null (vd {@code phone}), không bao giờ có mật khẩu / token. Chỉ dùng làm response; request dùng {@link User}.
 * Tách khỏi {@link User} vì {@code User} bỏ field null ({@code NON_NULL}) và có nhiều field không được lộ ra.
 */
@Data
public class UserAdminView {
    private Integer id;
    private String name;
    private String email;
    private String phone;
    private Integer roleId;
    private String roleName;
    private Integer isOperator;
    private Integer active;
    private LocalDateTime regisDate;

    /** Từ {@link User} đã JOIN role (có roleName, isOperator). */
    public static UserAdminView of(User user) {
        UserAdminView view = new UserAdminView();
        view.setId(user.getId());
        view.setName(user.getName());
        view.setEmail(user.getEmail());
        view.setPhone(user.getPhone());
        view.setRoleId(user.getRoleId());
        view.setRoleName(user.getRoleName());
        view.setIsOperator(user.getIsOperator() == null ? 0 : user.getIsOperator());
        view.setActive(user.getActive());
        view.setRegisDate(user.getRegisDate() == null ? null : user.getRegisDate().toLocalDateTime());
        return view;
    }
}
