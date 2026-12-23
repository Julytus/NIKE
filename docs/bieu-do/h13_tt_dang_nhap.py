"""Tuần tự — Đăng nhập (kiểu nhập email trước): AccountController.checkEmail rồi AuthController.login.
Chỉ có lời gọi đồng bộ (HTTP + gọi hàm), không có hàng đợi."""
from common import run
from seqdiag import Seq

X = dict(kh=0.75, page=3.55, acc=5.55, auth=7.6, la=9.75, us=11.85, db=14.4)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h13_tt_dang_nhap")
    s.part("kh", "actor", "Khách hàng", X["kh"])
    s.part("page", "boundary", ":SignInPage", X["page"])
    s.part("acc", "control", ":Account\nController", X["acc"])
    s.part("auth", "control", ":Auth\nController", X["auth"])
    s.part("la", "control", ":LoginAttempt\nService", X["la"])
    s.part("us", "control", ":UserService", X["us"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("kh", "page", "nhập email")
    s.call("page", "acc", "POST /account/public/\ncheck-email")
    s.call("acc", "us", "getUserByEmail(email)\n(qua AccountService)")
    s.call("us", "db", "SELECT user_app")
    s.ret("db", "us", "user")
    s.ret("us", "acc", "user")
    s.ret("acc", "page", "{email, exists}")
    s.ret("page", "kh", "exists = true: bước mật khẩu\n(false: bước tạo tài khoản)")

    s.call("kh", "page", "nhập mật khẩu")
    s.call("page", "auth", "POST /user/authenticate\n{email, plainPassword}")
    s.call("auth", "us", "getUserByEmail,\ngetUserByPhone")
    s.call("us", "db", "SELECT user_app")
    s.ret("db", "us", "user")
    s.ret("us", "auth", "userDb")
    s.call("auth", "la", "checkNotLocked(email)")
    s.ret("la", "auth")
    s.frame("alt", "[sai ≥ 10 lần/15 phút]", F0, F1)
    s.ret("auth", "page", "429: quá số lần sai", keep=True)
    s.else_("[còn được thử]")
    s.call("auth", "us", "verifyPassword(user, userDb)")
    s.ret("us", "auth")
    s.frame("alt", "[sai mật khẩu]", F0 + 0.15, F1 - 0.15)
    s.call("auth", "la", "onFailure(email)")
    s.ret("la", "auth")
    s.ret("auth", "page", "400: sai email hoặc mật khẩu", keep=True)
    s.else_("[active ≠ 1]")
    s.call("auth", "la", "onSuccess(email)")
    s.ret("la", "auth")
    s.ret("auth", "page", "403: tài khoản bị khoá", keep=True)
    s.else_("[active = 1]")
    s.call("auth", "la", "onSuccess(email)")
    s.ret("la", "auth")
    s.call("auth", "us", "issueTokens(userDb)")
    s.call("us", "db", "DELETE, INSERT\nrefresh_token")
    s.ret("db", "us")
    s.ret("us", "auth", "TokenResponse")
    s.ret("auth", "page", "200 {token, refreshToken}")
    s.self_call("page", "lưu token,\nchuyển trang")
    s.end()
    s.end()
    s.ret("page", "kh")
    return s.render()


if __name__ == "__main__":
    run(main)
