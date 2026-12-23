"""Use case phân rã — nhóm 5: Yêu thích và đơn của tôi (FavoriteController, ShopOrderController)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 8.3
CX, RX = 6.6, 11.2


def main():
    d = UCDiagram(W, H, "h09_uc_yeu_thich_don")
    d.boundary(2.8, 0.3, 13.1, H - 0.3, "Nhóm 5. Yêu thích và đơn của tôi")
    d.actor("kh", 1.4, 5.3, "Khách hàng")
    d.actor("payos", 14.3, 2.5, "Cổng thanh\ntoán payOS")
    rows = (("add", 7.0, "Thêm giày yêu thích"), ("rm", 5.9, "Bỏ giày yêu thích"),
            ("list", 4.8, "Xem danh sách yêu thích"), ("orders", 3.7, "Xem đơn của tôi"),
            ("detail", 2.0, "Xem chi tiết đơn"))
    for k, y, t in rows:
        d.uc(k, CX, y, t, w=3.4)
        d.assoc("kh", "R", k, "L")
    d.uc("cancel", RX, 2.0, "Huỷ đơn")
    d.extend("cancel", "L", "detail", "R", at=(8.97, 2.05), va="bottom")
    d.assoc("payos", "L", "cancel", "R")
    return d.save()


if __name__ == "__main__":
    run(main)
