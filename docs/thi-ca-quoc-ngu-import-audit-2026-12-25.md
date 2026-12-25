# Kiểm kê nhập văn bản thi ca Quốc ngữ

Ngày kiểm kê: 2026-12-25  
Nhánh: `main`  
Phạm vi: 31 hồ sơ có `loai_hinh = thi-ca` trong `data/van/tac-pham/danh-muc.json`.

## Kết quả kiểm kê

Đã kiểm tra 31 tệp tại `data/van/tac-pham/van-ban/thi-ca/`.

### Có nội dung văn bản trong trường `content`

| ID | Hiện trạng |
|---|---|
| `banh-troi-nuoc` | 4 câu Quốc ngữ; cần rà soát ấn bản |
| `ban-den-choi-nha` | 8 câu Quốc ngữ; cần rà soát ấn bản |
| `chinh-phu-ngam-khuc` | 412 dòng Quốc ngữ; bản dịch Nôm truyền thống, có ghi chú dị bản |
| `cung-oan-ngam-khuc` | 356 dòng Quốc ngữ; chép theo ấn bản 1905 |
| `hoang-hac-lau` | 8 câu phiên âm Hán–Việt; vừa bổ sung và đối chiếu nguồn |
| `nam-quoc-son-ha` | 4 câu phiên âm Hán–Việt; có ghi chú quy thuộc/dị bản |
| `qua-deo-ngang` | 8 câu Quốc ngữ; cần rà soát ấn bản |
| `tinh-da-tu` | 4 câu phiên âm Hán–Việt; vừa bổ sung và đối chiếu nguồn |
| `tu-tinh` | 8 câu Quốc ngữ; cần rà soát ấn bản |
| `day-thon-vi-da` | 12 dòng Quốc ngữ; cần rà soát ấn bản |
| `thu-dieu` | 8 câu Quốc ngữ; cần rà soát ấn bản |

`quoc-am-thi-tap.json` có 30 bài trong trường `selectedPoems`, nhưng trường `content` vẫn null và 30 bài này không đại diện toàn bộ tập thơ.

### Chưa có toàn văn trong trường `content`

| ID | Tình trạng |
|---|---|
| `tieu-doi-xe-khong-kinh` | Tác phẩm hiện đại; không sao chép toàn văn khi chưa có quyền |
| `luu-huong-ky` | Chưa chốt bản phiên âm/ấn bản; quy thuộc tác giả còn tranh luận |
| `luc-van-tien` | Nguồn Wikisource có bản Quốc ngữ 2082 câu; repo mới lưu trích đoạn |
| `mua-xuan-nho-nho` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `mat-duong-khat-vong` | Tác phẩm hiện đại; không nhập toàn văn khi chưa có quyền |
| `nho-rung` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `nho-dong` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `noi-voi-con` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `sang-thu` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `song` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `tho-che-lan-vien` | Tuyển tập nhiều bài; cần xác định từng văn bản và quyền |
| `tho-moi-tuyen-tap` | Tuyển tập nhiều tác giả; cần xác định từng văn bản và quyền |
| `tho-nguyen-binh-ve-que-huong` | Tuyển chọn theo chủ đề; cần xác định từng văn bản và quyền |
| `truyen-kieu` | Nguồn Wikisource có bản Quốc ngữ Liễu Văn Đường 1866; repo mới lưu 20 câu trích đoạn |
| `tay-tien` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `vieng-lang-bac` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `voi-vang` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `dat-nuoc` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |
| `dong-chi` | Tác phẩm còn bản quyền; không nhập toàn văn khi chưa có quyền |

## Nguồn toàn văn công khai đã xác định

- Truyện Kiều, bản Liễu Văn Đường 1866: https://vi.wikisource.org/wiki/Truy%E1%BB%87n_Ki%E1%BB%81u_%28b%E1%BA%A3n_Li%E1%BB%85u_V%C4%83n_%C3%90%C6%B0%E1%BB%9Dng_1866%29
- Lục Vân Tiên, bản Quốc ngữ 2082 câu: https://vi.wikisource.org/wiki/L%E1%BB%A5c_V%C3%A2n_Ti%C3%AAn_%28b%E1%BA%A3n_Qu%E1%BB%91c_ng%E1%BB%AF_2082_c%C3%A2u%29

Hai nguồn trên cho thấy có văn bản Quốc ngữ đầy đủ ở nguồn ngoài; chưa đồng nghĩa nội dung đã được nhập vào repo. Cần nhập từ bản được phép tái sử dụng, giữ nguyên thông tin ấn bản, dị bản và ghi công theo giấy phép.

## Các thay đổi trong đợt này

- Bổ sung phiên âm Hán–Việt Quốc ngữ cho `tinh-da-tu.json` (4 câu).
- Bổ sung phiên âm Hán–Việt Quốc ngữ cho `hoang-hac-lau.json` (8 câu).
- Cập nhật `data/manifests/data-version.json`; SHA-1 hai tệp văn bản khớp manifest sau khi đọc lại từ `main`.

## Giới hạn nghiệm thu

Chưa thể kết luận hoàn thành 31/31. Hiện có 11 hồ sơ có nội dung trong `content`, 1 hồ sơ tập hợp 30 bài ở `selectedPoems`, và 19 hồ sơ chưa có toàn văn trong `content`. Không đánh dấu tác phẩm hiện đại là hoàn tất bằng cách chép từ nguồn không rõ quyền; không tự dựng phần văn bản còn thiếu.
