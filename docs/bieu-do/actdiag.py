"""Khung vẽ biểu đồ hoạt động UML (làn bơi). Toạ độ truyền vào tính từ trên xuống (y = 0 ở mép trên)."""
from common import Canvas, FS, FS_SMALL

HEAD_H = 0.7      # chiều cao ô tên làn
CHAR_W = 0.128    # bề rộng trung bình một ký tự ở cỡ FS_ACT
FS_ACT = 8.0
LINE_H = 0.34


def text_w(s):
    """Ước lượng bề rộng (cm) một dòng chữ cỡ FS_ACT: chữ hoa / gạch dưới rộng hơn."""
    return sum(0.185 if (c.isupper() or c == "_") else 0.128 for c in s)


class Act(Canvas):
    def __init__(self, name, lanes, height, width=15.5):
        """lanes: [(tên làn, bề rộng cm)], tổng bề rộng = width."""
        super().__init__(width, height, name)
        self.nodes = {}
        x = 0.0
        self.lanes = []
        top, bot = self.Y(0.02), self.Y(height - 0.02)
        self.line([(0.02, top), (width - 0.02, top), (width - 0.02, bot), (0.02, bot), (0.02, top)], kind="frame")
        self.line([(0.02, self.Y(HEAD_H)), (width - 0.02, self.Y(HEAD_H))], kind="frame")
        for i, (title, w) in enumerate(lanes):
            self.lanes.append((x, x + w))
            if i:
                self.line([(x, top), (x, bot)], kind="frame")
            self.text(x + w / 2, self.Y(HEAD_H / 2), title, size=FS, weight="bold")
            x += w

    def Y(self, y):
        return self.h - y

    # ---------- nút ----------
    def start(self, key, x, y):
        self.circle(x, self.Y(y), 0.17, fc="black")
        self.nodes[key] = (x, y, 0.34, 0.34)

    def final(self, key, x, y):
        o = self.circle(x, self.Y(y), 0.22)
        self.circle(x, self.Y(y), 0.13, fc="black", owner=o, zorder=5)
        self.nodes[key] = (x, y, 0.44, 0.44)

    def act(self, key, x, y, text, w=None):
        lines = text.split("\n")
        if w is None:
            w = max(text_w(s) for s in lines) + 0.45
        h = len(lines) * LINE_H + 0.3
        self.rect(x - w / 2, self.Y(y) - h / 2, w, h, text, size=FS_ACT, round_=True, pad=0.16)
        self.nodes[key] = (x, y, w, h)

    def dec(self, key, x, y, s=0.5):
        """Nút quyết định / nút gộp (cùng hình thoi)."""
        self.diamond(x, self.Y(y), s, s)
        self.nodes[key] = (x, y, s, s)

    def pt(self, key, side):
        x, y, w, h = self.nodes[key]
        return {"T": (x, y - h / 2), "B": (x, y + h / 2), "L": (x - w / 2, y), "R": (x + w / 2, y)}[side]

    # ---------- luồng ----------
    def flow(self, a, sa, b, sb, via=(), label=None, at=None, ha="left"):
        """Luồng vuông góc a -> b; via: các điểm gấp (toạ độ từ trên xuống). Thiếu điểm gấp thì tự gấp chữ L."""
        p, q = self.pt(a, sa), self.pt(b, sb)
        pts = [p] + list(via) + [q]
        out = [pts[0]]
        for nxt in pts[1:]:
            cur = out[-1]
            if abs(cur[0] - nxt[0]) > 1e-6 and abs(cur[1] - nxt[1]) > 1e-6:
                # gấp: đi theo hướng ra của cạnh hiện tại trước
                first_vertical = (len(out) == 1 and sa in "TB") or (len(out) > 1 and abs(out[-2][0] - cur[0]) < 1e-6)
                corner = (cur[0], nxt[1]) if first_vertical else (nxt[0], cur[1])
                out.append(corner)
            out.append(nxt)
        self.line([(x, self.Y(y)) for x, y in out], head="open", size=0.2)
        if label:
            lx, ly = at
            self.text(lx, self.Y(ly), label, size=FS_SMALL, ha=ha, bg=True)

    def flow_final(self, key, x, y, r=0.2):
        """Kết thúc luồng: vòng tròn có dấu X."""
        o = self.circle(x, self.Y(y), r)
        d = r * 0.7
        cy = self.Y(y)
        self.line([(x - d, cy - d), (x + d, cy + d)], owner=o, kind="edge", zorder=5)
        self.line([(x - d, cy + d), (x + d, cy - d)], owner=o, kind="edge", zorder=5)
        self.nodes[key] = (x, y, 2 * r, 2 * r)

    def timer(self, key, x, y, label=None, w=0.36, h=0.46):
        """Sự kiện thời gian (đồng hồ cát); nhãn đặt dưới."""
        cy = self.Y(y)
        o = self.new_owner()
        pts = [(x - w / 2, cy + h / 2), (x + w / 2, cy + h / 2), (x - w / 2, cy - h / 2), (x + w / 2, cy - h / 2)]
        self.ax.fill([p[0] for p in pts], [p[1] for p in pts], fc="white", ec="black", lw=0.8, zorder=4)
        self._poly_edges(pts, o)
        if label:
            self.text(x, cy - h / 2 - 0.25, label, size=FS_SMALL, owner=o)
        self.nodes[key] = (x, y, w, h)
