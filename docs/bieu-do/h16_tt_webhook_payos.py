"""Tuần tự — Nhận webhook payOS: ShopOrderService.handleWebhook (chữ ký → code "00" → có đơn → số tiền → đã huỷ →
UPDATE có điều kiện status = 'PENDING_PAYMENT'). payOS gọi HTTP đồng bộ vào API công khai."""
from common import run
from seqdiag import Seq

X = dict(payos=0.9, ctl=4.3, svc=7.4, sig=10.4, db=13.9)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h16_tt_webhook_payos")
    s.part("payos", "actor", "Cổng payOS", X["payos"])
    s.part("ctl", "control", ":PayosWebhook\nController", X["ctl"])
    s.part("svc", "control", ":ShopOrderService", X["svc"])
    s.part("sig", "control", ":PayosSignature", X["sig"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("payos", "ctl", "POST /shop-order/public/\npayos-webhook\n{code, data, signature}")
    s.call("ctl", "svc", "handleWebhook(body)")
    s.call("svc", "sig", "verify(data, signature,\nchecksumKey)")
    s.ret("sig", "svc", "true / false")
    s.frame("alt", "[chữ ký sai]", F0, F1)
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "payos", "400 Invalid signature", keep=True)
    s.else_("[chữ ký đúng]")
    s.frame("alt", "[code ≠ \"00\"]", F0 + 0.15, F1 - 0.15)
    s.self_call("svc", "result = IGNORED")
    s.else_("[code = \"00\"]")
    s.call("svc", "db", "SELECT shop_order WHERE\npayos_order_code = orderCode")
    s.ret("db", "svc", "order")
    s.frame("alt", "[không có đơn]", F0 + 0.3, F1 - 0.3)
    s.self_call("svc", "result = NOT_FOUND")
    s.else_("[amount ≠ total]")
    s.self_call("svc", "ghi log lỗi,\nresult = AMOUNT_MISMATCH")
    s.else_("[đơn đã huỷ]")
    s.self_call("svc", "ghi log hoàn tiền tay,\nresult = LATE_PAYMENT")
    s.else_("[đơn chờ trả]")
    s.call("svc", "db", "UPDATE shop_order SET status = PLACED,\npaid_time, payment_ref WHERE id = ?\nAND status = 'PENDING_PAYMENT'")
    s.ret("db", "svc", "số dòng")
    s.self_call("svc", "1 dòng: result = PAID;\n0 dòng: DUPLICATE hoặc LATE_PAYMENT")
    s.end()
    s.end()
    s.ret("svc", "ctl", "PaymentWebhookResult")
    s.ret("ctl", "payos", "200 {orderCode, result}")
    s.end()
    return s.render()


if __name__ == "__main__":
    run(main)
