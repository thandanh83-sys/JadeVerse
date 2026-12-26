# Kho văn bản tác phẩm

Thư mục này dành riêng cho **văn bản tác phẩm gốc hoặc bản dịch/bản chuyển ngữ đã xác định rõ ấn bản và quyền sử dụng**. Nó được tách khỏi `data/van/tac-pham/danh-gia/`, nơi lưu hồ sơ phân tích và đánh giá từng tác phẩm.

## Quy tắc lưu trữ

- Mỗi văn bản phải gắn với ID tác phẩm trong `data/van/tac-pham/danh-muc.json` hoặc một ID được quản lý riêng, kèm thông tin tác giả, ngôn ngữ, ấn bản/dịch giả, nguồn và trạng thái xác minh.
- Không tự suy đoán văn bản từ nhan đề, cũng không coi nội dung phân tích là nguyên tác.
- Chỉ lưu toàn văn khi đã xác định quyền lưu trữ và sử dụng phù hợp. Với văn bản còn bản quyền chưa có quyền lưu, chỉ lưu metadata, nguồn tham khảo và trích dẫn ngắn cần thiết.
- Bản chép, dị bản và bản dịch khác nhau phải được phân biệt; không ghi đè lẫn nhau.

Hiện thư mục này chỉ chứa hướng dẫn cấu trúc. Không có văn bản nguyên tác nào được tạo hoặc chuyển giả định trong đợt tái cấu trúc này.

## Bản kể lại biên soạn

- Có thể lưu bản kể lại mới của truyện dân gian trong hồ sơ văn bản, nhưng bắt buộc đặt `textType: "editorial-retelling"`, mô tả rõ đây không phải bản chép nguyên văn và ghi nguồn dị bản đã đối chiếu.
- Bản kể lại không được đánh dấu là nguyên tác đã xác minh; không đặt `contentFile` và không đổi `contentReferenceStatus` sang `verified` chỉ vì đã có bản kể lại.
- Khi có bản sưu tầm/nguyên tác xác định được ấn bản và quyền sử dụng, lưu thành phiên bản riêng; không ghi đè bản kể lại hoặc trộn các dị bản.

