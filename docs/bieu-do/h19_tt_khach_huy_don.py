"""Tuần tự — Khách huỷ đơn: ShopOrderService.cancel (đơn PLACED / PENDING_PAYMENT; hoàn kho; đơn payOS chưa trả thì huỷ link)."""
from common import run
from seqdiag import Seq

X = dict(kh=0.8, page=3.4, ctl=5.5, svc=7.6, stock=9.75, gw=11.85, db=14.4)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h19_tt_khach_huy_don")
    s.part("kh", "actor", "Khách hàng", X["kh"])
    s.part("page", "boundary", ":OrderDetail\nPage", X["page"])
    s.part("ctl", "control", ":ShopOrder\nController", X["ctl"])
    s.part("svc", "control", ":ShopOrder\nService", X["svc"])
    s.part("stock", "control", ":ProductStock\nService", X["stock"])
    s.part("gw", "control", ":Payos\nGateway", X["gw"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("kh", "page", "bấm Cancel\nOrder, xác nhận")
    s.call("page", "ctl", "POST /shop-order/\ncancel/{id}")
    s.call("ctl", "svc", "cancel(userId, id)")
    s.call("svc", "db", "SELECT shop_order WHERE id")
    s.ret("db", "svc", "đơn")
    s.frame("alt", "[không thấy đơn]", F0, F1)
    s.ret("svc", "ctl", "lỗi 404", keep=True)
    s.ret("ctl", "page", "404 + message", keep=True)
    s.else_("[đơn của khách]")
    s.call("svc", "db", "UPDATE shop_order SET\nstatus = CANCELLED (CUSTOMER)\nWHERE status IN (PLACED,\nPENDING_PAYMENT)")
    s.ret("db", "svc", "số dòng")
    s.frame("alt", "[0 dòng]", F0 + 0.15, F1 - 0.15)
    s.call("svc", "db", "SELECT status FOR UPDATE")
    s.ret("db", "svc", "trạng thái hiện tại")
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[1 dòng]")
    s.call("svc", "db", "SELECT shop_order_item")
    s.ret("db", "svc", "dòng đơn")
    s.frame("loop", "[mỗi dòng đơn]", F0 + 0.3, F1 - 0.3)
    s.call("svc", "stock", "increase(sizeId, qty)")
    s.call("stock", "db", "UPDATE product_size\nSET stock = stock + qty")
    s.ret("db", "stock")
    s.ret("stock", "svc")
    s.end()
    s.frame("opt", "[PAYOS chưa trả]", F0 + 0.3, F1 - 0.3)
    s.call("svc", "gw", "cancelLink(payosOrderCode)")
    s.ret("gw", "svc", "(lỗi cổng bỏ qua)")
    s.end()
    s.ret("svc", "ctl", "ShopOrder")
    s.ret("ctl", "page", "200 ShopOrder")
    s.self_call("page", "hiện trạng thái\nCancelled")
    s.end()
    s.end()
    s.ret("page", "kh")
    return s.render()


if __name__ == "__main__":
    run(main)
