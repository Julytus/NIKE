"""Tuần tự — QTV thêm giày rồi tải ảnh: ProductAdminController.update / uploadImage -> ProductAdminService."""
from common import run
from seqdiag import Seq

X = dict(qtv=0.85, page=3.3, ctl=5.5, svc=7.75, fs=10.0, minio=12.2, db=14.45)
F0, F1 = 0.3, 15.25


def main():
    s = Seq("h22_tt_them_giay")
    s.part("qtv", "actor", "Quản trị viên", X["qtv"])
    s.part("page", "boundary", ":ProductForm", X["page"])
    s.part("ctl", "control", ":ProductAdmin\nController", X["ctl"])
    s.part("svc", "control", ":ProductAdmin\nService", X["svc"])
    s.part("fs", "control", ":FileStorage\nService", X["fs"])
    s.part("minio", "entity", ":MinIO", X["minio"])
    s.part("db", "entity", ":CSDL", X["db"])

    s.call("qtv", "page", "nhập thông tin,\nsize, tồn kho, Save")
    s.call("page", "ctl", "POST /product/update\n(id rỗng)")
    s.self_call("ctl", "checkPermission(ADD)")
    s.call("ctl", "svc", "upsert(request)")
    s.call("svc", "db", "SELECT category, product\n(slug, style_code đã có?)")
    s.ret("db", "svc")
    s.frame("alt", "[vi phạm quy tắc]", F0, F1)
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[hợp lệ]")
    s.call("svc", "db", "INSERT product\n(status = DRAFT)")
    s.ret("db", "svc", "id")
    s.call("svc", "db", "syncSizes: INSERT\nproduct_size")
    s.ret("db", "svc")
    s.ret("svc", "ctl", "Product")
    s.ret("ctl", "page", "200 Product")
    s.end()
    s.ret("page", "qtv", "mở trang sửa giày")
    s.call("qtv", "page", "chọn tệp ảnh")
    s.call("page", "ctl", "POST /product/image/\nupload {productId, file}")
    s.self_call("ctl", "checkPermission(UPDATE)")
    s.call("ctl", "svc", "uploadImage(productId, file)")
    s.call("svc", "db", "đếm product_image")
    s.ret("db", "svc", "count")
    s.call("svc", "fs", "requireExtension, requireMaxSize,\nverifySignature")
    s.ret("fs", "svc", "ext")
    s.frame("alt", "[đủ 5 ảnh / tệp sai]", F0, F1)
    s.ret("svc", "ctl", "lỗi 400", keep=True)
    s.ret("ctl", "page", "400 + message", keep=True)
    s.else_("[hợp lệ]")
    s.call("svc", "fs", "putPublic(products/\n{slug}/{uuid}.ext)")
    s.call("fs", "minio", "putObject")
    s.ret("minio", "fs")
    s.ret("fs", "svc", "url")
    s.call("svc", "db", "INSERT product_image\n(url, sort_order)")
    s.ret("db", "svc")
    s.ret("svc", "ctl", "danh sách ảnh")
    s.ret("ctl", "page", "200 + ảnh")
    s.end()
    s.ret("page", "qtv", "hiện ảnh mới")
    return s.render()


if __name__ == "__main__":
    run(main)
