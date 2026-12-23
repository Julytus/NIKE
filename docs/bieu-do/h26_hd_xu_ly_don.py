"""Hoạt động — QTV xử lý đơn: ShopOrderAdminController.changeStatus (TRANSITIONS, hoàn kho khi huỷ)."""
from common import run
from actdiag import Act

Q, S, ERR, CAN = 2.5, 9.0, 12.8, 6.3


def main():
    a = Act("h26_hd_xu_ly_don", [("Quản trị viên", 5.0), ("Hệ thống", 10.5)], 16.6)
    a.start("s", Q, 1.15)
    a.act("a1", Q, 2.05, "Mở danh sách đơn,\nlọc theo trạng thái")
    a.act("a2", Q, 3.2, "Mở chi tiết đơn")
    a.dec("m1", Q, 4.05)
    a.act("a3", Q, 5.05, "Chọn trạng thái mới,\nxác nhận")
    a.act("a4", S, 5.05, "Kiểm quyền UPDATE\n(checkPermission)")
    a.dec("d1", S, 6.2)
    a.act("a5", S, 7.45, "Kiểm luồng chuyển\n(validateTransition)")
    a.dec("d2", S, 8.6)
    a.act("a6", S, 9.85, "UPDATE trạng thái WHERE\nstatus = cũ (thử lại 1 lần)")
    a.dec("d3", S, 11.0)
    a.dec("m2", ERR, 11.0)
    a.act("ae", ERR, 12.05, "Hiện thông báo\nlỗi 403 / 400")
    a.final("e2", ERR, 13.1)
    a.dec("d4", S, 12.15)
    a.act("a7", CAN, 12.15, "Hoàn kho\ntừng size")
    a.dec("m3", S, 13.35)
    a.act("a8", S, 14.25, "Trả đơn đã cập nhật")
    a.act("a9", Q, 14.25, "Xem trạng thái mới")
    a.dec("d5", Q, 15.25)
    a.final("e1", Q, 16.15)

    a.flow("s", "B", "a1", "T")
    a.flow("a1", "B", "a2", "T")
    a.flow("a2", "B", "m1", "T")
    a.flow("m1", "B", "a3", "T")
    a.flow("a3", "R", "a4", "L")
    a.flow("a4", "B", "d1", "T")
    a.flow("d1", "R", "m2", "R", via=[(14.9, 6.2), (14.9, 11.0)], label="[không có quyền]", at=(9.4, 5.98))
    a.flow("d1", "B", "a5", "T", label="[có quyền]", at=(S + 0.12, 6.65))
    a.flow("a5", "B", "d2", "T")
    a.flow("d2", "R", "m2", "T", via=[(ERR, 8.6)], label="[sai luồng]", at=(9.4, 8.38))
    a.flow("d2", "B", "a6", "T", label="[hợp lệ]", at=(S + 0.12, 9.05))
    a.flow("a6", "B", "d3", "T")
    a.flow("d3", "R", "m2", "L", label="[0 dòng]", at=(9.5, 10.78))
    a.flow("m2", "B", "ae", "T")
    a.flow("ae", "B", "e2", "T")
    a.flow("d3", "B", "d4", "T", label="[1 dòng]", at=(S + 0.12, 11.45))
    a.flow("d4", "L", "a7", "R", label="[CANCELLED]", at=(7.15, 11.93))
    a.flow("d4", "B", "m3", "T", label="[trạng thái khác]", at=(S + 0.12, 12.65))
    a.flow("a7", "B", "m3", "L", via=[(CAN, 13.35)])
    a.flow("m3", "B", "a8", "T")
    a.flow("a8", "L", "a9", "R")
    a.flow("a9", "B", "d5", "T")
    a.flow("d5", "L", "m1", "L", via=[(0.4, 15.25), (0.4, 4.05)], label="[còn bước tiếp]", at=(0.55, 14.98))
    a.flow("d5", "B", "e1", "T", label="[DELIVERED /\nCANCELLED]", at=(Q + 0.2, 15.72))
    return a.save()


if __name__ == "__main__":
    run(main)
