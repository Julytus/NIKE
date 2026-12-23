"""Tuần tự — Job huỷ đơn quá hạn thanh toán: PaymentExpiryJob.run -> ShopOrderService.expireOverdue / settle."""
from common import run
from seqdiag import Seq

X = dict(job=1.1, svc=4.7, gw=7.2, payos=9.6, stock=11.9, db=14.35)
F0, F1 = 1.4, 15.25


def main():
    s = Seq("h18_tt_job_huy_don")
    s.part("job", "control", ":PaymentExpiry\nJob", X["job"])
    s.part("svc", "control", ":ShopOrder\nService", X["svc"])
    s.part("gw", "control", ":PayosGateway", X["gw"])
    s.part("payos", "actor", "Cổng payOS", X["payos"])
    s.part("stock", "control", ":ProductStock\nService", X["stock"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.activate("job")
    s.self_call("job", "run()\n(mỗi 60 giây)")
    s.call("job", "svc", "expireOverdue()")
    s.call("svc", "db", "SELECT shop_order WHERE\nstatus = PENDING_PAYMENT\nAND payment_expires_at < now")
    s.ret("db", "svc", "đơn quá hạn")
    s.frame("loop", "[mỗi đơn quá hạn]", F0, F1)
    s.call("svc", "gw", "getStatus(payosOrderCode)")
    s.call("gw", "payos", "GET /v2/payment-\nrequests/{id}")
    s.ret("payos", "gw", "status, amount")
    s.ret("gw", "svc", "PaymentLinkStatus")
    s.frame("alt", "[PAID, đúng tiền]", F0 + 0.15, F1 - 0.15)
    s.call("svc", "db", "UPDATE shop_order SET\nstatus = PLACED, paid_time\nWHERE status = PENDING_PAYMENT")
    s.ret("db", "svc")
    s.else_("[CANCELLED trên cổng]")
    s.call("svc", "db", "UPDATE shop_order SET\nstatus = CANCELLED (CUSTOMER)")
    s.ret("db", "svc", "số dòng")
    s.self_call("svc", "hoàn kho\n(như dưới)")
    s.else_("[EXPIRED hoặc quá hạn]")
    s.call("svc", "gw", "cancelLink(payosOrderCode)")
    s.call("gw", "payos", "POST /v2/payment-\nrequests/{id}/cancel")
    s.ret("payos", "gw")
    s.ret("gw", "svc")
    s.call("svc", "db", "UPDATE shop_order SET\nstatus = CANCELLED (SYSTEM)\nWHERE status = PENDING_PAYMENT")
    s.ret("db", "svc", "số dòng")
    s.call("svc", "db", "SELECT shop_order_item")
    s.ret("db", "svc", "dòng đơn")
    s.frame("loop", "[mỗi dòng đơn]", F0 + 0.3, F1 - 0.3)
    s.call("svc", "stock", "increase(sizeId, qty)")
    s.call("stock", "db", "UPDATE product_size\nSET stock = stock + qty")
    s.ret("db", "stock")
    s.ret("stock", "svc")
    s.end()
    s.end()
    s.end()
    s.ret("svc", "job", "PaymentExpiryResult")
    s.deactivate("job")
    return s.render()


if __name__ == "__main__":
    run(main)
