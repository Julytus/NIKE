"""Use case phân rã — nhóm 6: Quản lý giày (ProductAdminController, ảnh lưu MinIO)."""
from common import run
from ucdiag import UCDiagram

W, H = 15.5, 7.7
CX, RX = 6.6, 11.3


def main():
    d = UCDiagram(W, H, "h10_uc_quan_ly_giay")
    d.boundary(2.8, 0.3, 13.6, H - 0.3, "Nhóm 6. Quản lý giày")
    d.actor("qtv", 1.4, 4.7, "Quản trị viên")
    rows = (("list", 6.4, "Xem danh sách giày"), ("add", 5.2, "Thêm giày"), ("edit", 3.6, "Sửa giày"),
            ("status", 1.0, "Ẩn, hiện giày"))
    for k, y, t in rows:
        d.uc(k, CX, y, t)
        d.assoc("qtv", "R", k, "L")
    d.uc("size", RX, 4.4, "Cập nhật size, tồn kho", w=3.3)
    d.uc("upload", RX, 2.9, "Tải ảnh lên", w=3.3)
    d.uc("images", RX, 1.9, "Sắp xếp, xoá ảnh", w=3.3)
    d.include("add", -10, "size", 160, at=(8.85, 5.1), va="bottom")
    d.include("edit", 15, "size", 200, at=(8.4, 4.12), va="bottom")
    # Hai «extend» đi gấp khúc vào đáy elip "Sửa giày" để không chen vào chỗ các «include».
    up = d.u_pt("edit", -62)
    d.extend("upload", "L", "edit", -62, via=[(up[0], 2.9)], at=(8.45, 2.95), va="bottom")
    d.extend("images", "L", "edit", "B", via=[(CX, 1.9)], at=(8.1, 1.95), va="bottom")
    return d.save()


if __name__ == "__main__":
    run(main)
