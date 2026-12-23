"""Hoạt động — Đăng nhập / đăng ký nhập email trước: SignInPage (EmailStep, PasswordStep, JoinStep)."""
from common import run
from actdiag import Act

K, S, R = 3.0, 8.0, 12.6


def main():
    a = Act("h27_hd_dang_nhap", [("Khách hàng", 5.6), ("Hệ thống", 9.9)], 14.1)
    a.start("s", K, 1.1)
    a.act("a1", K, 2.05, "Nhập email,\nbấm Continue")
    a.act("a2", S, 2.05, "Kiểm tra email\n(check-email)")
    a.dec("d1", S, 3.25)
    # Đăng nhập
    a.dec("m2", K, 4.3)
    a.act("a3", K, 5.35, "Nhập mật khẩu,\nbấm Sign In")
    a.act("a5", S, 5.35, "Kiểm số lần sai, mật khẩu,\ntrạng thái tài khoản")
    a.dec("d2", S, 6.6)
    a.act("a8", K, 6.6, "Xem lỗi,\nnhập lại")
    a.act("a7", 11.9, 6.6, "Báo lỗi\n429 / 403")
    a.final("e2", 11.9, 7.65)
    a.act("a9", S, 7.85, "Cấp token")
    # Đăng ký
    a.act("a4", K, 9.5, "Nhập họ tên,\nmật khẩu, đồng ý\nđiều khoản")
    a.act("a6", 7.6, 9.5, "Tạo tài khoản\n(register)")
    a.dec("d3", 7.6, 10.65)
    a.act("a10", 10.3, 10.65, "Báo lỗi")
    a.final("e3", 11.75, 10.65)
    a.act("a12", 7.6, 11.75, "Cấp token")
    a.dec("m3", R, 11.75)
    a.act("a13", R, 12.7, "Lưu token, quay\nvề trang trước")
    a.final("e1", R, 13.7)

    a.flow("s", "B", "a1", "T")
    a.flow("a1", "R", "a2", "L")
    a.flow("a2", "B", "d1", "T")
    a.flow("d1", "B", "m2", "R", via=[(S, 4.3)], label="[đã có tài khoản]", at=(S + 0.12, 3.85))
    a.flow("d1", "L", "a4", "L", via=[(0.4, 3.25), (0.4, 9.5)], label="[chưa có]", at=(5.9, 3.03))
    a.flow("m2", "B", "a3", "T")
    a.flow("a3", "R", "a5", "L")
    a.flow("a5", "B", "d2", "T")
    a.flow("d2", "L", "a8", "R", label="[sai mật khẩu]", at=(5.85, 6.38))
    a.flow("a8", "L", "m2", "L", via=[(1.3, 6.6), (1.3, 4.3)])
    a.flow("d2", "R", "a7", "L", label="[quá 10 lần sai\n/ bị khoá]", at=(8.4, 6.95))
    a.flow("a7", "B", "e2", "T")
    a.flow("d2", "B", "a9", "T", label="[đúng]", at=(S - 0.12, 7.13), ha="right")
    a.flow("a9", "B", "m3", "T", via=[(S, 8.65), (R, 8.65)])
    a.flow("a4", "R", "a6", "L")
    a.flow("a6", "B", "d3", "T")
    a.flow("d3", "R", "a10", "L", label="[trùng email]", at=(7.9, 10.43))
    a.flow("a10", "R", "e3", "L")
    a.flow("d3", "B", "a12", "T", label="[thành công]", at=(7.48, 11.2), ha="right")
    a.flow("a12", "R", "m3", "L")
    a.flow("m3", "B", "a13", "T")
    a.flow("a13", "B", "e1", "T")
    return a.save()


if __name__ == "__main__":
    run(main)
