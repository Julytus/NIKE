"""Hoạt động — Đặt hàng (COD / payOS): CheckoutPage -> ShopOrderService.create -> PayosGateway.createLink."""
from common import run
from actdiag import Act

KH, SYS, COD, PAY, PO = 2.0, 8.4, 6.2, 13.6, 10.0


def main():
    a = Act("h24_hd_dat_hang", [("Khách hàng", 4.0), ("Hệ thống", 7.7), ("Cổng payOS", 3.8)], 15.0)
    a.start("s", KH, 1.15)
    a.act("a1", KH, 1.95, "Mở trang /checkout")
    a.dec("m1", KH, 2.8)
    a.act("a2", KH, 3.85, "Nhập thông tin\ngiao hàng, chọn\nCOD hoặc payOS,\nbấm Place Order")
    a.act("a3", SYS, 3.85, "Kiểm tra thông tin giao\nhàng và giỏ (check items)")
    a.dec("d1", SYS, 5.05)
    a.act("a5", SYS, 6.30, "Trừ tồn kho từng size\n(WHERE stock ≥ qty)")
    a.dec("d2", SYS, 7.30)
    a.dec("m2", KH, 7.30)
    a.act("a4", KH, 8.35, "Xem lỗi, sửa\nthông tin / giỏ")
    a.dec("d3", SYS, 8.30)
    a.act("a7", COD, 9.40, "Tạo đơn PLACED")
    a.act("a8", COD, 10.50, "Xoá dòng đã đặt\nkhỏi giỏ")
    a.act("a9", PO, 9.40, "Tạo đơn chờ trả\n(PENDING_PAYMENT)")
    a.act("a10", PAY, 9.40, "Tạo link\nthanh toán")
    a.dec("d4", PAY, 10.55)
    a.act("a11", PO, 10.55, "Rollback,\nbáo lỗi 502")
    a.final("e2", PO, 11.60)
    a.act("a12", PAY, 11.70, "Hiện mã QR,\nnhận chuyển khoản")
    a.dec("m3", SYS, 12.80)
    a.act("a13", SYS, 13.65, "Hiện trang kết quả đơn")
    a.final("e1", SYS, 14.45)

    a.flow("s", "B", "a1", "T")
    a.flow("a1", "B", "m1", "T")
    a.flow("m1", "B", "a2", "T")
    a.flow("a2", "R", "a3", "L")
    a.flow("a3", "B", "d1", "T")
    a.flow("d1", "L", "m2", "T", via=[(KH, 5.05)], label="[không hợp lệ]", at=(4.3, 4.83))
    a.flow("d1", "B", "a5", "T", label="[hợp lệ]", at=(SYS + 0.12, 5.58))
    a.flow("a5", "B", "d2", "T")
    a.flow("d2", "L", "m2", "R", label="[thiếu hàng: rollback]", at=(4.3, 7.08))
    a.flow("m2", "B", "a4", "T")
    a.flow("a4", "L", "m1", "L", via=[(0.4, 8.35), (0.4, 2.8)])
    a.flow("d2", "B", "d3", "T", label="[đủ hàng]", at=(SYS + 0.12, 7.77))
    a.flow("d3", "L", "a7", "T", via=[(COD, 8.30)], label="[COD]", at=(COD + 0.15, 8.08))
    a.flow("d3", "R", "a9", "T", via=[(PO, 8.30)], label="[payOS]", at=(9.0, 8.08))
    a.flow("a7", "B", "a8", "T")
    a.flow("a9", "R", "a10", "L")
    a.flow("a10", "B", "d4", "T")
    a.flow("d4", "L", "a11", "R", label="[lỗi]", at=(11.9, 10.33))
    a.flow("a11", "B", "e2", "T")
    a.flow("d4", "B", "a12", "T", label="[có link]", at=(PAY + 0.12, 11.03))
    a.flow("a8", "B", "m3", "L", via=[(COD, 12.80)])
    a.flow("a12", "B", "m3", "R", via=[(PAY, 12.80)])
    a.flow("m3", "B", "a13", "T")
    a.flow("a13", "B", "e1", "T")
    return a.save()


if __name__ == "__main__":
    run(main)
