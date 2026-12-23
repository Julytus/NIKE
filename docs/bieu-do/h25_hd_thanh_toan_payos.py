"""Hoạt động — Thanh toán payOS và hết hạn: webhook (handleWebhook) và job PaymentExpiryJob (expireOverdue)."""
from common import run
from actdiag import Act

KH, PAY = 1.8, 13.5


def main():
    a = Act("h25_hd_thanh_toan_payos", [("Khách hàng", 3.6), ("Hệ thống", 7.9), ("Cổng payOS", 4.0)], 15.0)
    # Phần 1: khách thanh toán, payOS gọi webhook
    a.start("s", KH, 1.15)
    a.act("a1", KH, 2.15, "Mở trang thanh\ntoán (mã QR)")
    a.dec("d1", KH, 3.15)
    a.act("a2", PAY, 3.15, "Nhận tiền,\ngửi webhook")
    a.act("a0", KH, 4.45, "Đóng trang hoặc\nhuỷ trên payOS")
    a.flow_final("ff", KH, 5.45)
    a.act("a3", 9.4, 4.35, "Kiểm chữ ký, đối\nchiếu tiền và đơn")
    a.dec("d2", 9.4, 5.45)
    a.act("a5", 5.6, 5.45, "Ghi log, bỏ qua")
    a.final("e2", 5.6, 6.35)
    a.act("a4", 9.4, 6.55, "Đặt đơn PLACED,\nghi paid_time")
    a.act("a4b", 9.4, 7.85, "Trang kết quả hỏi lại,\nhiện Order placed")
    a.final("e1", 9.4, 8.82)
    # Phần 2: job hết hạn thanh toán
    a.timer("t0", 4.45, 9.6, "mỗi 60 giây")
    a.dec("m1", 5.4, 9.6)
    a.act("a6", 7.75, 9.6, "Lấy đơn chờ trả quá hạn,\nhỏi trạng thái link")
    a.act("a7", PAY, 9.6, "Trả trạng thái\nlink")
    a.dec("d3", 7.75, 10.8)
    a.dec("d4", 7.75, 12.0)
    a.act("a9", 5.3, 13.3, "Đặt đơn PLACED,\nghi paid_time")
    a.final("e3", 5.3, 14.3)
    a.act("a8", 10.0, 13.4, "Huỷ link nếu hết\nhạn, huỷ đơn,\nhoàn kho")
    a.final("e4", 10.0, 14.6)

    a.flow("s", "B", "a1", "T")
    a.flow("a1", "B", "d1", "T")
    a.flow("d1", "R", "a2", "L", label="[chuyển khoản]", at=(3.75, 2.93))
    a.flow("d1", "B", "a0", "T", label="[bỏ dở]", at=(KH + 0.12, 3.62))
    a.flow("a0", "B", "ff", "T")
    a.flow("a2", "B", "a3", "R", via=[(PAY, 4.35)])
    a.flow("a3", "B", "d2", "T")
    a.flow("d2", "L", "a5", "R", label="[không hợp lệ]", at=(6.9, 5.23))
    a.flow("a5", "B", "e2", "T")
    a.flow("d2", "B", "a4", "T", label="[hợp lệ]", at=(9.52, 5.9))
    a.flow("a4", "B", "a4b", "T")
    a.flow("a4b", "B", "e1", "T")
    a.flow("t0", "R", "m1", "L")
    a.flow("m1", "R", "a6", "L")
    a.flow("a6", "R", "a7", "L")
    a.flow("a7", "B", "d3", "R", via=[(PAY, 10.8)])
    a.flow("d3", "L", "m1", "B", via=[(5.4, 10.8)], label="[chưa đổi /\ncổng lỗi]", at=(5.55, 10.45))
    a.flow("d3", "B", "d4", "T", label="[có kết quả]", at=(7.87, 11.4))
    a.flow("d4", "L", "a9", "T", via=[(5.3, 12.0)], label="[PAID, đúng tiền]", at=(5.45, 11.78))
    a.flow("d4", "R", "a8", "T", via=[(10.0, 12.0)], label="[đã huỷ / hết hạn]", at=(9.88, 12.45), ha="right")
    a.flow("a9", "B", "e3", "T")
    a.flow("a8", "B", "e4", "T")
    return a.save()


if __name__ == "__main__":
    run(main)
