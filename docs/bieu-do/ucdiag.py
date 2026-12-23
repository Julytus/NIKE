"""Helper cho biểu đồ use case UML: khung hệ thống, tác nhân người que, elip, liên kết, «include», «extend»,
tổng quát hoá tác nhân."""
import math

from common import Canvas, FS

UC_W, UC_H = 3.1, 0.82
ACTOR_H = 1.05


class UCDiagram(Canvas):
    def __init__(self, width, height, name):
        super().__init__(width, height, name)
        self.ucs = {}
        self.actors = {}

    def boundary(self, x0, y0, x1, y1, title):
        o = self.rect(x0, y0, x1 - x0, y1 - y0, None, zorder=1, lw=0.9)
        self.segments = [(p, q, ow, "frame" if ow == o else k) for p, q, ow, k in self.segments]
        self.text((x0 + x1) / 2, y1 - 0.12, title, size=9, weight="bold", va="top", owner=o)

    def actor(self, key, cx, top, name):
        """Hình người que; neo liên kết ở ngang vai."""
        o = self.stick(cx, top, name, size=8.5, h=ACTOR_H)
        n_lines = name.count("\n") + 1
        self.actors[key] = dict(cx=cx, top=top, shoulder=top - ACTOR_H * 0.38, owner=o,
                                foot=top - ACTOR_H, label_bottom=top - ACTOR_H - 0.12 - 0.33 * n_lines)
        return o

    def a_pt(self, key, side):
        a = self.actors[key]
        if side == "R":
            return a["cx"] + 0.32, a["shoulder"]
        if side == "L":
            return a["cx"] - 0.32, a["shoulder"]
        if side == "T":
            return a["cx"], a["top"] + 0.02
        return a["cx"], a["label_bottom"]

    def uc(self, key, cx, cy, text, w=UC_W, h=UC_H, size=8):
        o = self.ellipse(cx, cy, w, h, text, size=size)
        self.ucs[key] = dict(cx=cx, cy=cy, w=w, h=h, owner=o)
        return o

    def u_pt(self, key, where):
        """where: 'L' | 'R' | 'T' | 'B' hoặc số độ."""
        u = self.ucs[key]
        if where == "L":
            return u["cx"] - u["w"] / 2, u["cy"]
        if where == "R":
            return u["cx"] + u["w"] / 2, u["cy"]
        if where == "T":
            return u["cx"], u["cy"] + u["h"] / 2
        if where == "B":
            return u["cx"], u["cy"] - u["h"] / 2
        a = math.radians(where)
        return u["cx"] + u["w"] / 2 * math.cos(a), u["cy"] + u["h"] / 2 * math.sin(a)

    def assoc(self, actor, side_actor, uc, side_uc, via=None):
        pts = [self.a_pt(actor, side_actor)] + (via or []) + [self.u_pt(uc, side_uc)]
        return self.line(pts)

    def _rel(self, src, s_where, dst, d_where, label, via=None, at=None, ha="center", va="center"):
        p, q = self.u_pt(src, s_where), self.u_pt(dst, d_where)
        pts = [p] + (via or []) + [q]
        o = self.line(pts, dashed=True, head="open", size=0.2)
        if at is None:
            # giữa đoạn dài nhất
            best, bi = -1, 0
            for i in range(len(pts) - 1):
                d = math.dist(pts[i], pts[i + 1])
                if d > best:
                    best, bi = d, i
            at = ((pts[bi][0] + pts[bi + 1][0]) / 2, (pts[bi][1] + pts[bi + 1][1]) / 2)
        self.text(at[0], at[1], label, size=7.5, owner=o, bg=True, ha=ha, va=va, style="italic")
        return o

    def include(self, src, s_where, dst, d_where, **kw):
        return self._rel(src, s_where, dst, d_where, "«include»", **kw)

    def extend(self, src, s_where, dst, d_where, **kw):
        return self._rel(src, s_where, dst, d_where, "«extend»", **kw)

    def gen(self, child, parent):
        """Tổng quát hoá: nét liền, tam giác rỗng chỉ về tác nhân cha (đặt dưới con)."""
        if self.actors[child]["top"] > self.actors[parent]["top"]:
            p, q = self.a_pt(child, "B"), self.a_pt(parent, "T")
        else:
            p, q = self.a_pt(child, "T"), self.a_pt(parent, "B")
        return self.line([p, q], head="tri", size=0.22)


__all__ = ["UCDiagram", "FS"]
