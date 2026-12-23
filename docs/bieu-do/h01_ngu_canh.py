"""Biểu đồ ngữ cảnh (DeMarco–Yourdon): hệ thống là một hình tròn số 0, bốn tác nhân ngoài ở hai cột."""
import math

from common import Canvas, run

W, H = 15.5, 9.4
CX, CY, R = W / 2, 4.7, 1.65
BOX_W, BOX_H = 2.4, 1.5
GAP = 0.45        # nửa khoảng cách giữa hai mũi tên của một tác nhân


def on_circle(deg):
    a = math.radians(deg)
    return CX + R * math.cos(a), CY + R * math.sin(a)


def actor(c, side, yc, name, flow_in, flow_out, top):
    """side: 'L' | 'R'. top=True: tác nhân ở hàng trên. flow_in: tác nhân → hệ thống; flow_out: hệ thống → tác nhân."""
    x = 0.2 if side == "L" else W - 0.2 - BOX_W
    c.rect(x, yc - BOX_H / 2, BOX_W, BOX_H, name, weight="bold")
    edge = x + BOX_W if side == "L" else x
    sgn = 1 if side == "L" else -1
    y_hi, y_lo = yc + GAP, yc - GAP
    # Đường xa tâm (hàng trên: đường trên; hàng dưới: đường dưới) bẻ muộn hơn và vào điểm xa hơn trên vòng tròn.
    if top:
        far_y, near_y = y_hi, y_lo
        far_deg, near_deg = (115, 145) if side == "L" else (65, 35)
    else:
        far_y, near_y = y_lo, y_hi
        far_deg, near_deg = (245, 215) if side == "L" else (295, 325)
    bend_far = CX - sgn * 1.55
    bend_near = CX - sgn * 1.85
    paths = {
        far_y: [(edge, far_y), (bend_far, far_y), on_circle(far_deg)],
        near_y: [(edge, near_y), (bend_near, near_y), on_circle(near_deg)],
    }
    # Đường trên mang luồng vào, đường dưới mang luồng ra.
    p_in, p_out = paths[y_hi], paths[y_lo]
    o1 = c.line(p_in, head="filled")
    o2 = c.line(list(reversed(p_out)), head="filled")
    lx = (edge + (CX - sgn * 1.85)) / 2
    c.text(lx, y_hi + 0.06, flow_in, size=8, va="bottom", owner=o1)
    c.text(lx, y_lo + 0.06, flow_out, size=8, va="bottom", owner=o2)


def main():
    c = Canvas(W, H, "h01_ngu_canh")
    c.circle(CX, CY, R)
    c.text(CX, CY + 0.9, "0", size=10, weight="bold")
    c.ax.plot([CX - 1.2, CX + 1.2], [CY + 0.55, CY + 0.55], color="black", lw=0.8, zorder=5)
    c.text(CX, CY - 0.15, "Hệ thống\ncửa hàng giày\nNike", size=10, weight="bold")

    actor(c, "L", 7.75, "Khách vãng lai",
          "Từ khoá, bộ lọc, size,\nsố lượng, thông tin\nđăng ký", "Thông tin giày, kết\nquả kiểm tra giỏ", top=True)
    actor(c, "L", 1.65, "Khách hàng",
          "Thông tin đăng nhập,\ngiao hàng, giày yêu\nthích, yêu cầu huỷ", "Token, đơn hàng, link\nthanh toán, yêu thích",
          top=False)
    actor(c, "R", 7.75, "Quản trị viên",
          "Trạng thái đơn, giày,\nảnh, tài khoản, quyền", "Danh sách giày, đơn,\nngười dùng, thống kê",
          top=True)
    actor(c, "R", 1.65, "Cổng thanh\ntoán payOS",
          "Kết quả thanh toán,\ntrạng thái link", "Yêu cầu tạo link,\nyêu cầu huỷ link", top=False)
    return c.save()


if __name__ == "__main__":
    run(main)
