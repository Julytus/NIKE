"""Use case phân rã — nhóm 4: Đặt hàng và thanh toán (ShopOrderController, PayosWebhookController, PaymentExpiryJob)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 9.6
CX, RX = 6.6, 11.2


def main():
    d = UCDiagram(W, H, "h08_uc_dat_hang")
    d.boundary(2.9, 0.3, 13.1, H - 0.3, "Nhóm 4. Đặt hàng và thanh toán")
    d.actor("kh", 1.45, 8.0, "Khách hàng")
    d.actor("timer", 1.45, 2.6, "Bộ hẹn giờ\n(PaymentExpiryJob)")
    d.actor("payos", 14.3, 5.0, "Cổng thanh\ntoán payOS")

    d.uc("order", CX, 7.6, "Đặt hàng")
    d.uc("pay", CX, 6.1, "Thanh toán qua payOS", w=3.3)
    d.uc("result", CX, 4.4, "Xem kết quả thanh toán", w=3.5)
    d.uc("webhook", CX, 3.0, "Nhận thông báo thanh toán", w=3.9)
    d.uc("expire", CX, 1.4, "Huỷ đơn quá hạn thanh toán", w=4.0)
    d.uc("check", RX, 8.2, "Kiểm tra giỏ hàng")
    d.uc("ship", RX - 0.15, 6.9, "Nhập thông tin giao hàng", w=3.7)

    d.assoc("kh", "R", "order", "L")
    d.assoc("kh", "R", "result", "L")
    d.assoc("timer", "R", "expire", "L")
    for k in ("pay", "result", "webhook", "expire"):
        d.assoc("payos", "L", k, "R")
    d.include("order", 25, "check", 195, at=(8.75, 8.02), va="bottom")
    d.include("order", -12, "ship", 175, at=(8.35, 7.02), va="top")
    d.extend("pay", "T", "order", "B", at=(CX + 0.1, 6.85), ha="left")
    return d.save()


if __name__ == "__main__":
    run(main)
