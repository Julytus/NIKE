"""Use case phân rã — nhóm 1: Xác thực tài khoản (AccountController, AuthController)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 8.5
CX, RX = 7.0, 11.4
B = -1.1          # dời toàn bộ theo chiều dọc


def main():
    d = UCDiagram(W, H, "h05_uc_xac_thuc")
    d.boundary(2.8, 0.3, 13.2, H - 0.3, "Nhóm 1. Xác thực tài khoản")
    d.actor("kvl", 1.4, 8.1 + B, "Khách\nvãng lai")
    d.actor("kh", 1.4, 4.0 + B, "Khách hàng")
    d.actor("qtv", 14.35, 5.0 + B, "Quản trị viên")
    d.gen("kh", "kvl")

    d.uc("reg", CX, 8.0 + B, "Đăng ký tài khoản")
    d.uc("login", CX, 6.6 + B, "Đăng nhập")
    d.uc("lock", CX, 5.2 + B, "Khoá đăng nhập tạm thời", w=3.5)
    d.uc("refresh", CX, 3.6 + B, "Làm mới token")
    d.uc("logout", CX, 2.4 + B, "Đăng xuất")
    d.uc("email", RX, 7.3 + B, "Kiểm tra email")

    d.assoc("kvl", "R", "reg", "L")
    d.assoc("kvl", "R", "login", "L")
    d.assoc("kh", "R", "refresh", "L")
    d.assoc("kh", "R", "logout", "L")
    d.assoc("qtv", "L", "login", "R")
    d.assoc("qtv", "L", "refresh", "R")
    d.assoc("qtv", "L", "logout", "R")

    d.include("reg", 15, "email", 160, at=(9.3, 8.02 + B), va="bottom")
    d.include("login", 20, "email", 200, at=(9.05, 7.22 + B))
    d.extend("lock", "T", "login", "B", at=(CX + 0.1, 5.9 + B), ha="left")
    return d.save()


if __name__ == "__main__":
    run(main)
