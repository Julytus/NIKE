"""Tuần tự — Đặt hàng payOS: đơn PENDING_PAYMENT, gọi cổng tạo link trong cùng transaction (PaymentGateways.current()
trả PayosGateway; môi trường kiểm thử dùng SandboxGateway cùng giao diện)."""
from common import run
from seqdiag import Seq

X = dict(kh=0.8, page=3.6, ctl=5.65, svc=7.7, gw=9.8, payos=11.95, db=14.4)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h15_tt_dat_hang_payos")
    s.part("kh", "actor", "Khách hàng", X["kh"])
    s.part("page", "boundary", ":CheckoutPage", X["page"])
    s.part("ctl", "control", ":ShopOrder\nController", X["ctl"])
    s.part("svc", "control", ":ShopOrder\nService", X["svc"])
    s.part("gw", "control", ":PayosGateway", X["gw"])
    s.part("payos", "actor", "Cổng payOS", X["payos"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("kh", "page", "chọn payOS,\nbấm Place Order")
    s.call("page", "ctl", "POST /shop-order/create\n{items, người nhận, PAYOS}")
    s.call("ctl", "svc", "create(userId, request)")
    s.self_call("svc", "kiểm tra, check(items), trừ\nkho (như đặt hàng COD)")
    s.call("svc", "db", "INSERT shop_order\n(PENDING_PAYMENT)")
    s.ret("db", "svc", "id")
    s.call("svc", "db", "INSERT shop_order_item")
    s.ret("db", "svc")
    s.call("svc", "gw", "createLink(orderCode,\namount, hạn 15 phút)")
    s.call("gw", "payos", "POST /v2/payment-requests")
    s.ret("payos", "gw", "checkoutUrl")
    s.ret("gw", "svc", "checkoutUrl")
    s.frame("alt", "[cổng lỗi]", F0, F1)
    s.ret("svc", "ctl", "502, rollback", keep=True)
    s.ret("ctl", "page", "502 + message", keep=True)
    s.else_("[có link]")
    s.call("svc", "db", "UPDATE shop_order SET\npayos_order_code, payment_url,\npayment_expires_at")
    s.ret("db", "svc")
    s.ret("svc", "ctl", "ShopOrder")
    s.ret("ctl", "page", "200 ShopOrder")
    s.call("page", "payos", "window.location.assign(paymentUrl)")
    s.deactivate("page", extra=0.05)
    s.ret("payos", "kh", "trang thanh toán (mã QR)")
    s.call("kh", "payos", "chuyển khoản")
    s.ret("payos", "kh", "chuyển về /checkout/result/{code}")
    s.end()
    return s.render()


if __name__ == "__main__":
    run(main)
