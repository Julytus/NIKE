"""Use case phân rã — nhóm 3: Quản lý giỏ hàng (giỏ ở localStorage, kiểm tra qua /cart/public/check)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 6.3
CX, RX = 6.6, 11.3


def main():
    d = UCDiagram(W, H, "h07_uc_gio_hang")
    d.boundary(2.8, 0.3, 13.6, H - 0.3, "Nhóm 3. Quản lý giỏ hàng")
    d.actor("kvl", 1.4, 4.4, "Khách\nvãng lai")
    d.uc("add", CX, 4.6, "Thêm giày vào giỏ")
    d.uc("view", CX, 2.6, "Xem giỏ hàng")
    d.assoc("kvl", "R", "add", "L")
    d.assoc("kvl", "R", "view", "L")
    d.uc("check", RX, 4.2, "Kiểm tra giỏ hàng", w=3.3)
    d.uc("qty", RX, 2.6, "Sửa số lượng", w=3.3)
    d.uc("remove", RX, 1.3, "Xoá dòng khỏi giỏ", w=3.3)
    d.include("view", 35, "check", 200, at=(8.2, 3.7))
    d.extend("qty", "L", "view", "R", at=(8.95, 2.65), va="bottom")
    d.extend("remove", "L", "view", -35, at=(7.95, 1.65), va="center")
    return d.save()


if __name__ == "__main__":
    run(main)
