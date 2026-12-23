"""Use case phân rã — nhóm 2: Tra cứu giày (ProductPublicController)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 7.4
CX, RX = 6.6, 11.3


def main():
    d = UCDiagram(W, H, "h06_uc_tra_cuu")
    d.boundary(2.8, 0.3, 13.6, H - 0.3, "Nhóm 2. Tra cứu giày")
    d.actor("kvl", 1.4, 4.6, "Khách\nvãng lai")
    rows = (("cat", 6.1, "Xem danh mục giày"), ("new", 5.0, "Xem giày mới"), ("search", 3.9, "Tìm kiếm giày"),
            ("filter", 2.8, "Lọc danh sách giày"), ("detail", 1.7, "Xem chi tiết giày"))
    for k, y, t in rows:
        d.uc(k, CX, y, t)
        d.assoc("kvl", "R", k, "L")
    d.uc("suggest", RX, 3.9, "Gợi ý khi gõ tìm kiếm", w=3.3)
    d.uc("facet", RX, 2.8, "Đếm số giày theo bộ lọc", w=3.3)
    d.uc("related", RX, 1.7, "Xem giày liên quan", w=3.3)
    d.extend("suggest", "L", "search", "R", at=(8.95, 3.95), va="bottom")
    d.include("filter", "R", "facet", "L", at=(8.95, 2.85), va="bottom")
    d.include("detail", "R", "related", "L", at=(8.95, 1.75), va="bottom")
    return d.save()


if __name__ == "__main__":
    run(main)
