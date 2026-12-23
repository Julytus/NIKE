"""DFD mức đỉnh (DeMarco–Yourdon). 8 tiến trình ứng 8 nhóm của BFD, 7 kho dữ liệu, 4 tác nhân ngoài.

Bố cục: tiến trình xếp hai cột (trái: phía khách, phải: phía quản trị và đơn của tôi), kho dữ liệu nằm ở khe giữa
các hàng, tác nhân ở hai mép. Tác nhân vẽ lặp có gạch chéo ở góc dưới phải; kho D3 vẽ lặp có thêm một vạch đứng.
Luồng hai đầu mũi tên = tiến trình vừa đọc vừa ghi kho đó.
"""
import math

from common import Canvas, run

W = 15.5
R = 0.92
XL, XR = 5.6, W - 5.6
AW, AH = 2.0, 1.1           # kích thước tác nhân
AXL, AXR = 0.15, W - 0.15 - 2.0
SH = 1.15                   # chiều cao kho
FSL = 7.5                   # cỡ chữ nhãn luồng

ROW4 = 3.2
ROW3 = ROW4 + 5.6
ROW2 = ROW3 + 4.1
ROW1 = ROW2 + 5.6
H = ROW1 + 3.35


def circ(cx, cy, deg):
    a = math.radians(deg)
    return cx + R * math.cos(a), cy + R * math.sin(a)


def circ_y(cx, cy, y, side):
    """Điểm trên vòng tròn ở độ cao y, phía side (-1 trái, +1 phải)."""
    dx = math.sqrt(R * R - (y - cy) ** 2)
    return cx + side * dx, y


def circ_x(cx, cy, x, up):
    dy = math.sqrt(R * R - (x - cx) ** 2)
    return x, cy + (dy if up else -dy)


class DFD:
    def __init__(self):
        self.c = Canvas(W, H, "h03_dfd")

    def proc(self, cx, cy, num, name):
        c = self.c
        o = c.circle(cx, cy, R)
        c.text(cx, cy + 0.5, num, size=8.5, weight="bold", owner=o)
        half = math.sqrt(R * R - 0.25 ** 2) - 0.02
        c.ax.plot([cx - half, cx + half], [cy + 0.25, cy + 0.25], color="black", lw=0.8, zorder=5)
        c.text(cx, cy - 0.27, name, size=FSL, owner=o, ls=1.05)

    def actor(self, x, yc, name, dup=False):
        c = self.c
        o = c.rect(x, yc - AH / 2, AW, AH, name, size=8, weight="bold")
        if dup:
            x1, y0 = x + AW, yc - AH / 2
            c.ax.plot([x1 - 0.32, x1], [y0, y0 + 0.32], color="black", lw=0.8, zorder=5)
        return o

    def store(self, x0, x1, yc, sid, name, tables, dup=False):
        c = self.c
        o = c.new_owner()
        top, bot = yc + SH / 2, yc - SH / 2
        kw = dict(color="black", lw=0.8, zorder=4)
        c.ax.plot([x0, x1], [top, top], **kw)
        c.ax.plot([x0, x1], [bot, bot], **kw)
        c.ax.plot([x0 + 0.62, x0 + 0.62], [bot, top], **kw)
        c.ax.plot([x0, x0], [bot, top], **kw)
        if dup:
            c.ax.plot([x0 + 0.14, x0 + 0.14], [bot, top], **kw)
        for p, q in (((x0, top), (x1, top)), ((x0, bot), (x1, bot))):
            c._seg(p, q, o, "edge")
        c.text(x0 + 0.38 if dup else x0 + 0.31, yc, sid, size=8, weight="bold", owner=o)
        mid = (x0 + 0.62 + x1) / 2
        c.text(mid, yc + 0.27, name, size=8, weight="bold", owner=o)
        c.text(mid, yc - 0.2, tables, size=7, style="italic", owner=o, ls=1.0)
        return top, bot

    def flow(self, pts, label, at, ha="center", va="bottom", both=False):
        o = self.c.line(pts, head="filled", tail="filled" if both else None, size=0.2)
        self.c.text(at[0], at[1], label, size=FSL, ha=ha, va=va, owner=o, ls=1.05)
        return o

    # ---- tác nhân một hàng, 2 luồng thẳng ngang ----
    def pair_side(self, side, cy, cx, lab_in, lab_out, dy=0.0):
        """Hai đường ngang tác nhân ↔ tiến trình ở độ cao cy+dy±0.4 (đường trên: vào tiến trình)."""
        s = -1 if side == "L" else 1
        edge = AXL + AW if side == "L" else AXR
        y_hi, y_lo = cy + dy + 0.4, cy + dy - 0.4
        p_hi = circ_y(cx, cy, y_hi, s) if abs(y_hi - cy) < R - 0.05 else None
        p_lo = circ_y(cx, cy, y_lo, s) if abs(y_lo - cy) < R - 0.05 else None
        return edge, y_hi, y_lo, p_hi, p_lo, s


def main():
    d = DFD()
    c = d.c
    lx_l = AXL + AW + 0.12            # mép trái nhãn phía trái
    lx_r = AXR - 0.12                 # mép phải nhãn phía phải

    # ---------------- kho dữ liệu ----------------
    d1t, d1b = d.store(3.6, 11.9, ROW1 + 2.05, "D1", "Tài khoản", "user_app, refresh_token")
    d2t, d2b = d.store(7.2, 12.3, ROW1 - 2.1, "D2", "Phân quyền", "role, permission, resource, module")
    d7t, d7b = d.store(7.2, 12.3, ROW1 - 3.5, "D7", "Kho ảnh", "bucket MinIO (ảnh giày)")
    d3t, d3b = d.store(3.3, 12.2, ROW2 - 2.05, "D3", "Sản phẩm",
                       "product, product_category, product_image, product_size")
    d6t, d6b = d.store(3.0, 7.7, ROW3 - 1.95, "D6", "Giỏ hàng", "localStorage nike.cart\n(trình duyệt)")
    d4t, d4b = d.store(6.75, 11.0, ROW3 - 3.35, "D4", "Đơn hàng", "shop_order, shop_order_item")
    e3t, e3b = d.store(2.9, 8.85, ROW4 - 2.15, "D3", "Sản phẩm",
                       "product, product_category,\nproduct_image, product_size", dup=True)
    d5t, d5b = d.store(9.35, 12.9, ROW4 - 2.15, "D5", "Yêu thích", "favorite")

    # ---------------- tiến trình ----------------
    d.proc(XL, ROW1, "1.0", "Xác thực\ntài khoản")
    d.proc(XR, ROW1, "8.0", "Quản trị người\ndùng, quyền")
    d.proc(XL, ROW2, "2.0", "Tra cứu\ngiày")
    d.proc(XR, ROW2, "6.0", "Quản lý\ngiày")
    d.proc(XL, ROW3, "3.0", "Quản lý\ngiỏ hàng")
    d.proc(XR, ROW3, "7.0", "Quản lý đơn\nvà thống kê")
    d.proc(XL, ROW4, "4.0", "Đặt hàng và\nthanh toán")
    d.proc(XR, ROW4, "5.0", "Quản lý yêu\nthích, đơn")

    # ---------------- tác nhân + luồng ----------------
    eL, eR = AXL + AW, AXR

    def straight(side, cx, cy, y, label, into, upper_label=True):
        s = -1 if side == "L" else 1
        edge = eL if side == "L" else eR
        p = circ_y(cx, cy, y, s)
        pts = [(edge, y), p] if into else [p, (edge, y)]
        at = (lx_l, y + 0.05) if side == "L" else (lx_r, y + 0.05)
        d.flow(pts, label, at, ha="left" if side == "L" else "right")

    def bent(side, cx, cy, y, deg, bend_x, label, into):
        edge = eL if side == "L" else eR
        p = circ(cx, cy, deg)
        pts = [(edge, y), (bend_x, y), p]
        if not into:
            pts = list(reversed(pts))
        at = (lx_l, y + 0.05) if side == "L" else (lx_r, y + 0.05)
        d.flow(pts, label, at, ha="left" if side == "L" else "right")

    # Hàng 1 — 1.0: Khách vãng lai (trên, 1 luồng), Khách hàng (dưới, 2 luồng); 8.0: Quản trị viên
    d.actor(AXL, ROW1 + 1.0, "Khách\nvãng lai")
    bent("L", XL, ROW1, ROW1 + 1.0, 128, 4.35, "Thông tin\nđăng ký", into=True)
    d.actor(AXL, ROW1 - 1.0, "Khách hàng")
    straight("L", XL, ROW1, ROW1 - 0.6, "Thông tin\nđăng nhập", into=True)
    bent("L", XL, ROW1, ROW1 - 1.4, 238, 4.35, "Token\nđăng nhập", into=False)
    d.actor(AXR, ROW1, "Quản trị viên")
    straight("R", XR, ROW1, ROW1 + 0.4, "Tài khoản,\nchức vụ, quyền", into=True)
    straight("R", XR, ROW1, ROW1 - 0.4, "Danh sách\nngười dùng", into=False)

    # Hàng 2 — 2.0: Khách vãng lai (lặp); 6.0: Quản trị viên (lặp)
    d.actor(AXL, ROW2, "Khách\nvãng lai", dup=True)
    straight("L", XL, ROW2, ROW2 + 0.4, "Từ khoá,\nbộ lọc", into=True)
    straight("L", XL, ROW2, ROW2 - 0.4, "Danh sách,\nchi tiết giày", into=False)
    d.actor(AXR, ROW2, "Quản trị viên", dup=True)
    straight("R", XR, ROW2, ROW2 + 0.4, "Thông tin\ngiày, ảnh", into=True)
    straight("R", XR, ROW2, ROW2 - 0.4, "Danh sách\ngiày", into=False)

    # Hàng 3 — 3.0: Khách vãng lai (lặp); 7.0: Quản trị viên (lặp)
    d.actor(AXL, ROW3, "Khách\nvãng lai", dup=True)
    straight("L", XL, ROW3, ROW3 + 0.4, "Size,\nsố lượng", into=True)
    straight("L", XL, ROW3, ROW3 - 0.4, "Giỏ hàng\nđã kiểm tra", into=False)
    d.actor(AXR, ROW3, "Quản trị viên", dup=True)
    straight("R", XR, ROW3, ROW3 + 0.4, "Trạng thái\nđơn mới", into=True)
    straight("R", XR, ROW3, ROW3 - 0.4, "Danh sách\nđơn, thống kê", into=False)

    # Hàng 4 — 4.0: Khách hàng (lặp, trên) + payOS (dưới); 5.0: Khách hàng (lặp, trên) + payOS (lặp, dưới)
    d.actor(AXL, ROW4 + 1.0, "Khách hàng", dup=True)
    bent("L", XL, ROW4, ROW4 + 1.4, 122, 4.35, "Thông tin\ngiao hàng", into=True)
    straight("L", XL, ROW4, ROW4 + 0.6, "Đơn hàng, link\nthanh toán", into=False)
    d.actor(AXL, ROW4 - 1.0, "Cổng thanh\ntoán payOS")
    straight("L", XL, ROW4, ROW4 - 0.6, "Kết quả\nthanh toán", into=True)
    bent("L", XL, ROW4, ROW4 - 1.4, 238, 4.35, "Yêu cầu tạo,\nhuỷ link", into=False)
    d.actor(AXR, ROW4 + 1.0, "Khách hàng", dup=True)
    bent("R", XR, ROW4, ROW4 + 1.4, 58, W - 4.35, "Giày yêu thích,\nyêu cầu huỷ", into=True)
    straight("R", XR, ROW4, ROW4 + 0.6, "Yêu thích,\nđơn của tôi", into=False)
    d.actor(AXR, ROW4 - 1.0, "Cổng thanh\ntoán payOS", dup=True)
    bent("R", XR, ROW4, ROW4 - 1.0, 312, W - 4.35, "Yêu cầu\nhuỷ link", into=False)

    # ---------------- luồng tiến trình ↔ kho ----------------
    def vflow(x, y_from, y_to, label, side, both=False, ya=None):
        """Đường đứng từ y_from tới y_to; nhãn bên trái (side=-1) hoặc phải (+1)."""
        ym = (y_from + y_to) / 2 if ya is None else ya
        at = (x - 0.1, ym) if side < 0 else (x + 0.1, ym)
        d.flow([(x, y_from), (x, y_to)], label, at, ha="right" if side < 0 else "left", va="center", both=both)

    # 1.0 ↔ D1, 8.0 ↔ D1, 8.0 ↔ D2
    vflow(XL, ROW1 + R, d1b, "Tài khoản,\nrefresh token", +1, both=True)
    vflow(XR, ROW1 + R, d1b, "Tài khoản", -1, both=True)
    vflow(XR, ROW1 - R, d2t, "Chức vụ,\nquyền", -1, both=True)
    # 6.0 → D7, 6.0 ↔ D3
    vflow(XR, ROW2 + R, d7b, "Tệp ảnh", -1)
    vflow(XR, ROW2 - R, d3t, "Thông tin giày", -1, both=True)
    # D3 → 2.0, D3 → 3.0, 7.0 → D3
    vflow(XL, d3t, ROW2 - R, "Thông tin giày", +1)
    vflow(XL, d3b, ROW3 + R, "Giá, tồn kho", +1)
    vflow(XR, ROW3 + R, d3b, "Tồn kho\nhoàn trả", -1)
    # 3.0 ↔ D6, 7.0 ↔ D4
    vflow(XL, ROW3 - R, d6t, "Dòng giỏ hàng", +1, both=True)
    vflow(XR, ROW3 - R, d4t, "Đơn hàng", -1, both=True)
    # 4.0: D6 → 4.0, 4.0 ↔ D4, 4.0 ↔ D3 (lặp)
    x6 = 5.95
    vflow(x6, d6b, circ_x(XL, ROW4, x6, True)[1], "Dòng giỏ\nhàng", -1)
    x4 = 7.15
    p4 = circ(XL, ROW4, 22)
    o = d.c.line([(p4[0], p4[1]), (x4, p4[1]), (x4, d4b)], head="filled", tail="filled", size=0.2)
    c.text(x4 + 0.1, (p4[1] + d4b) / 2, "Đơn hàng", size=FSL, ha="left", va="center", owner=o)
    vflow(XL, ROW4 - R, e3t, "Giá, tồn kho", +1, both=True)
    # 5.0: 5.0 ↔ D4, 5.0 ↔ D5, 5.0 → D3 (lặp)
    vflow(XR, ROW4 + R, d4b, "Đơn hàng", -1, both=True)
    vflow(XR, ROW4 - R, d5t, "Yêu thích", +1, both=True)
    p5 = circ(XR, ROW4, 215)
    o = d.c.line([p5, (8.4, p5[1]), (8.4, e3t)], head="filled", size=0.2)
    c.text(8.5, (p5[1] + e3t) / 2 - 0.02, "Tồn kho\nhoàn trả", size=FSL, ha="left", va="center", owner=o)
    return c.save()


if __name__ == "__main__":
    run(main)
