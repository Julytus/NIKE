"""Tuần tự — QTV chuyển trạng thái đơn: ShopOrderAdminController.changeStatus -> ShopOrderService.changeStatus."""
from common import run
from seqdiag import Seq

X = dict(qtv=0.85, page=3.4, ctl=5.6, us=7.75, svc=9.85, stock=11.7, db=14.4)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h20_tt_qtv_chuyen_trang_thai")
    s.part("qtv", "actor", "Quản trị viên", X["qtv"])
    s.part("page", "boundary", ":OrderDetail\nActions", X["page"])
    s.part("ctl", "control", ":ShopOrderAdmin\nController", X["ctl"])
    s.part("us", "control", ":UserService", X["us"])
    s.part("svc", "control", ":ShopOrder\nService", X["svc"])
    s.part("stock", "control", ":ProductStock\nService", X["stock"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("qtv", "page", "chọn trạng thái\nmới, xác nhận")
    s.call("page", "ctl", "POST /shop-order/\nstatus/{id} {status}")
    s.call("ctl", "us", "checkPermission\n(userId, URI, UPDATE)")
    s.call("us", "db", "SELECT role, permission,\nresource")
    s.ret("db", "us", "quyền")
    s.ret("us", "ctl", "User")
    s.frame("alt", "[không có quyền]", F0, F1)
    s.ret("ctl", "page", "403 + message", keep=True)
    s.else_("[có quyền]")
    s.call("ctl", "svc", "changeStatus(id, status)")
    s.call("svc", "db", "SELECT shop_order WHERE id")
    s.ret("db", "svc", "đơn")
    s.self_call("svc", "validateTransition\n(from, to)")
    s.frame("alt", "[sai luồng]", F0 + 0.15, F1 - 0.1)
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[hợp lệ]")
    s.call("svc", "db", "UPDATE shop_order SET status\nWHERE status = from")
    s.ret("db", "svc", "số dòng")
    s.self_call("svc", "nếu 0 dòng: SELECT … FOR UPDATE,\nkiểm lại rồi UPDATE lần 2")
    s.frame("opt", "[CANCELLED]", F0 + 0.3, F1 - 0.2)
    s.call("svc", "db", "SELECT shop_order_item")
    s.ret("db", "svc", "dòng đơn")
    s.frame("loop", "[mỗi dòng đơn]", F0 + 0.45, F1 - 0.3)
    s.call("svc", "stock", "increase(sizeId, qty)")
    s.call("stock", "db", "UPDATE product_size\nSET stock = stock + qty")
    s.ret("db", "stock")
    s.ret("stock", "svc")
    s.end()
    s.end()
    s.ret("svc", "ctl", "ShopOrder")
    s.ret("ctl", "page", "200 ShopOrder")
    s.self_call("page", "cập nhật trạng thái\nvà nút thao tác")
    s.end()
    s.end()
    s.ret("page", "qtv")
    return s.render()


if __name__ == "__main__":
    run(main)
