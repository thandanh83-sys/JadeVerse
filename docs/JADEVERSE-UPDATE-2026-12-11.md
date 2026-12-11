# JadeVerse — cập nhật đồng bộ ngày 11/12/2026

## Nhận diện và giao diện
- Repository hiện dùng tên JadeVerse.
- Nhãn thương hiệu ở thanh điều hướng đã được gỡ hoàn toàn theo yêu cầu; không thay bằng chữ JadeVerse.
- Bách Khoa dùng các nhãn Mộc Kí, Kì Tài và Tinh Hoa.
- Nút lọc Thể loại đã được bỏ khỏi giao diện Bách Khoa. Dữ liệu thể loại và node định tuyến vẫn được giữ vì còn phục vụ phân loại, tra cứu và quan hệ tác phẩm.
- Các nhãn node trong manifest được đồng bộ; ID nội bộ cũ được giữ để tránh phá vỡ routing và liên kết dữ liệu.

## Đường dẫn và PWA
- URL canonical, Open Graph và Twitter trong index.html trỏ đến https://thandanh83-sys.github.io/JadeVerse/.
- PWA manifest dùng tên JadeVerse; shortcut Tác phẩm được đổi thành Tinh Hoa.
- Service Worker dùng namespace cache jadeverse-v0.0.1 và dọn cả cache cũ mang tiền tố vandao-, ngocthanh- khi kích hoạt bản mới.
- README dùng JadeVerse làm tên dự án và cây thư mục gốc JadeVerse/.

## Dọn mã
- Đã xóa CSS selector .nav-brand vì phần tử thương hiệu ở thanh điều hướng đã bị gỡ khỏi HTML.
- Không xóa các module, dữ liệu, node thể loại hoặc mã tìm kiếm chỉ dựa trên tên gọi. Cần có bằng chứng không còn tham chiếu runtime trước khi xóa.

## Các phần chưa được coi là hoàn tất
- Việc đổi tên repository GitHub đã được người dùng thực hiện; cần kiểm tra thủ công cấu hình Pages/homepage nếu metadata cũ còn xuất hiện.
- Native runtime của Mộc hiện được đặt dưới `moc/native/om0/`; CLI, worker, trainer và bộ kiểm thử đã được đổi nhận diện sang Mộc. Runtime chỉ chạy trong native host/CLI, không tự chạy trên GitHub Pages.
- Chưa có checkpoint đã huấn luyện và đánh giá độc lập; không tuyên bố mô hình native đã sẵn sàng suy luận.
- Không thấy thư mục gốc experiments/ trong cây main tại lần rà soát này; không xóa moc/native/om0 vì đây là runtime native được README và kiểm thử tham chiếu.
- Kiểm tra cấu trúc tĩnh hiện tại: 17/17 module và thư mục thể loại tồn tại; 82/82 hồ sơ tác giả và 94/94 hồ sơ tác phẩm có đường dẫn hợp lệ. Đối chiếu cả 82 hồ sơ tác giả cho thấy mọi tác phẩm có `authorId` trong danh mục đều đã được liệt kê trong các mảng quan hệ của tác giả. Đây là kiểm tra liên kết dữ liệu, chưa thay thế xác minh học thuật nguồn hoặc kiểm thử hỏi đáp.
- Các tài liệu audit/checkpoint cũ được giữ nguyên như hồ sơ lịch sử, không sửa hồi tố nội dung tại thời điểm lập tài liệu.

## Kiểm chứng
- Các tệp nhận diện, PWA, Service Worker, manifest node và CSS đã được đọc lại từ main sau khi cập nhật.
- GitHub Actions được kích hoạt bởi các commit cập nhật; trạng thái kết quả cần được đọc từ trang Actions trước khi kết luận kiểm thử đạt.
