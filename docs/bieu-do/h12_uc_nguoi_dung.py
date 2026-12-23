"""Use case phân rã — nhóm 8: Quản trị người dùng và phân quyền (UserAdminController, Role/Resource/Module/
PermissionController)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 10.4
CX, RX = 6.6, 11.3


def main():
    d = UCDiagram(W, H, "h12_uc_nguoi_dung")
    d.boundary(2.8, 0.3, 13.6, H - 0.3, "Nhóm 8. Quản trị người dùng và phân quyền")
    d.actor("qtv", 1.4, 6.0, "Quản trị viên")
    rows = (("list", 9.0, "Xem danh sách người dùng"), ("create", 7.9, "Tạo người dùng"),
            ("edit", 6.8, "Sửa người dùng, đổi chức vụ"), ("lock", 5.7, "Khoá, mở khoá tài khoản"),
            ("role", 4.4, "Quản lý chức vụ"), ("res", 3.3, "Quản lý tài nguyên"), ("mod", 2.2, "Quản lý module"),
            ("perm", 1.1, "Cấp quyền cho chức vụ"))
    for k, y, t in rows:
        d.uc(k, CX, y, t, w=4.0)
        d.assoc("qtv", "R", k, "L")
    d.uc("revoke", 11.5, 5.7, "Thu hồi phiên đăng nhập", w=3.6)
    d.include("lock", "R", "revoke", "L", at=(9.05, 5.8), va="bottom")
    return d.save()


if __name__ == "__main__":
    run(main)
