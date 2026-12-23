"""Tuần tự — Kiểm tra giỏ: CartService.check (không ghi DB, chỉ tính lại theo giá / tồn kho hiện tại)."""
from common import run
from seqdiag import Seq

X = dict(kh=0.8, page=3.7, ctl=6.4, svc=9.2, ship=11.8, db=14.4)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h17_tt_kiem_tra_gio")
    s.part("kh", "actor", "Khách hàng", X["kh"])
    s.part("page", "boundary", ":CartPage", X["page"])
    s.part("ctl", "control", ":CartPublic\nController", X["ctl"])
    s.part("svc", "control", ":CartService", X["svc"])
    s.part("ship", "control", ":Shipping\nPolicy", X["ship"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("kh", "page", "mở /cart hoặc\nđổi số lượng")
    s.self_call("page", "đọc giỏ từ\nlocalStorage nike.cart")
    s.call("page", "ctl", "POST /cart/public/check\n[{sizeId, quantity}]")
    s.call("ctl", "svc", "check(items)")
    s.self_call("svc", "validate(items)")
    s.frame("alt", "[giỏ sai quy tắc]", F0, F1)
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[hợp lệ]")
    s.call("svc", "db", "SELECT product_size\nJOIN product\nWHERE id IN (sizeIds)")
    s.ret("db", "svc", "dòng size")
    s.frame("loop", "[mỗi dòng giỏ]", F0 + 0.15, F1 - 0.15)
    s.self_call("svc", "buildLine: AVAILABLE /\nINSUFFICIENT_STOCK /\nOUT_OF_STOCK / UNAVAILABLE")
    s.end()
    s.call("svc", "ship", "feeFor(subtotal)")
    s.ret("ship", "svc", "phí giao hàng")
    s.ret("svc", "ctl", "CartCheck")
    s.ret("ctl", "page", "200 CartCheck")
    s.self_call("page", "hiện trạng thái từng dòng,\ntạm tính, phí, tổng")
    s.end()
    s.ret("page", "kh")
    return s.render()


if __name__ == "__main__":
    run(main)
