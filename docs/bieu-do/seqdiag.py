"""Bộ dựng biểu đồ tuần tự UML 2 (matplotlib).

Ghi các sự kiện theo thứ tự (call / ret / self_call / frame / else_ / end), rồi render(): tự tính chiều cao, vẽ
đầu đường đời (người que, boundary, control, entity), đường đời nét đứt, thanh kích hoạt, thông điệp đánh số
(gọi đồng bộ: nét liền đầu đặc; trả về: nét đứt đầu mở, không đánh số), khung loop/alt.
Toạ độ dọc trong lúc ghi tính theo "độ sâu" (cm, hướng xuống), lúc vẽ đổi sang y = H − độ sâu.
"""
from common import Canvas

BW = 0.2          # bề rộng thanh kích hoạt
NEST = 0.1        # độ lệch mỗi tầng lồng
LINE = 0.3       # chiều cao một dòng nhãn 7.5 pt
FSM = 7.5         # cỡ chữ thông điệp
HEAD = 1.75       # chiều cao vùng đầu đường đời


class Seq:
    def __init__(self, name, width=15.5):
        self.name, self.W = name, width
        self.parts = {}
        self.order = []
        self.d = HEAD + 0.25          # độ sâu hiện tại
        self.stack = {}
        self.bars = []                # (key, level, start, end)
        self.msgs = []                # dict
        self.frames = []              # dict
        self.open_frames = []
        self.n = 0

    # ---------- khai báo ----------
    def part(self, key, kind, label, x):
        self.parts[key] = dict(kind=kind, label=label, x=x)
        self.order.append(key)
        self.stack[key] = []

    # ---------- tiện ích toạ độ ----------
    def _level(self, k):
        return len(self.stack[k]) - 1

    def _edge(self, k, toward_x, level=None):
        """Mép thanh kích hoạt của k phía toward_x."""
        x = self.parts[k]["x"]
        lv = self._level(k) if level is None else level
        if lv < 0:
            return x
        c = x + lv * NEST
        return c + BW / 2 if toward_x > x else c - BW / 2

    def _push(self, k, at):
        self.stack[k].append(at)

    def _pop(self, k, at):
        start = self.stack[k].pop()
        self.bars.append((k, len(self.stack[k]), start, at))

    def activate(self, k):
        self._push(k, self.d)

    def deactivate(self, k, extra=0.1):
        self._pop(k, self.d + extra)

    # ---------- thông điệp ----------
    def _label_h(self, label):
        return (label.count("\n") + 1) * LINE

    def call(self, a, b, label, at=None, gap=0.15):
        self.n += 1
        text = f"{self.n}: {label}"
        y = self.d + self._label_h(text) + 0.06
        xa, xb = self.parts[a]["x"], self.parts[b]["x"]
        x1 = self._edge(a, xb)
        self._push(b, y)
        x2 = self._edge(b, xa)
        self.msgs.append(dict(kind="call", x1=x1, x2=x2, y=y, text=text, at=at))
        self.d = y + gap

    def ret(self, a, b, label="", at=None, gap=0.15, keep=False):
        """a trả về b; mặc định kết thúc thanh kích hoạt trên cùng của a."""
        y = self.d + (self._label_h(label) + 0.06 if label else 0.12)
        xa, xb = self.parts[a]["x"], self.parts[b]["x"]
        x1 = self._edge(a, xb)
        x2 = self._edge(b, xa)
        self.msgs.append(dict(kind="ret", x1=x1, x2=x2, y=y, text=label, at=at))
        if not keep:
            self._pop(a, y)
        self.d = y + gap

    def self_call(self, a, label, keep=False, gap=0.15):
        """Lời gọi chính mình: vòng sang phải rồi về thanh lồng. keep=True: thanh lồng giữ đến end_self()."""
        self.n += 1
        text = f"{self.n}: {label}"
        lines = text.count("\n") + 1
        x = self._edge(a, 1e9)
        y1 = self.d + 0.12
        y2 = y1 + max(0.32, lines * LINE - 0.02)
        self._push(a, y2)
        x2 = self._edge(a, 1e9)
        self.msgs.append(dict(kind="self", x1=x, x2=x2, y=y1, y2=y2, text=text))
        if keep:
            self.d = y2 + gap
        else:
            self._pop(a, y2 + 0.25)
            self.d = y2 + 0.25 + gap

    def end_self(self, a, extra=0.1):
        self._pop(a, self.d + extra)
        self.d += extra + 0.1

    def space(self, dy):
        self.d += dy

    # ---------- khung ----------
    def frame(self, kind, cond, x0, x1):
        f = dict(kind=kind, x0=x0, x1=x1, top=self.d, seps=[], cond=cond)
        self.open_frames.append(f)
        self.d += 0.55

    def else_(self, cond):
        f = self.open_frames[-1]
        f["seps"].append((self.d + 0.05, cond))
        self.d += 0.45

    def end(self):
        f = self.open_frames.pop()
        f["bottom"] = self.d + 0.05
        self.frames.append(f)
        self.d += 0.25

    # ---------- vẽ ----------
    def render(self, ignore=()):
        H = self.d + 0.35
        c = Canvas(self.W, H, self.name)
        ax = c.ax
        Y = lambda depth: H - depth  # noqa: E731
        kw = dict(color="black", lw=0.8, zorder=5)
        # đầu đường đời
        for k in self.order:
            p = self.parts[k]
            x, yc = p["x"], H - 0.5
            kind = p["kind"]
            if kind == "actor":
                c.stick(x, H - 0.12, None, h=0.78)
                label_top = H - 0.95
            else:
                r = 0.22
                if kind == "boundary":
                    c.circle(x + 0.1, yc, r, zorder=5)
                    ax.plot([x - 0.32, x - 0.32], [yc - r, yc + r], **kw)
                    ax.plot([x - 0.32, x + 0.1 - r], [yc, yc], **kw)
                elif kind == "control":
                    c.circle(x, yc, r, zorder=5)
                    ax.plot([x + 0.08, x - 0.03, x + 0.08], [yc + r + 0.07, yc + r, yc + r - 0.07], **kw)
                elif kind == "entity":
                    c.circle(x, yc, r, zorder=5)
                    ax.plot([x - r, x + r], [yc - r - 0.01, yc - r - 0.01], **kw)
                label_top = yc - r - 0.1
            c.text(x, label_top, p["label"], size=8, va="top", ls=1.05)
            ax.plot([x, x], [Y(HEAD), 0.15], color="black", lw=0.6, ls=(0, (3, 3)), zorder=1)
        # thanh kích hoạt còn mở (đối tượng khởi đầu) đóng ở cuối
        for k in self.order:
            while self.stack[k]:
                self._pop(k, self.d)
        for k, lv, s, e in self.bars:
            x = self.parts[k]["x"] + lv * NEST - BW / 2
            o = c.new_owner()
            from matplotlib.patches import Rectangle
            ax.add_patch(Rectangle((x, Y(e)), BW, e - s, fc="white", ec="black", lw=0.8, zorder=3 + lv))
            c.boxes.append((x, Y(e), x + BW, Y(s), o))
        # khung
        for f in self.frames:
            x0, x1 = f["x0"], f["x1"]
            yt, yb = Y(f["top"]), Y(f["bottom"])
            o = c.new_owner()
            ax.plot([x0, x1, x1, x0, x0], [yt, yt, yb, yb, yt], color="black", lw=0.8, zorder=2)
            for p_, q_ in (((x0, yt), (x1, yt)), ((x1, yt), (x1, yb)), ((x1, yb), (x0, yb)), ((x0, yb), (x0, yt))):
                c._seg(p_, q_, o, "frame")
            tw = 0.42 if f["kind"] == "alt" else 0.55
            tab = [(x0, yt), (x0 + tw + 0.12, yt), (x0 + tw + 0.12, yt - 0.2), (x0 + tw, yt - 0.32), (x0, yt - 0.32)]
            from matplotlib.patches import Polygon
            ax.add_patch(Polygon(tab, closed=True, fc="white", ec="black", lw=0.8, zorder=2.5))
            c.text(x0 + 0.06, yt - 0.16, f["kind"], size=7.5, weight="bold", ha="left", owner=o, zorder=7)
            c.text(x0 + tw + 0.22, yt - 0.16, f["cond"], size=7.5, ha="left", owner=o, bg=True)
            for d, cond in f["seps"]:
                ys = Y(d)
                ax.plot([x0, x1], [ys, ys], color="black", lw=0.8, ls=(0, (4, 2.5)), zorder=2)
                c._seg((x0, ys), (x1, ys), o, "frame")
                c.text(x0 + 0.1, ys - 0.06, cond, size=7.5, ha="left", va="top", owner=o, bg=True)
        # thông điệp
        for m in self.msgs:
            y = Y(m["y"])
            if m["kind"] == "self":
                y2 = Y(m["y2"])
                xr = m["x1"] + 0.4
                o = c.line([(m["x1"], y), (xr, y), (xr, y2), (m["x2"], y2)], head="filled", size=0.16)
                c.text(xr + 0.06, (y + y2) / 2, m["text"], size=FSM, ha="left", va="center", owner=o, bg=True)
                continue
            dashed = m["kind"] == "ret"
            o = c.line([(m["x1"], y), (m["x2"], y)], dashed=dashed, head="open" if dashed else "filled", size=0.16)
            if m["text"]:
                lo, hi = sorted((m["x1"], m["x2"]))
                if m["at"] == "src":
                    xt, ha = (m["x1"] + 0.08, "left") if m["x2"] > m["x1"] else (m["x1"] - 0.08, "right")
                elif isinstance(m["at"], (int, float)):
                    xt, ha = m["at"], "center"
                elif max(len(t) for t in m["text"].split("\n")) * 0.122 > hi - lo - 0.25:
                    # nhãn rộng hơn khe: canh từ đầu mũi tên để không đè thanh kích hoạt hai bên
                    xt, ha = (m["x1"] + 0.08, "left") if m["x2"] > m["x1"] else (m["x1"] - 0.08, "right")
                else:
                    xt, ha = (lo + hi) / 2, "center"
                c.text(xt, y + 0.05, m["text"], size=FSM, ha=ha, va="bottom", owner=o, bg=True, ls=1.05)
        return c.save(ignore=ignore)
