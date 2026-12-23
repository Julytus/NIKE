"""Tuần tự — QTV khoá tài khoản: UserAdminController.status -> UserAdminService.setStatus (thu hồi refresh token)."""
from common import run
from seqdiag import Seq

X = dict(qtv=0.85, page=3.5, ctl=5.9, svc=8.4, rt=11.0, db=14.3)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h23_tt_khoa_nguoi_dung")
    s.part("qtv", "actor", "Quản trị viên", X["qtv"])
    s.part("page", "boundary", ":UserLockDialog", X["page"])
    s.part("ctl", "control", ":UserAdmin\nController", X["ctl"])
    s.part("svc", "control", ":UserAdmin\nService", X["svc"])
    s.part("rt", "control", ":RefreshToken\nService", X["rt"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("qtv", "page", "bấm Lock,\nxác nhận")
    s.call("page", "ctl", "POST /user/status/{id}\n{active: 0}")
    s.self_call("ctl", "checkPermission(UPDATE)")
    s.call("ctl", "svc", "setStatus(actor, id, request)")
    s.call("svc", "db", "SELECT user_app WHERE id")
    s.ret("db", "svc", "User")
    s.frame("alt", "[tự khoá mình]", F0, F1)
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[đích là operator]")
    s.ret("svc", "ctl", "lỗi 403", keep=True)
    s.ret("ctl", "page", "403 + message", keep=True)
    s.else_("[được phép]")
    s.call("svc", "db", "UPDATE user_app\nSET active = 0")
    s.ret("db", "svc")
    s.call("svc", "rt", "revokeAll(userId)")
    s.call("rt", "db", "DELETE refresh_token\nWHERE user_id")
    s.ret("db", "rt")
    s.ret("rt", "svc")
    s.self_call("svc", "evict(userId):\nxoá cache quyền")
    s.call("svc", "db", "SELECT user_app WHERE id")
    s.ret("db", "svc", "User")
    s.ret("svc", "ctl", "UserAdminView")
    s.ret("ctl", "page", "200 + tài khoản")
    s.self_call("page", "đóng hộp thoại,\nhiện Locked")
    s.end()
    s.ret("page", "qtv")
    return s.render()


if __name__ == "__main__":
    run(main)
