"""Use case tổng quát: chỉ use case mức cao; chi tiết từng nhóm ở các hình phân rã (Phụ lục C)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 12.75
LX, RX = 5.0, 10.0


def main():
    d = UCDiagram(W, H, "h04_uc_tong_quat")
    d.boundary(2.7, 0.3, 12.8, H - 0.3, "Hệ thống cửa hàng giày Nike")

    d.actor("kh", 1.35, 11.0, "Khách hàng")
    d.actor("kvl", 1.35, 4.65, "Khách\nvãng lai")
    d.actor("qtv", 14.5, 8.7, "Quản trị viên")
    d.actor("payos", 14.5, 4.0, "Cổng thanh\ntoán payOS")
    d.gen("kh", "kvl")

    d.uc("login", RX, 11.3, "Đăng nhập")
    for key, y, text in (("order", 9.6, "Đặt hàng"), ("fav", 8.4, "Quản lý yêu thích"),
                         ("myorder", 7.2, "Quản lý đơn của tôi"), ("register", 4.9, "Đăng ký tài khoản"),
                         ("browse", 3.7, "Tra cứu giày"), ("cart", 2.5, "Quản lý giỏ hàng")):
        d.uc(key, LX, y, text)
    for key, y, text in (("shoe", 10.1, "Quản lý giày"), ("orders", 8.9, "Quản lý đơn hàng"),
                         ("dash", 7.7, "Xem dashboard"), ("users", 6.5, "Quản lý người dùng"),
                         ("perm", 5.3, "Phân quyền")):
        d.uc(key, RX, y, text)
    d.uc("pay", 8.3, 3.0, "Thanh toán qua payOS", w=3.3)

    for k in ("login", "order", "fav", "myorder"):
        d.assoc("kh", "R", k, "L")
    for k in ("register", "browse", "cart"):
        d.assoc("kvl", "R", k, "L")
    d.assoc("qtv", "L", "login", "R")
    for k in ("shoe", "orders", "dash", "users", "perm"):
        d.assoc("qtv", "L", k, "R")
    d.assoc("payos", "L", "pay", "R")
    d.extend("pay", "T", "order", "R", at=(7.25, 6.2), ha="right")
    return d.save()


if __name__ == "__main__":
    run(main)
