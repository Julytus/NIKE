"""Tuần tự — Đặt hàng COD: ShopOrderService.create (một transaction READ_COMMITTED; lỗi thì rollback cả kho lẫn đơn)."""
from common import run
from seqdiag import Seq

X = dict(kh=0.8, page=3.6, ctl=5.65, svc=7.7, cart=9.75, stock=11.8, db=14.4)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h14_tt_dat_hang_cod")
    s.part("kh", "actor", "Khách hàng", X["kh"])
    s.part("page", "boundary", ":CheckoutPage", X["page"])
    s.part("ctl", "control", ":ShopOrder\nController", X["ctl"])
    s.part("svc", "control", ":ShopOrder\nService", X["svc"])
    s.part("cart", "control", ":CartService", X["cart"])
    s.part("stock", "control", ":ProductStock\nService", X["stock"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("kh", "page", "nhập giao hàng,\nchọn COD, bấm Place Order")
    s.call("page", "ctl", "POST /shop-order/create\n{items, người nhận, COD}")
    s.call("ctl", "svc", "create(userId, request)")
    s.self_call("svc", "kiểm tra items, tên, SĐT,\nđịa chỉ, phương thức")
    s.call("svc", "cart", "check(items)")
    s.call("cart", "db", "SELECT product_size\nJOIN product")
    s.ret("db", "cart", "dòng size")
    s.ret("cart", "svc", "CartCheck")
    s.frame("alt", "[không hợp lệ]", F0, F1)
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[hợp lệ]")
    s.frame("loop", "[mỗi dòng giỏ]", F0 + 0.15, F1 - 0.15)
    s.call("svc", "stock", "decrease(sizeId, qty)")
    s.call("stock", "db", "UPDATE product_size\nSET stock = stock − qty\nWHERE stock ≥ qty")
    s.ret("db", "stock", "số dòng")
    s.ret("stock", "svc", "true / false")
    s.end()
    s.frame("alt", "[trừ kho lỗi]", F0 + 0.15, F1 - 0.15)
    s.ret("svc", "ctl", "lỗi 400, rollback", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[trừ kho đủ]")
    s.call("svc", "db", "INSERT shop_order (PLACED)")
    s.ret("db", "svc", "id")
    s.call("svc", "db", "UPDATE shop_order SET code")
    s.ret("db", "svc")
    s.call("svc", "db", "INSERT shop_order_item")
    s.ret("db", "svc")
    s.ret("svc", "ctl", "ShopOrder")
    s.ret("ctl", "page", "200 ShopOrder")
    s.self_call("page", "xoá dòng khỏi giỏ, chuyển\n/checkout/result/{code}")
    s.end()
    s.end()
    s.ret("page", "kh")
    return s.render()


if __name__ == "__main__":
    run(main)
