"""Biểu đồ phân rã chức năng (BFD): gốc là hệ thống, cấp 1 là 8 nhóm, cấp 2 là chức năng con (lấy theo API thật)."""
from common import Canvas, run

GROUPS = [
    ("1. Xác\nthực\ntài khoản", ["Kiểm tra\nemail", "Đăng ký", "Đăng nhập", "Làm mới\ntoken", "Đăng xuất"]),
    ("2. Tra\ncứu giày", ["Xem danh\nmục", "Xem giày\nmới", "Gợi ý\ntìm kiếm", "Lọc danh\nsách giày", "Xem chi\ntiết giày",
                       "Xem giày\nliên quan"]),
    ("3. Quản\nlý giỏ\nhàng", ["Thêm vào\ngiỏ", "Sửa số\nlượng", "Xoá dòng\nkhỏi giỏ", "Kiểm tra\ngiỏ hàng"]),
    ("4. Đặt hàng\nvà thanh\ntoán", ["Đặt hàng\nCOD", "Đặt hàng\npayOS", "Kiểm tra\nthanh toán", "Nhận\nwebhook\npayOS",
                                  "Huỷ đơn\nquá hạn trả"]),
    ("5. Yêu thích\nvà đơn\ncủa tôi", ["Thêm\nyêu thích", "Bỏ\nyêu thích", "Xem danh\nsách\nyêu thích", "Xem đơn\ncủa tôi",
                                    "Xem chi\ntiết đơn", "Huỷ đơn"]),
    ("6. Quản\nlý giày", ["Xem danh\nsách giày", "Thêm, sửa\ngiày", "Tải ảnh lên", "Sắp xếp,\nxoá ảnh", "Ẩn, hiện\ngiày"]),
    ("7. Quản lý\nđơn và\nthống kê", ["Lọc đơn\nhàng", "Đếm đơn\ntheo trạng\nthái", "Xem chi\ntiết đơn",
                                   "Chuyển trạng\nthái đơn", "Xem\ndashboard"]),
    ("8. Người\ndùng và\nphân quyền", ["Xem, tạo,\nsửa người\ndùng", "Khoá, mở\nkhoá\ntài khoản", "Quản lý\nchức vụ",
                                     "Quản lý\ntài nguyên", "Quản lý\nmodule", "Cấp quyền\ncho chức vụ"]),
]

W = 15.5
PITCH = 1.92
GW, GH = 1.8, 1.15
CW, CH, CSTEP = 1.6, 0.95, 1.1
H = 10.6


def main():
    c = Canvas(W, H, "h02_bfd")
    x0 = (W - PITCH * len(GROUPS)) / 2 + (PITCH - GW) / 2
    root_y = H - 0.3 - 0.85
    c.rect(W / 2 - 3.4, root_y, 6.8, 0.85, "HỆ THỐNG CỬA HÀNG GIÀY NIKE", size=9.5, weight="bold")
    bus_y = root_y - 0.45
    gy = bus_y - 0.4 - GH
    centers = [x0 + i * PITCH + GW / 2 for i in range(len(GROUPS))]
    c.line([(W / 2, root_y), (W / 2, bus_y)])
    c.line([(centers[0], bus_y), (centers[-1], bus_y)])
    for i, (name, kids) in enumerate(GROUPS):
        gx = x0 + i * PITCH
        c.line([(centers[i], bus_y), (centers[i], gy + GH)])
        c.rect(gx, gy, GW, GH, name, size=8, weight="bold")
        spine_x = gx + 0.12
        cx = spine_x + 0.12
        last = None
        for j, kid in enumerate(kids):
            ky = gy - 0.25 - CH - j * CSTEP
            c.rect(cx, ky, CW - 0.06, CH, kid, size=7.5)
            c.line([(spine_x, ky + CH / 2), (cx, ky + CH / 2)])
            last = ky + CH / 2
        c.line([(spine_x, gy), (spine_x, last)])
    return c.save()


if __name__ == "__main__":
    run(main)
