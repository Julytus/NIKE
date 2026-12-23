"""Chèn bộ biểu đồ vào báo cáo: mục 3.3 mới (Chương 3), Phụ lục C và DANH MỤC HÌNH VẼ.

Đọc bản gốc đã sao lưu (bao-cao-do-an.backup-2026-12-15.docx), ghi ra bao-cao-do-an.docx, nên chạy lại bao nhiêu lần
cũng cho cùng kết quả. Sau khi chạy cần mở Word cập nhật field (mục lục, danh mục hình) — xem cap_nhat_word.ps1.
"""
import copy
import os

import docx
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "bao-cao", "bao-cao-do-an.backup-2026-12-15.docx")
DST = os.path.join(HERE, "..", "bao-cao", "bao-cao-do-an.docx")
IMG = os.path.join(HERE, "img")
MAX_W, MAX_H = 15.5, 23.5   # cm; hình cao hơn MAX_H thì thu nhỏ cả hình (chữ vẫn >= 7 pt)

CH3 = [
    ("h2", "3.3. Mô hình hoá chức năng"),
    ("p", "Mục này mô tả chức năng của hệ thống bằng sáu loại biểu đồ: biểu đồ ngữ cảnh, biểu đồ phân rã chức năng, "
          "biểu đồ luồng dữ liệu mức đỉnh, biểu đồ use case, biểu đồ tuần tự và biểu đồ hoạt động. Tên lớp, đường dẫn "
          "API và tên bảng trên biểu đồ được lấy đúng theo mã nguồn. Chức năng có trong mã nhưng đang tắt (đăng nhập "
          "bằng Google) và các API chỉ phục vụ kiểm thử (/test-support) không được vẽ. Các biểu đồ use case phân rã, "
          "các biểu đồ tuần tự và biểu đồ hoạt động còn lại được đặt ở Phụ lục C."),

    ("h3", "3.3.1. Biểu đồ ngữ cảnh"),
    ("p", "Biểu đồ ngữ cảnh dùng ký hiệu DeMarco–Yourdon: toàn bộ hệ thống là một hình tròn đánh số 0, tác nhân ngoài "
          "là hình chữ nhật, mỗi mũi tên là một luồng dữ liệu và nhãn trên mũi tên là tên dữ liệu đi qua."),
    ("p", "Hệ thống có bốn tác nhân ngoài (Hình 3.1). Khách vãng lai gửi từ khoá, bộ lọc, size, số lượng và thông tin "
          "đăng ký, nhận lại thông tin giày và kết quả kiểm tra giỏ. Khách hàng đã đăng nhập gửi thông tin giao hàng, "
          "giày yêu thích, yêu cầu huỷ đơn và nhận token, đơn hàng, link thanh toán. Quản trị viên cập nhật trạng thái "
          "đơn, giày, ảnh, tài khoản, quyền và xem các danh sách, số liệu thống kê. Cổng thanh toán payOS nhận yêu cầu "
          "tạo, huỷ link thanh toán và gửi lại kết quả thanh toán, trạng thái link."),
    ("img", "h01_ngu_canh", "Hình 3.1. Biểu đồ ngữ cảnh của hệ thống"),

    ("h3", "3.3.2. Biểu đồ phân rã chức năng"),
    ("p", "Biểu đồ phân rã chức năng (BFD) có dạng cây: nút gốc là hệ thống, mỗi nút con là một chức năng, các nút nối "
          "với nhau bằng đường thẳng không có mũi tên."),
    ("p", "Hình 3.2 chia hệ thống thành tám nhóm chức năng. Năm nhóm đầu phục vụ người mua: xác thực tài khoản, tra "
          "cứu giày, quản lý giỏ hàng, đặt hàng và thanh toán, yêu thích và đơn của tôi. Ba nhóm sau thuộc trang quản "
          "trị: quản lý giày, quản lý đơn và thống kê, người dùng và phân quyền. Mỗi chức năng ở cấp hai ứng với một "
          "hoặc vài API có trong mã nguồn."),
    ("img", "h02_bfd", "Hình 3.2. Biểu đồ phân rã chức năng"),

    ("h3", "3.3.3. Biểu đồ luồng dữ liệu mức đỉnh"),
    ("p", "Biểu đồ luồng dữ liệu cũng dùng ký hiệu DeMarco–Yourdon: tiến trình là hình tròn đánh số 1.0, 2.0..., kho "
          "dữ liệu là hai đường song song hở hai đầu ghi mã kho và tên kho, tác nhân vẽ lặp lại có gạch chéo ở góc "
          "dưới phải, kho vẽ lặp lại có thêm một vạch đứng ở đầu kho."),
    ("p", "Tám tiến trình ở Hình 3.3 ứng với tám nhóm chức năng của Hình 3.2. Kho D1 đến D5 là các nhóm bảng trong "
          "MySQL, tên bảng ghi ngay dưới tên kho. D6 Giỏ hàng không phải bảng mà là khoá nike.cart trong localStorage "
          "của trình duyệt, D7 Kho ảnh là bucket của MinIO. Mũi tên hai đầu nghĩa là tiến trình vừa đọc vừa ghi kho. "
          "Kho D3 Sản phẩm được vẽ hai lần để các luồng không cắt nhau. Ngoài các luồng đã vẽ, mọi API quản trị "
          "(tiến trình 6.0, 7.0 và 8.0) đều đọc kho D2 Phân quyền để kiểm quyền trước khi xử lý; các luồng đọc này "
          "không vẽ để biểu đồ đỡ rối."),
    ("img", "h03_dfd", "Hình 3.3. Biểu đồ luồng dữ liệu mức đỉnh"),

    ("h3", "3.3.4. Biểu đồ use case tổng quát"),
    ("p", "Biểu đồ use case dùng ký hiệu UML: tác nhân là hình người que, use case là hình elip nằm trong khung hệ "
          "thống, đường thẳng nối tác nhân với use case mà tác nhân dùng. Quan hệ «include» và «extend» là mũi tên nét "
          "đứt đầu mở; quan hệ tổng quát hoá giữa hai tác nhân là nét liền có đầu tam giác rỗng chỉ về tác nhân cha."),
    ("p", "Hình 3.4 chỉ gồm các use case mức cao. Khách hàng là trường hợp riêng của khách vãng lai nên dùng được mọi "
          "use case của khách vãng lai: đăng ký, tra cứu giày, quản lý giỏ hàng. Thanh toán qua payOS mở rộng use case "
          "Đặt hàng khi khách chọn phương thức payOS. Mọi use case của quản trị viên có chung tiền điều kiện là đã đăng "
          "nhập và có quyền tương ứng (kiểm bằng checkPermission ở controller); tiền điều kiện này được ghi ở đây thay "
          "cho các mũi tên «include» Đăng nhập để biểu đồ dễ đọc. Biểu đồ use case phân rã của từng nhóm nằm ở Phụ lục "
          "C, từ Hình C.1 đến Hình C.8."),
    ("img", "h04_uc_tong_quat", "Hình 3.4. Biểu đồ use case tổng quát"),

    ("h3", "3.3.5. Biểu đồ tuần tự"),
    ("p", "Biểu đồ tuần tự vẽ theo UML 2: người dùng là hình người que, trang giao diện là ký hiệu boundary, controller "
          "và service là ký hiệu control, cơ sở dữ liệu là ký hiệu entity ở cột ngoài cùng bên phải. Đường đời là nét "
          "đứt, thanh chữ nhật hẹp là khoảng thời gian đối tượng đang xử lý. Lời gọi đồng bộ là nét liền đầu đặc, "
          "thông điệp trả về là nét đứt đầu mở và không đánh số. Khung alt chia các nhánh bằng nét đứt với điều kiện "
          "ghi trong ngoặc vuông, khung loop là vòng lặp, khung opt là đoạn chỉ chạy khi điều kiện đúng."),
    ("p", "Hệ thống không dùng hàng đợi hay xử lý bất đồng bộ: mọi lời gọi giữa giao diện, controller, service và cơ "
          "sở dữ liệu đều đồng bộ trong một request, nên các biểu đồ chỉ có mũi tên đầu đặc. Hai luồng không do người "
          "dùng khởi phát là webhook do payOS gọi và tác vụ định kỳ PaymentExpiryJob."),
    ("p", "Hình 3.5 là luồng đăng nhập với bước nhập email trước. Trang gọi kiểm tra email; nếu email đã có tài khoản "
          "thì khách nhập mật khẩu. AuthController hỏi LoginAttemptService xem tài khoản có đang bị khoá tạm vì sai "
          "mật khẩu 10 lần trong 15 phút hay không, sau đó mới so mật khẩu và kiểm tra tài khoản còn hoạt động. Đăng "
          "nhập đúng thì hệ thống xoá refresh token cũ, ghi token mới vào bảng refresh_token và trả về cặp token."),
    ("img", "h13_tt_dang_nhap", "Hình 3.5. Biểu đồ tuần tự đăng nhập"),
    ("p", "Hình 3.6 là luồng đặt hàng thanh toán khi nhận hàng (COD). ShopOrderService kiểm tra lại giỏ bằng "
          "CartService, sau đó trừ kho từng dòng bằng câu UPDATE có điều kiện stock ≥ qty để hai khách không mua quá "
          "số đôi còn lại. Nếu một dòng không trừ được, cả giao dịch bị huỷ (rollback). Khi trừ đủ, đơn được tạo với "
          "trạng thái PLACED và trang giao diện xoá các dòng đã đặt khỏi giỏ."),
    ("img", "h14_tt_dat_hang_cod", "Hình 3.6. Biểu đồ tuần tự đặt hàng COD"),
    ("p", "Hình 3.7 là luồng đặt hàng qua payOS. Phần kiểm tra và trừ kho giống đặt hàng COD, nhưng đơn được tạo với "
          "trạng thái PENDING_PAYMENT. PayosGateway gọi POST /v2/payment-requests để tạo link có hạn 15 phút. Cổng "
          "lỗi thì giao dịch bị huỷ và API trả 502; có link thì hệ thống lưu mã payOS, đường dẫn và hạn thanh toán rồi "
          "chuyển khách sang trang thanh toán của payOS."),
    ("img", "h15_tt_dat_hang_payos", "Hình 3.7. Biểu đồ tuần tự đặt hàng qua payOS"),
    ("p", "Hình 3.8 là luồng nhận kết quả thanh toán. payOS gọi POST /shop-order/public/payos-webhook, hệ thống kiểm "
          "chữ ký bằng checksum key trước khi tin dữ liệu. Với giao dịch thành công, đơn chỉ chuyển sang PLACED khi số "
          "tiền khớp và đơn còn ở PENDING_PAYMENT. Câu UPDATE có điều kiện theo trạng thái giúp webhook gửi lặp lại "
          "không được ghi nhận hai lần (kết quả DUPLICATE)."),
    ("img", "h16_tt_webhook_payos", "Hình 3.8. Biểu đồ tuần tự nhận webhook payOS"),

    ("h3", "3.3.6. Biểu đồ hoạt động"),
    ("p", "Biểu đồ hoạt động chia làn theo bên thực hiện: người dùng, hệ thống và dịch vụ ngoài. Chấm đen là điểm bắt "
          "đầu, chấm đen có vòng ngoài là điểm kết thúc, vòng tròn có dấu X là điểm kết thúc của một nhánh. Hành động "
          "là hình chữ nhật bo góc, mũi tên đầu mở chỉ thứ tự. Hình thoi là nút quyết định (điều kiện ghi trong ngoặc "
          "vuông) hoặc nút gộp khi nhiều luồng cùng đi vào một bước. Ký hiệu đồng hồ cát là sự kiện thời gian."),
    ("p", "Hình 3.9 mô tả toàn bộ hoạt động đặt hàng. Khi thông tin hoặc giỏ không hợp lệ, hay một size không đủ hàng, "
          "khách quay lại sửa rồi đặt lại; hai luồng lỗi này gộp lại trước bước sửa. Với payOS, nếu không tạo được link "
          "thì giao dịch bị huỷ và khách nhận lỗi 502. Hai phương thức cùng kết thúc ở trang kết quả đơn."),
    ("img", "h24_hd_dat_hang", "Hình 3.9. Biểu đồ hoạt động đặt hàng"),
    ("p", "Hình 3.10 gồm hai phần. Phần trên là khi khách chuyển khoản: payOS gửi webhook, hệ thống kiểm tra rồi ghi "
          "nhận đơn đã thanh toán. Phần dưới là tác vụ PaymentExpiryJob chạy mỗi 60 giây: lấy các đơn chờ trả đã quá "
          "hạn, hỏi trạng thái link ở payOS; nếu đã trả đúng tiền thì ghi nhận, nếu link đã huỷ hoặc hết hạn thì huỷ "
          "đơn và hoàn kho, còn lại thì để lần chạy sau xử lý."),
    ("img", "h25_hd_thanh_toan_payos", "Hình 3.10. Biểu đồ hoạt động thanh toán payOS và hết hạn thanh toán"),
    ("p", "Hình 3.11 là hoạt động xử lý đơn của quản trị viên. Đơn đi theo chiều PLACED → CONFIRMED → SHIPPING → "
          "DELIVERED, đơn PLACED hoặc CONFIRMED có thể bị huỷ. Mỗi lần chuyển, hệ thống kiểm quyền UPDATE, kiểm luồng "
          "chuyển và cập nhật có điều kiện theo trạng thái cũ; nếu huỷ thì hoàn kho từng size. Quản trị viên lặp lại "
          "cho tới khi đơn đã giao hoặc đã huỷ."),
    ("img", "h26_hd_xu_ly_don", "Hình 3.11. Biểu đồ hoạt động xử lý đơn của quản trị viên"),
]

APPC = [
    ("h1", "PHỤ LỤC C. CÁC BIỂU ĐỒ PHÂN TÍCH THIẾT KẾ BỔ SUNG"),
    ("p", "Phụ lục này gồm các biểu đồ use case phân rã theo từng nhóm chức năng, các biểu đồ tuần tự và biểu đồ hoạt "
          "động không đặt trong mục 3.3. Ký hiệu dùng giống mục 3.3."),
    ("h2", "C.1. Biểu đồ use case phân rã"),
    ("p", "Mỗi biểu đồ ứng với một nhóm chức năng ở Hình 3.2. Mũi tên «include» đi từ use case gốc tới use case luôn "
          "được thực hiện kèm theo; mũi tên «extend» đi từ use case mở rộng tới use case gốc và chỉ xảy ra khi có điều "
          "kiện."),
    ("p", "Hình C.1 là nhóm xác thực tài khoản. Đăng ký và đăng nhập đều bắt đầu bằng kiểm tra email; khoá đăng nhập "
          "tạm thời mở rộng use case đăng nhập khi khách sai mật khẩu quá nhiều lần."),
    ("img", "h05_uc_xac_thuc", "Hình C.1. Biểu đồ use case nhóm xác thực tài khoản"),
    ("p", "Hình C.2 là nhóm tra cứu giày. Gợi ý khi gõ mở rộng use case tìm kiếm; lọc danh sách luôn kèm đếm số giày "
          "theo bộ lọc; xem chi tiết luôn kèm danh sách giày liên quan."),
    ("img", "h06_uc_tra_cuu", "Hình C.2. Biểu đồ use case nhóm tra cứu giày"),
    ("p", "Hình C.3 là nhóm giỏ hàng. Xem giỏ luôn gọi kiểm tra giỏ theo giá và tồn kho mới nhất; sửa số lượng và xoá "
          "dòng là các thao tác mở rộng trên trang giỏ."),
    ("img", "h07_uc_gio_hang", "Hình C.3. Biểu đồ use case nhóm quản lý giỏ hàng"),
    ("p", "Hình C.4 là nhóm đặt hàng và thanh toán. Ngoài khách hàng còn hai tác nhân không phải người: bộ hẹn giờ "
          "PaymentExpiryJob huỷ đơn quá hạn thanh toán và cổng payOS gửi thông báo thanh toán."),
    ("img", "h08_uc_dat_hang", "Hình C.4. Biểu đồ use case nhóm đặt hàng và thanh toán"),
    ("p", "Hình C.5 là nhóm yêu thích và đơn của tôi. Khách huỷ đơn từ trang chi tiết đơn; đơn payOS chưa trả thì link "
          "thanh toán ở cổng cũng bị huỷ."),
    ("img", "h09_uc_yeu_thich_don", "Hình C.5. Biểu đồ use case nhóm yêu thích và đơn của tôi"),
    ("p", "Hình C.6 là nhóm quản lý giày. Thêm và sửa giày luôn cập nhật danh sách size, tồn kho; tải ảnh lên, sắp "
          "xếp và xoá ảnh mở rộng use case sửa giày."),
    ("img", "h10_uc_quan_ly_giay", "Hình C.6. Biểu đồ use case nhóm quản lý giày"),
    ("p", "Hình C.7 là nhóm quản lý đơn và thống kê. Danh sách đơn luôn kèm số đơn theo từng trạng thái; huỷ đơn và "
          "hoàn kho là trường hợp mở rộng của chuyển trạng thái."),
    ("img", "h11_uc_quan_ly_don", "Hình C.7. Biểu đồ use case nhóm quản lý đơn và thống kê"),
    ("p", "Hình C.8 là nhóm người dùng và phân quyền. Khoá tài khoản luôn thu hồi mọi phiên đăng nhập của tài khoản đó."),
    ("img", "h12_uc_nguoi_dung", "Hình C.8. Biểu đồ use case nhóm người dùng và phân quyền"),

    ("h2", "C.2. Các biểu đồ tuần tự khác"),
    ("p", "Hình C.9 là kiểm tra giỏ hàng. Máy chủ không ghi gì, chỉ tính lại trạng thái từng dòng theo giá và tồn kho "
          "hiện tại rồi cộng phí giao hàng theo ShippingPolicy."),
    ("img", "h17_tt_kiem_tra_gio", "Hình C.9. Biểu đồ tuần tự kiểm tra giỏ hàng"),
    ("p", "Hình C.10 là tác vụ PaymentExpiryJob đối chiếu các đơn chờ trả đã quá hạn với trạng thái link ở payOS."),
    ("img", "h18_tt_job_huy_don", "Hình C.10. Biểu đồ tuần tự tác vụ huỷ đơn quá hạn thanh toán"),
    ("p", "Hình C.11 là khách huỷ đơn. Câu UPDATE chỉ đổi đơn đang PLACED hoặc PENDING_PAYMENT; nếu không đổi được dòng "
          "nào, hệ thống khoá dòng đơn để đọc trạng thái hiện tại và báo lỗi phù hợp."),
    ("img", "h19_tt_khach_huy_don", "Hình C.11. Biểu đồ tuần tự khách huỷ đơn"),
    ("p", "Hình C.12 là quản trị viên chuyển trạng thái đơn, có kiểm quyền UPDATE và kiểm bảng TRANSITIONS."),
    ("img", "h20_tt_qtv_chuyen_trang_thai", "Hình C.12. Biểu đồ tuần tự quản trị viên chuyển trạng thái đơn"),
    ("p", "Hình C.13 là thêm và bỏ yêu thích. Lệnh INSERT IGNORE giúp bấm thích nhiều lần không tạo dòng trùng."),
    ("img", "h21_tt_yeu_thich", "Hình C.13. Biểu đồ tuần tự thêm và bỏ yêu thích"),
    ("p", "Hình C.14 là quản trị viên thêm giày mới (trạng thái DRAFT) rồi tải ảnh. Tệp ảnh được kiểm đuôi, dung lượng "
          "và chữ ký nhị phân trước khi ghi vào MinIO."),
    ("img", "h22_tt_them_giay", "Hình C.14. Biểu đồ tuần tự thêm giày và tải ảnh"),
    ("p", "Hình C.15 là quản trị viên khoá tài khoản: mọi refresh token của tài khoản bị xoá và cache quyền được làm "
          "mới."),
    ("img", "h23_tt_khoa_nguoi_dung", "Hình C.15. Biểu đồ tuần tự khoá tài khoản người dùng"),

    ("h2", "C.3. Các biểu đồ hoạt động khác"),
    ("p", "Hình C.16 là đăng nhập và đăng ký với bước nhập email trước. Sai mật khẩu thì khách nhập lại; sai quá 10 lần "
          "hoặc tài khoản bị khoá thì dừng với lỗi 429 hoặc 403."),
    ("img", "h27_hd_dang_nhap", "Hình C.16. Biểu đồ hoạt động đăng nhập và đăng ký"),
    ("p", "Hình C.17 là khách huỷ đơn từ trang chi tiết đơn."),
    ("img", "h28_hd_khach_huy_don", "Hình C.17. Biểu đồ hoạt động khách huỷ đơn"),
]

# đổi số mục và số hình cũ của Chương 3 (mục 3.3 mới chèn trước "3.3. Kiến trúc tổng thể")
RENUM = [("3.7. Thiết kế giao diện", "3.8. Thiết kế giao diện"),
         ("3.6. Dữ liệu mẫu", "3.7. Dữ liệu mẫu"),
         ("3.5. Thiết kế API", "3.6. Thiết kế API"),
         ("3.4. Thiết kế cơ sở dữ liệu", "3.5. Thiết kế cơ sở dữ liệu"),
         ("3.3. Kiến trúc tổng thể", "3.4. Kiến trúc tổng thể"),
         ("Hình 3.3", "Hình 3.14"), ("Hình 3.2", "Hình 3.13"), ("Hình 3.1", "Hình 3.12")]
APPX_OLD = ("hai phụ lục: hướng dẫn chạy bộ kiểm thử, và bảng tổng hợp ca kiểm thử theo từng chức năng cùng ma trận "
            "truy vết các yêu cầu trọng điểm.")
APPX_NEW = ("ba phụ lục: hướng dẫn chạy bộ kiểm thử; bảng tổng hợp ca kiểm thử theo từng chức năng cùng ma trận truy "
            "vết các yêu cầu trọng điểm; và các biểu đồ phân tích thiết kế bổ sung cho Chương 3.")
INTRO_OLD = "Chương này trình bày các yêu cầu, kiến trúc, cơ sở dữ liệu và API của trang web bán giày."
INTRO_NEW = ("Chương này trình bày các yêu cầu, mô hình chức năng, kiến trúc, cơ sở dữ liệu và API của trang web "
             "bán giày.")


def replace_in_runs(p, old, new):
    for r in p.runs:
        if old in r.text:
            r.text = r.text.replace(old, new)
            return True
    if old in p.text:
        raise SystemExit(f"'{old}' bị tách qua nhiều run: {p.text[:80]}")
    return False


def main():
    d = docx.Document(SRC)
    P = d.paragraphs
    img_ppr = None
    for p in P:
        if p._p.find(".//" + qn("w:drawing")) is not None:
            img_ppr = p._p.find(qn("w:pPr"))
            break

    intro = next(p for p in P if p.style.name == "Normal" and APPX_OLD in p.text)
    replace_in_runs(intro, APPX_OLD, APPX_NEW)

    # 1) đổi số cũ (chỉ trong Chương 3, trước khi chèn mục mới)
    ch3 = next(i for i, p in enumerate(P) if p.style.name == "Heading 1" and p.text.startswith("CHƯƠNG 3."))
    ch4 = next(i for i, p in enumerate(P) if p.style.name == "Heading 1" and p.text.startswith("CHƯƠNG 4."))
    anchor = None
    for p in P[ch3:ch4]:
        if p.text.startswith("3.3. Kiến trúc tổng thể"):
            anchor = p
        for old, new in RENUM:
            if old in p.text:
                # mỗi đoạn chỉ có một số mục / số hình: đổi xong thì dừng, để "Hình 3.14" không bị khớp lại "Hình 3.1"
                replace_in_runs(p, old, new)
                break
        if INTRO_OLD in p.text:
            replace_in_runs(p, INTRO_OLD, INTRO_NEW)
    assert anchor is not None

    def make(kind, *args):
        if kind in ("h1", "h2", "h3"):
            style = {"h1": "Heading 1", "h2": "Heading 2", "h3": "Heading 3"}[kind]
            return [d.add_paragraph(args[0], style=style)._p]
        if kind == "p":
            return [d.add_paragraph(args[0], style="Normal")._p]
        name, caption = args
        path = os.path.join(IMG, name + ".png")
        w_px, h_px = Image.open(path).size
        w_cm, h_cm = MAX_W, MAX_W * h_px / w_px
        if h_cm > MAX_H:
            w_cm = MAX_W * MAX_H / h_cm
        ip = d.add_paragraph()
        ip._p.insert(0, copy.deepcopy(img_ppr))
        ip.add_run().add_picture(path, width=Cm(w_cm))
        cp = d.add_paragraph(caption, style="CaptionFigure")
        return [ip._p, cp._p]

    # 2) mục 3.3 mới
    for item in CH3:
        for el in make(*item):
            anchor._p.addprevious(el)

    # 3) Phụ lục C ở cuối thân văn bản (trước sectPr cuối)
    body = d.element.body
    last_sect = body[-1]
    assert last_sect.tag == qn("w:sectPr")
    for item in APPC:
        for el in make(*item):
            last_sect.addprevious(el)

    # 4) DANH MỤC HÌNH VẼ ngay sau mục lục (trước đoạn chứa sectPr của phần đầu)
    P = d.paragraphs
    toc = next(i for i, p in enumerate(P) if p.text == "MỤC LỤC")
    sect_p = next(p for p in P[toc:] if p._p.find(qn("w:pPr") + "/" + qn("w:sectPr")) is not None)
    title = d.add_paragraph("DANH MỤC HÌNH VẼ", style="FrontTitle")
    fld = d.add_paragraph()
    fld.paragraph_format.first_line_indent = Cm(0)

    def fld_run(kind, text=None):
        r = OxmlElement("w:r")
        if kind == "instr":
            t = OxmlElement("w:instrText")
            t.set(qn("xml:space"), "preserve")
            t.text = text
            r.append(t)
        elif kind == "text":
            t = OxmlElement("w:t")
            t.text = text
            r.append(t)
        else:
            c = OxmlElement("w:fldChar")
            c.set(qn("w:fldCharType"), kind)
            r.append(c)
        fld._p.append(r)

    fld_run("begin")
    fld_run("instr", ' TOC \\h \\z \\t "CaptionFigure,1" ')
    fld_run("separate")
    fld_run("text", "Cập nhật trường để hiện danh mục hình vẽ.")
    fld_run("end")
    sect_p._p.addprevious(title._p)
    sect_p._p.addprevious(fld._p)

    d.save(DST)
    print("đã ghi", os.path.normpath(DST))


if __name__ == "__main__":
    main()
