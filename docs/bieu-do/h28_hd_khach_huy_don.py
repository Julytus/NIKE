"""Hoạt động — Khách huỷ đơn: OrderDetailPage -> ShopOrderService.cancel (hoàn kho, huỷ link payOS)."""
from common import run
from actdiag import Act

K, S, P = 2.1, 7.6, 13.5


def main():
    a = Act("h28_hd_khach_huy_don", [("Khách hàng", 4.2), ("Hệ thống", 7.3), ("Cổng payOS", 4.0)], 10.9)
    a.start("s", K, 1.1)
    a.act("a1", K, 1.85, "Mở chi tiết đơn")
    a.act("a2", K, 2.85, "Bấm Cancel Order")
    a.dec("d1", K, 3.9)
    a.flow_final("ff", K, 5.0)
    a.act("a3", S, 3.9, "Đổi sang CANCELLED nếu\nđơn PLACED hoặc\nPENDING_PAYMENT")
    a.dec("d2", S, 5.25)
    a.act("a4", 10.15, 5.25, "Báo lỗi 400")
    a.final("e2", 10.15, 6.15)
    a.act("a5", S, 6.4, "Hoàn kho từng size")
    a.dec("d3", S, 7.45)
    a.act("a6", P, 7.45, "Huỷ link thanh toán\n(lỗi thì bỏ qua)")
    a.dec("m1", S, 8.55)
    a.act("a7", S, 9.45, "Hiện trạng thái Cancelled")
    a.final("e1", S, 10.3)

    a.flow("s", "B", "a1", "T")
    a.flow("a1", "B", "a2", "T")
    a.flow("a2", "B", "d1", "T")
    a.flow("d1", "B", "ff", "T", label="[không xác nhận]", at=(K + 0.12, 4.45))
    a.flow("d1", "R", "a3", "L", label="[xác nhận]", at=(2.55, 3.68))
    a.flow("a3", "B", "d2", "T")
    a.flow("d2", "R", "a4", "L", label="[0 dòng]", at=(7.95, 5.03))
    a.flow("a4", "B", "e2", "T")
    a.flow("d2", "B", "a5", "T", label="[1 dòng]", at=(S + 0.12, 5.75))
    a.flow("a5", "B", "d3", "T")
    a.flow("d3", "R", "a6", "L", label="[đơn payOS chưa trả]", at=(7.95, 7.23))
    a.flow("d3", "B", "m1", "T", label="[khác]", at=(S + 0.12, 7.95))
    a.flow("a6", "B", "m1", "R", via=[(P, 8.55)])
    a.flow("m1", "B", "a7", "T")
    a.flow("a7", "B", "e1", "T")
    return a.save()


if __name__ == "__main__":
    run(main)
