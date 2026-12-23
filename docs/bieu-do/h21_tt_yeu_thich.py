"""Tuần tự — Thêm / bỏ yêu thích: FavoriteButton (useFavorite.toggle) -> FavoriteController -> FavoriteService."""
from common import run
from seqdiag import Seq

X = dict(kh=0.8, page=3.6, ctl=6.1, svc=8.6, cat=10.95, db=14.3)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h21_tt_yeu_thich")
    s.part("kh", "actor", "Khách hàng", X["kh"])
    s.part("page", "boundary", ":FavoriteButton", X["page"])
    s.part("ctl", "control", ":Favorite\nController", X["ctl"])
    s.part("svc", "control", ":Favorite\nService", X["svc"])
    s.part("cat", "control", ":ProductCatalog\nService", X["cat"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("kh", "page", "bấm Favourite")
    s.frame("alt", "[chưa đăng nhập]", F0, F1)
    s.self_call("page", "ghi nike.pendingFavorite,\nchuyển /signin")
    s.else_("[chưa thích]")
    s.call("page", "ctl", "POST /favorite/add\n{productId}")
    s.call("ctl", "svc", "add(userId, productId)")
    s.call("svc", "cat", "isPublished(productId)")
    s.call("cat", "db", "SELECT product WHERE\nid, status = PUBLISHED")
    s.ret("db", "cat")
    s.ret("cat", "svc", "true / false")
    s.frame("alt", "[không bán]", F0 + 0.15, F1 - 0.15)
    s.ret("svc", "ctl", "lỗi 404", keep=True)
    s.ret("ctl", "page", "404 + message", keep=True)
    s.else_("[đang bán]")
    s.call("svc", "db", "INSERT IGNORE favorite\n(user_id, product_id)")
    s.ret("db", "svc")
    s.call("svc", "db", "SELECT favorite")
    s.ret("db", "svc", "Favorite")
    s.ret("svc", "ctl", "Favorite")
    s.ret("ctl", "page", "200 Favorite")
    s.end()
    s.else_("[đã thích]")
    s.call("page", "ctl", "POST /favorite/remove\n{productId}")
    s.call("ctl", "svc", "remove(userId, productId)")
    s.call("svc", "db", "DELETE favorite WHERE\nuser_id AND product_id")
    s.ret("db", "svc")
    s.ret("svc", "ctl", "true")
    s.ret("ctl", "page", "200 true")
    s.end()
    s.ret("page", "kh", "tim tô đen / rỗng")
    return s.render()


if __name__ == "__main__":
    run(main)
