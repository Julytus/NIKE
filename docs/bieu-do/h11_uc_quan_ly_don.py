"""Use case phân rã — nhóm 7: Quản lý đơn hàng và thống kê (ShopOrderAdminController, DashboardController)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 7.6
CX, RX = 6.6, 11.3


def main():
    d = UCDiagram(W, H, "h11_uc_quan_ly_don")
    d.boundary(2.8, 0.3, 13.6, H - 0.3, "Nhóm 7. Quản lý đơn hàng và thống kê")
    d.actor("qtv", 1.4, 4.6, "Quản trị viên")
    rows = (("list", 5.9, "Xem danh sách đơn"), ("detail", 4.2, "Xem chi tiết đơn"),
            ("status", 2.8, "Chuyển trạng thái đơn"), ("dash", 1.3, "Xem dashboard"))
    for k, y, t in rows:
        d.uc(k, CX, y, t, w=3.3)
        d.assoc("qtv", "R", k, "L")
    d.uc("count", RX, 5.9, "Đếm đơn theo trạng thái", w=3.4)
    d.uc("filter", RX, 4.7, "Lọc đơn theo từ khoá", w=3.4)
    d.uc("cancel", RX, 2.8, "Huỷ đơn, hoàn kho", w=3.4)
    d.include("list", "R", "count", "L", at=(8.95, 5.95), va="bottom")
    d.extend("filter", 165, "list", -25, at=(8.35, 5.2), va="top")
    d.extend("cancel", "L", "status", "R", at=(8.95, 2.85), va="bottom")
    return d.save()


if __name__ == "__main__":
    run(main)
