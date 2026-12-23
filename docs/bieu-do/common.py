"""Thư viện vẽ dùng chung cho bộ biểu đồ phân tích thiết kế (matplotlib, Times New Roman, 240 dpi).

Toạ độ tính theo cm, gốc ở góc dưới trái, trục y hướng lên. Ảnh xuất đúng kích thước thật (rộng ≤ 15,5 cm),
nên cỡ chữ ghi ở đây (pt) cũng là cỡ chữ khi chèn vào Word ở khổ gốc.

Mỗi hình gọi `Canvas.save()`: hàm này lưu PNG rồi tự kiểm tra
- chữ đè chữ, chữ đè lên hình (đường viền, thanh kích hoạt) hoặc lên đường nối;
- đường nối cắt nhau;
- cỡ chữ nhỏ nhất sau khi thu về 15,5 cm.
"""
from __future__ import annotations

import math
import os
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import Circle, Ellipse, FancyBboxPatch, Polygon, Rectangle  # noqa: E402

plt.rcParams["font.family"] = "Times New Roman"
plt.rcParams["mathtext.fontset"] = "custom"
plt.rcParams["mathtext.rm"] = "Times New Roman"

HERE = os.path.dirname(os.path.abspath(__file__))
IMG_DIR = os.path.join(HERE, "img")
CM = 1 / 2.54
DPI = 240
FS = 8.5          # cỡ chữ thường
FS_SMALL = 7.5    # cỡ chữ nhỏ nhất được dùng
LW = 0.8
MAX_WIDTH_CM = 15.5


class Canvas:
    def __init__(self, width, height, name):
        if width > MAX_WIDTH_CM + 1e-6:
            print(f"[CẢNH BÁO] {name}: rộng {width} cm > {MAX_WIDTH_CM} cm, chữ sẽ bị thu nhỏ")
        self.w, self.h, self.name = width, height, name
        self.fig = plt.figure(figsize=(width * CM, height * CM), dpi=DPI)
        self.ax = self.fig.add_axes([0, 0, 1, 1])
        self.ax.set_xlim(0, width)
        self.ax.set_ylim(0, height)
        self.ax.axis("off")
        self.texts = []      # (Text, owner)
        self.segments = []   # ((x1,y1),(x2,y2), owner, kind)  kind: "edge" (viền hình) | "link" (đường nối)
        self.boxes = []      # (x0,y0,x1,y1, owner) vùng đặc (thanh kích hoạt)
        self._owner = 0

    # ---------- đăng ký để kiểm tra ----------
    def new_owner(self):
        self._owner += 1
        return self._owner

    def _seg(self, p, q, owner, kind):
        self.segments.append((tuple(p), tuple(q), owner, kind))

    def _poly_edges(self, pts, owner, closed=True, kind="edge"):
        n = len(pts)
        for i in range(n if closed else n - 1):
            self._seg(pts[i], pts[(i + 1) % n], owner, kind)

    # ---------- chữ ----------
    def text(self, x, y, s, size=FS, ha="center", va="center", owner=None, bg=False, weight="normal",
             style="normal", color="black", zorder=6, ls=1.15):
        kw = {}
        if bg:
            kw["bbox"] = dict(boxstyle="square,pad=0.08", fc="white", ec="none")
        t = self.ax.text(x, y, s, fontsize=size, ha=ha, va=va, weight=weight, style=style, color=color,
                         zorder=zorder, linespacing=ls, **kw)
        self.texts.append((t, owner))
        return t

    # ---------- đường và đầu mũi tên ----------
    def line(self, pts, dashed=False, head=None, owner=None, lw=LW, kind="link", size=0.22, zorder=3,
             tail=None):
        """Vẽ đường gấp khúc qua `pts`. head: None | 'open' | 'filled' | 'tri' (tam giác rỗng)."""
        pts = [tuple(p) for p in pts]
        draw = list(pts)
        if head == "tri":
            # đường dừng ở đáy tam giác
            (x1, y1), (x2, y2) = pts[-2], pts[-1]
            d = math.hypot(x2 - x1, y2 - y1)
            ux, uy = (x2 - x1) / d, (y2 - y1) / d
            draw[-1] = (x2 - ux * size * 1.2, y2 - uy * size * 1.2)
        xs, ys = zip(*draw)
        self.ax.plot(xs, ys, color="black", lw=lw, ls=(0, (4, 2.5)) if dashed else "-", zorder=zorder,
                     solid_capstyle="butt")
        if owner is None:
            owner = self.new_owner()
        self._poly_edges(draw, owner, closed=False, kind=kind)
        if head:
            self.head(pts[-2], pts[-1], head, size, zorder=zorder)
        if tail:
            self.head(pts[1], pts[0], tail, size, zorder=zorder)
        return owner

    def head(self, frm, tip, kind, size=0.22, zorder=3):
        (x1, y1), (x2, y2) = frm, tip
        d = math.hypot(x2 - x1, y2 - y1)
        ux, uy = (x2 - x1) / d, (y2 - y1) / d
        px, py = -uy, ux
        if kind == "tri":
            L, Wd = size * 1.2, size * 0.75
        else:
            L, Wd = size, size * 0.5
        b = (x2 - ux * L, y2 - uy * L)
        a1 = (b[0] + px * Wd, b[1] + py * Wd)
        a2 = (b[0] - px * Wd, b[1] - py * Wd)
        xs_, ys_ = (a1[0], a2[0], x2), (a1[1], a2[1], y2)
        self.boxes.append((min(xs_), min(ys_), max(xs_), max(ys_), -1))
        if kind == "open":
            self.ax.plot([a1[0], x2, a2[0]], [a1[1], y2, a2[1]], color="black", lw=LW, zorder=zorder,
                         solid_joinstyle="miter")
        elif kind == "filled":
            self.ax.add_patch(Polygon([a1, (x2, y2), a2], closed=True, fc="black", ec="black", lw=0.5,
                                      zorder=zorder))
        elif kind == "tri":
            self.ax.add_patch(Polygon([a1, (x2, y2), a2], closed=True, fc="white", ec="black", lw=LW,
                                      zorder=zorder + 0.1))

    # ---------- hình cơ bản ----------
    def rect(self, x, y, w, h, s=None, size=FS, round_=False, owner=None, lw=LW, fc="white", weight="normal",
             zorder=4, pad=0.18):
        """Hình chữ nhật, (x, y) là góc dưới trái."""
        if owner is None:
            owner = self.new_owner()
        if round_:
            p = FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0,rounding_size={pad}", fc=fc, ec="black",
                               lw=lw, zorder=zorder)
        else:
            p = Rectangle((x, y), w, h, fc=fc, ec="black", lw=lw, zorder=zorder)
        self.ax.add_patch(p)
        self._poly_edges([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], owner)
        if s:
            self.text(x + w / 2, y + h / 2, s, size=size, owner=owner, weight=weight, zorder=zorder + 1)
        return owner

    def circle(self, cx, cy, r, owner=None, fc="white", lw=LW, zorder=4):
        if owner is None:
            owner = self.new_owner()
        self.ax.add_patch(Circle((cx, cy), r, fc=fc, ec="black", lw=lw, zorder=zorder))
        pts = [(cx + r * math.cos(2 * math.pi * i / 48), cy + r * math.sin(2 * math.pi * i / 48)) for i in range(48)]
        self._poly_edges(pts, owner)
        return owner

    def ellipse(self, cx, cy, w, h, s=None, size=FS, owner=None, zorder=4):
        if owner is None:
            owner = self.new_owner()
        self.ax.add_patch(Ellipse((cx, cy), w, h, fc="white", ec="black", lw=LW, zorder=zorder))
        pts = [(cx + w / 2 * math.cos(2 * math.pi * i / 64), cy + h / 2 * math.sin(2 * math.pi * i / 64))
               for i in range(64)]
        self._poly_edges(pts, owner)
        if s:
            self.text(cx, cy, s, size=size, owner=owner, zorder=zorder + 1)
        return owner

    def diamond(self, cx, cy, w=0.55, h=0.55, owner=None):
        if owner is None:
            owner = self.new_owner()
        pts = [(cx, cy + h / 2), (cx + w / 2, cy), (cx, cy - h / 2), (cx - w / 2, cy)]
        self.ax.add_patch(Polygon(pts, closed=True, fc="white", ec="black", lw=LW, zorder=4))
        self._poly_edges(pts, owner)
        return owner

    def stick(self, cx, top, s=None, size=FS, h=1.0, owner=None):
        """Hình người que, `top` là đỉnh đầu, cao `h` cm; nhãn bên dưới. Trả về owner."""
        if owner is None:
            owner = self.new_owner()
        r = h * 0.14
        hc = top - r
        self.ax.add_patch(Circle((cx, hc), r, fc="white", ec="black", lw=LW, zorder=5))
        neck = hc - r
        hip = top - h * 0.62
        arm = neck - h * 0.12
        foot = top - h
        aw, lw_ = h * 0.28, h * 0.22
        kw = dict(color="black", lw=LW, zorder=5)
        self.ax.plot([cx, cx], [neck, hip], **kw)
        self.ax.plot([cx - aw, cx + aw], [arm, arm], **kw)
        self.ax.plot([cx - lw_, cx, cx + lw_], [foot, hip, foot], **kw)
        self.boxes.append((cx - aw, foot, cx + aw, top, owner))
        if s:
            self.text(cx, foot - 0.08, s, size=size, va="top", owner=owner)
        return owner

    # ---------- lưu và kiểm tra ----------
    def save(self, check=True, ignore=()):
        os.makedirs(IMG_DIR, exist_ok=True)
        path = os.path.join(IMG_DIR, self.name + ".png")
        self.fig.savefig(path, dpi=DPI, facecolor="white")
        problems = self.check(ignore) if check else []
        minfs = min((t.get_fontsize() for t, _ in self.texts), default=FS)
        scaled = minfs * min(1.0, MAX_WIDTH_CM / self.w)
        print(f"{self.name}: {self.w:.1f}x{self.h:.1f} cm, chữ nhỏ nhất {scaled:.1f} pt, "
              f"{len(problems)} vấn đề")
        for p in problems[:40]:
            print("   -", p)
        plt.close(self.fig)
        return problems

    def check(self, ignore=()):
        self.fig.canvas.draw()
        r = self.fig.canvas.get_renderer()
        inv = self.ax.transData.inverted()
        boxes = []
        for t, owner in self.texts:
            if not t.get_text().strip():
                continue
            bb = t.get_window_extent(r).transformed(inv)
            boxes.append(((bb.x0, bb.y0, bb.x1, bb.y1), owner, t.get_text().replace("\n", " ")[:40]))
        out = []
        shrink = 0.03

        def ov(a, b):
            return a[0] + shrink < b[2] - shrink and b[0] + shrink < a[2] - shrink and \
                a[1] + shrink < b[3] - shrink and b[1] + shrink < a[3] - shrink

        for i in range(len(boxes)):
            a, oa, sa = boxes[i]
            if a[0] < 0 or a[1] < 0 or a[2] > self.w or a[3] > self.h:
                out.append(f"chữ ra ngoài khung: '{sa}'")
            for j in range(i + 1, len(boxes)):
                b, ob, sb = boxes[j]
                if ov(a, b):
                    out.append(f"chữ đè chữ: '{sa}' / '{sb}'")
            for (x0, y0, x1, y1, ow) in self.boxes:
                if ow != oa and ov(a, (x0, y0, x1, y1)):
                    out.append(f"chữ đè hình: '{sa}'")
            for p, q, ow, kind in self.segments:
                if ow in ignore:
                    continue
                if seg_hits_box(p, q, a, shrink):
                    out.append(f"chữ bị đường cắt ({kind}): '{sa}'")
                    break
        links = [s for s in self.segments if s[3] == "link" and s[2] not in ignore]
        edges = [s for s in self.segments if s[3] == "edge"]
        for p, q, o1, _ in links:
            d = math.hypot(q[0] - p[0], q[1] - p[1])
            if d < 0.1:
                continue
            ux, uy = (q[0] - p[0]) / d, (q[1] - p[1]) / d
            p2 = (p[0] + ux * 0.05, p[1] + uy * 0.05)
            q2 = (q[0] - ux * 0.05, q[1] - uy * 0.05)
            for a, b, o2, _ in edges:
                if o2 != o1 and seg_cross(p2, q2, a, b):
                    out.append(f"đường cắt qua hình tại ({p[0]:.1f},{p[1]:.1f})-({q[0]:.1f},{q[1]:.1f})")
                    break
        for i in range(len(links)):
            for j in range(i + 1, len(links)):
                p1, q1, o1, _ = links[i]
                p2, q2, o2, _ = links[j]
                if o1 == o2:
                    continue
                if seg_cross(p1, q1, p2, q2):
                    out.append(f"đường cắt nhau tại gần ({p1[0]:.1f},{p1[1]:.1f})-({q1[0]:.1f},{q1[1]:.1f}) "
                               f"và ({p2[0]:.1f},{p2[1]:.1f})-({q2[0]:.1f},{q2[1]:.1f})")
        return out


def seg_hits_box(p, q, b, shrink=0.03):
    x0, y0, x1, y1 = b[0] + shrink, b[1] + shrink, b[2] - shrink, b[3] - shrink
    # Liang–Barsky
    dx, dy = q[0] - p[0], q[1] - p[1]
    t0, t1 = 0.0, 1.0
    for pp, qq in ((-dx, p[0] - x0), (dx, x1 - p[0]), (-dy, p[1] - y0), (dy, y1 - p[1])):
        if abs(pp) < 1e-12:
            if qq < 0:
                return False
        else:
            t = qq / pp
            if pp < 0:
                t0 = max(t0, t)
            else:
                t1 = min(t1, t)
            if t0 > t1:
                return False
    return True


def seg_cross(p1, q1, p2, q2, eps=1e-6):
    """Hai đoạn cắt nhau thật sự (không tính chạm ở đầu mút)."""
    def orient(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    d1, d2 = orient(p2, q2, p1), orient(p2, q2, q1)
    d3, d4 = orient(p1, q1, p2), orient(p1, q1, q2)
    if ((d1 > eps and d2 < -eps) or (d1 < -eps and d2 > eps)) and \
            ((d3 > eps and d4 < -eps) or (d3 < -eps and d4 > eps)):
        return True
    return False


def run(main):
    probs = main()
    if "--strict" in sys.argv and probs:
        sys.exit(1)
