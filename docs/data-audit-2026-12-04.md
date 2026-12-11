# Kiểm toán dữ liệu và tính toàn vẹn — 04/12/2026

## 1. Ảnh chụp danh mục hiện tại

| Nhóm | Số lượng |
|---|---:|
| Tác giả | 82 |
| Tác phẩm | 94 |
| Mục từ điển thể loại | 24 |
| Quyển lý thuyết | 18 |
| **Tổng bản ghi trong manifest** | **218** |

Kho có 82 hồ sơ tác giả chi tiết và 94 hồ sơ tác phẩm chi tiết; ID trong index được đối chiếu với ID/đường dẫn chi tiết. Danh mục tác phẩm và tác giả không có ID hoặc tiêu đề trùng sau chuẩn hóa dấu tiếng Việt tại lần kiểm tra này.

## 2. Những sửa đổi đã thực hiện trong đợt rà soát

- Đồng bộ `sourceReferences` từ hồ sơ chi tiết lên index cho những hồ sơ đã có nguồn: **4/82 tác giả** và **10/94 tác phẩm**. Hash offline của bốn index dữ liệu được cập nhật theo Git blob SHA-1 thực.
- Sửa nhan đề `Ca Dao Thân Thân` thành **Ca Dao Than Thân** (đúng cụm “than thân”); loại các thẻ “ngụ ngôn” và “gia đình” không phù hợp với bản ghi.
- Sửa loại hình của “Chiếu Dời Đô”, “Bình Ngô Đại Cáo” và “Hịch Tướng Sĩ” sang `van-chinh-luan`; rà lại một số thẻ gắn không đúng nội dung như gia đình/nông thôn/tình yêu trong các bản ghi Cô Tô, Đăm Săn, Hoàng Hạc Lâu, Mặt Đường Khát Vọng và Tĩnh Dạ Tứ.
- Bổ sung bốn mục từ điển có liên kết tới bản ghi tương ứng: **Chiếu, Sử thi, Trường ca, Văn tế**; gắn nguồn học thuật cho cả bốn. Mục Trường ca được sửa để nêu rõ tranh luận về ranh giới thể loại, không đồng nhất trường ca với mọi bài thơ dài hoặc với sử thi. Cập nhật node manifests từ danh mục mới, không để số lượng 20 cũ.
- “Chiếu Dời Đô”: bổ sung niên đại 1010 và nguồn nghiên cứu văn bản của Viện Nghiên cứu Hán Nôm. Nguồn xác định bài Thiên đô chiếu do Lý Thái Tổ tự tay viết trong sự kiện dời đô năm 1010; đồng thời ghi nhận các dị bản văn bản.
- “Mặt Đường Khát Vọng”: bổ sung mốc hoàn thành tháng 12/1971 và xuất bản tháng 01/1974 theo VietnamPlus; lưu riêng `era: 1971` và `publicationDate: 1974-01`.
- “Nam Quốc Sơn Hà”: giữ “Khuyết danh” là tác giả, thêm `authorshipStatus: disputed` và ghi sự quy thuộc truyền thống cho Lý Thường Kiệt như một giả thuyết, không phải kết luận chắc chắn.
- Đưa cả 75 danh ngôn về trạng thái xác minh rõ ràng: **70 `needs-source`**, **4 `original-in-repository`** (đối chiếu thấy trùng nguyên văn trong tài liệu nội bộ), **1 `translated-paraphrase`**. “Cần nguồn” không có nghĩa câu chắc chắn sai; các mục này không nên được hiển thị như trích dẫn đã xác minh.

Nguồn tham khảo cho các sửa đổi có tác động đến thuộc tính:
- Chiếu (mục từ điển) — bài nghiên cứu thể loại tại Tạp chí Khoa học ĐHQGHN: https://js.vnu.edu.vn/SSH/article/download/3191/2793\n- Sử thi — nghiên cứu thể loại của HNUE và bài viết về lịch sử nghiên cứu sử thi Việt Nam: https://nguvan.hnue.edu.vn/Nghi%C3%AAn-c%E1%BB%A9u/p/199 ; https://www.vanhoahoc.edu.vn/nghien-cuu/van-hoa-viet-nam/van-hoa-cac-dan-toc-thieu-so/686-nguyen-xuan-kinh-qua-trinh-suu-tam-va-nhan-thuc-ly-luan-doi-voi-su-thi-viet-nam.html\n- Trường ca — bài nghiên cứu đăng Tạp chí Khoa học ĐH Sư phạm TP.HCM, nghiên cứu tại HNUE và Hội Nhà văn Việt Nam: https://journal.hcmue.edu.vn/index.php/hcmuejos/article/download/1505/1496 ; https://nguvan.hnue.edu.vn/Nghi%C3%AAn-c%E1%BB%A9u/V%C4%83n-h%E1%BB%8Dc-d%C3%A2n-gian/p/qua-trinh-suu-tam-va-nhan-thuc-ly-luan-doi-voi-su-thi-o-viet-nam-219 ; https://vanvn.vn/dau-hoi-truong-ca-trong-van-hoc-viet/\n- Văn tế — Viện Nghiên cứu Hán Nôm, bài nghiên cứu về văn tế Việt Nam thời trung đại: https://hannom.vass.gov.vn/nghien-cuu-van-ban/mot-so-suy-nghi-ve-van-te-viet-nam-thoi-trung-dai-tap-chi-han-nom-so-5-84-2007-tr-52-58-506159\n- Chiếu Dời Đô — Viện Nghiên cứu Hán Nôm, bài nghiên cứu văn bản: https://hannom.vass.gov.vn/nghien-cuu-van-ban/ve-bai-thien-do-chieu-trong-dai-viet-su-ky-toan-thu-va-cac-tai-lieu-lien-quan-tap-chi-han-nom-so-4-101-2010-tr-21-29-506648
- Mặt Đường Khát Vọng — VietnamPlus, thông tin 9 chương, thời điểm hoàn thành và xuất bản: https://www.vietnamplus.vn/doc-truong-ca-mat-duong-khat-vong-cua-nha-tho-nguyen-khoa-diem/690328.vnp
- Nam Quốc Sơn Hà — bài nghiên cứu/khảo cứu văn bản Hán Nôm: https://hannom.vass.gov.vn/web/tchn/DATA1/0201v.htm ; HNUE: https://nguvan.hnue.edu.vn/Nghi%C3%AAn-c%E1%BB%A9u/V%C4%83n-h%E1%BB%8Dc-Vi%E1%BB%87t-Nam-trung-%C4%91%E1%BA%A1i/p/nen-chon-tac-pham-nao-la-som-nhat-cua-van-hoc-trung-dai-viet-nam-378

## 3. Hồ sơ ngoài danh mục hoạt động

Tại thời điểm lập báo cáo, thư mục `data/tac-pham-chua-xac-minh/` có **20 hồ sơ**. Sau đó, kho đã chuyển các hồ sơ này vào `data/tac-pham/cho-xac-minh/`; đường dẫn thứ hai là cấu trúc hiện tại:
- 18 hồ sơ `needs-source`: chưa có ấn bản, biểu ghi thư viện hoặc văn bản đủ để xác nhận; giữ ngoài danh mục hoạt động.
- 1 hồ sơ `duplicate-record`: “Người tử tù” trùng bản ghi canonical “Chữ người tử tù”.
- 1 hồ sơ `reclassified-as-dictionary-entry`: “Tái ông thất mã” là điển tích, liên kết tới `data/tu-dien/dien-tich.json`, không phải tác phẩm độc lập.

Validator hiện kiểm tra trạng thái hợp lệ, tính inactive, lý do lưu trữ, liên kết bản ghi canonical và đường dẫn đích của dữ liệu được phân loại lại.

## 4. Những khoảng trống còn tồn tại

| Trường còn thiếu | Tác giả (82) | Tác phẩm (94) |
|---|---:|---:|
| `era` | 60 | 4 |
| `style` (tác giả) | 9 | — |
| `tags` | 2 | 1 |
| `cam_xuc` (tác phẩm) | — | 16 |
| `sourceReferences` | 78 | 84 |

Các trường này chưa được tự động điền bằng suy luận từ từ khóa. Ví dụ, một từ xuất hiện trong tiểu sử không đủ để kết luận quốc tịch, thời đại, phong cách hoặc cảm xúc của tác giả/tác phẩm. Chúng cần nguồn và biên tập có trách nhiệm.

## 5. Sửa công cụ và quy trình an toàn dữ liệu

- `tools/enrich_metadata.py` nay chỉ báo cáo trường thiếu; không gán tự động quốc tịch, thời đại, phong cách, thẻ hoặc cảm xúc bằng so khớp chuỗi.
- `tools/auto_fill_content.py` nay chỉ báo cáo hồ sơ thiếu/nội dung ngắn; không ghi nội dung mẫu vào file.
- Hai workflow `auto-enrich-data.yml` và `auto-fill.yml` chỉ chạy thủ công, quyền `contents: read`, không tự commit dữ liệu suy đoán.
- `split_authors.py` và `split_works.py` xác thực cả lô đầu vào trước khi ghi, dừng khi ID lỗi/trùng và giữ lại file Master; không tự xóa nguồn.
- Validator kiểm tra liên kết nguồn, trạng thái danh ngôn, hồ sơ lưu trữ và sự khớp giữa index/detail.
- Data contract tests xác minh số lượng, ID, liên kết, provenance, manifest và hash offline.

## 6. Giới hạn xác minh

Đã kiểm kê cây repository (327 file tại ảnh chụp trước cập nhật), đọc/đối chiếu toàn bộ 82 hồ sơ tác giả và 94 hồ sơ tác phẩm cùng index, dữ liệu phụ trợ được chọn, công cụ Python, workflow và test contract. Đây **không** phải xác nhận học thuật cho mọi câu trong 176 hồ sơ chi tiết. Trong 176 hồ sơ tác giả/tác phẩm, 14 hồ sơ có `sourceReferences` (4 tác giả, 10 tác phẩm). Ngoài ra, bốn mục từ điển thể loại mới đều có nguồn tham khảo. Việc lưu URL không tự chứng minh toàn bộ mệnh đề; nội dung nguồn vẫn cần được đối chiếu khi sử dụng.

Không đủ dữ liệu để xác minh toàn bộ các mô tả, niên đại, dị bản, cách diễn giải và câu danh ngôn còn lại. Những mục này được giữ ở trạng thái cần nguồn thay vì tự suy đoán.
