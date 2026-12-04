# Báo cáo rà soát dữ liệu — 04/12/2026

## Phạm vi
Đã kiểm kê các nhóm dữ liệu trong `data/`: danh mục và hồ sơ tác giả, tác phẩm, từ điển thể loại, sách lý thuyết, danh ngôn, lời bình, vận khí, prompt chiêm nghiệm, từ điển và manifest. Bốn hồ sơ tác phẩm không đủ căn cứ thư mục được chuyển khỏi danh mục hoạt động và lưu trong `data/tac-pham-chua-xac-minh/`.

Danh mục hoạt động sau rà soát: **81 tác giả, 110 tác phẩm, 20 mục từ điển thể loại, 18 quyển lý thuyết**.

## Sửa đổi có nguồn đối chiếu
- **Nguyễn Công Hoan / Bước đường cùng:** sửa tác giả và mô tả theo Bảo tàng Văn học Việt Nam và biểu ghi thư viện. https://baotangvanhoc.vn/giai-thuong-ho-chi-minh/dot-1/nha-van-nguyen-cong-hoan-1903-1977/ ; https://www.emiclib.com/Item/ItemDetail/1114862
- **Thạch Lam / Duyên Số:** sửa bản ghi nhầm “Hội Chợ”; “hội chợ” là sự kiện trong truyện, không phải nhan đề. https://medialib.qlgd.edu.vn/Uploads/THU_VIEN/shn/2/2016/UserFiles/Tuyen-Tap-Truyen-Ngan-Thach-Lam---Thach-Lam-b8168d5e-a405-4d21-840b-df0fe76c1315.pdf
- **Tình nghĩa thầy trò:** phân loại là tuyển tập của nhiều tác giả, không gán riêng cho Tô Hoài; thư viện mô tả tập gồm 43 truyện. https://thuvienso.laocai.gov.vn/chi-tiet-tin-tuc/-/view-article/1/1648337551144/1648519943620
- **Nam Quốc Sơn Hà:** chuyển tác giả thành khuyết danh, ghi truyền thống gán cho Lý Thường Kiệt như một giả thuyết, không phải dữ kiện chắc chắn.
- **Chinh Phụ Ngâm:** ghi rõ tranh luận về dịch giả bản diễn Nôm. https://www.sggp.org.vn/ba-doan-thi-diem-la-dich-gia-cua-chinh-phu-ngam-post127908.html
- Sửa một số phân loại thể thơ/loại hình ở “Sóng”, “Đây thôn Vĩ Dạ”, “Lục Vân Tiên”, “Ông già và biển cả”; sửa định nghĩa Haiku theo mora, không đánh đồng mora với âm tiết.
- Sửa các trường quốc tịch sai rõ ràng/mâu thuẫn ở nhiều hồ sơ và chuẩn hóa các trường thời đại đang dùng năm giải thưởng hoặc năm mất thay vì giai đoạn sáng tác.

## Hồ sơ cần nguồn bổ sung
“Cây Lúa Còn Dao”, “Thỏi Xà”, “Trái Tim Dũng Cảm”, “Tố Lam” được lưu ngoài danh mục hoạt động và đánh dấu `needs-source`. Điều này không khẳng định các nhan đề chắc chắn không tồn tại; chỉ có nghĩa các hồ sơ hiện tại không cung cấp đủ căn cứ thư mục để trình bày như tác phẩm đã xác minh.

Một số câu danh ngôn thiếu nguồn/tác giả đáng tin cậy được đánh dấu `verificationStatus: needs-source` và không còn được bộ chọn câu danh ngôn hiển thị. Câu thường bị gán cho Aristotle về “lặp đi lặp lại” được chuyển về Will Durant, ghi là bản dịch/diễn ý từ *The Story of Philosophy*.

## Toàn vẹn kỹ thuật và giới hạn
- Thay token giả `hash_1` trong manifest offline bằng Git blob SHA-1 thực cho 12 tệp dữ liệu nền.
- Sửa trình tạo manifest tự động để không làm mất `contemplative-prompts.json` khỏi precache.
- Đồng bộ số lượng manifest, PWA shortcut và quan hệ tác phẩm/tác giả/lý thuyết/thể loại.
- Mở rộng validator và regression test cho JSON, ID, detail-index, cross-reference, manifest, offline hashes và trạng thái bản ghi chưa xác minh.

**Giới hạn:** nguồn thư mục ở trên xác nhận các mục được nêu tại phần sửa đổi có nguồn. Chúng không chứng minh từng câu mô tả trong cả 110 hồ sơ tác phẩm hoặc 81 tiểu sử đã được đối chiếu với bản in gốc. Những hồ sơ thiếu ấn bản/nguồn xuất bản vẫn cần bổ sung thư mục; CI xanh không đồng nghĩa mọi mệnh đề lịch sử đã được chứng thực.
