# Quy tắc định tuyến dữ liệu Văn

Các danh mục dưới đây là nguồn định danh chuẩn:

- Tác phẩm: `data/van/tac-pham/danh-muc.json`
- Tác giả: `data/van/tac-gia/danh-muc.json`
- Nhóm thể loại: `data/van/the-loai/danh-muc.json`
- Từ điển thể loại: `data/van/the-loai/tu-dien-the-loai.json`

## Quy tắc liên kết bắt buộc

1. ID là khóa liên kết. Không tạo quan hệ tác giả, tác phẩm hoặc thể loại chỉ từ tên hiển thị.
2. Mỗi đường dẫn trong danh mục phải trỏ tới đúng file. Tên file phải khớp ID; thư mục phân loại phải khớp `categoryId`.
3. File chi tiết chỉ hợp lệ khi `id` và `title` trùng với bản ghi danh mục.
4. Quan hệ tác giả dùng `authorId` hoặc trường ID quan hệ được khai báo. Hồ sơ tác giả phải có liên kết ngược tới đúng ID tác phẩm và đúng đường dẫn.
5. `genreIds` chỉ chứa ID có thật trong từ điển thể loại và có `parent` trùng `categoryId`. Nhãn thể loại không ghép được ID thì chỉ giữ làm nhãn, không tạo quan hệ.
6. `textRecordFile` là file metadata văn bản, không mặc định là toàn văn.
7. Chỉ đặt `contentFile` khi file có nội dung văn bản không rỗng, đúng ID, đúng tên và trạng thái xác minh được chấp nhận.
8. Bản ghi có `referenceStatus: "blocked"` bị loại khỏi tìm kiếm và truy xuất cho đến khi xung đột được xử lý.
9. Khi ID, tên, vị trí file hoặc quan hệ không khớp hay còn mơ hồ, không tự sửa bằng suy đoán và không dùng dữ liệu thay thế.

## Trạng thái dữ liệu

- `referenceStatus: "verified"`: đường dẫn đánh giá và phân loại đã đối chiếu.
- `referenceStatus: "blocked"`: bản ghi bị cách ly do xung đột tham chiếu.
- `contentReferenceStatus: "metadata-only-pending-text-verification"`: có file metadata đúng ID/tên nhưng chưa có toàn văn được xác minh.
- `contentReferenceStatus: "unresolved-id-title-mismatch"`: có file cùng ID nhưng tên không trùng; không tạo liên kết.
- `contentReferenceStatus: "verified"`: chỉ dùng khi nội dung gốc đã qua điều kiện xác minh và được đặt trong `contentFile`.

Công cụ đồng bộ: `tools/sync_reference_index.py`.

Bộ kiểm tra: `tools/validate_data.py`, `tools/build_data_map.py` và `tests/reference-routing-integrity.test.mjs`.

## Phân biệt tác phẩm thơ và tập thơ

Trường `workForm` trong danh mục tác phẩm là phân loại hình thức văn bản, không phải thể thơ:

- `individual_poem`: một bài thơ độc lập.
- `poetry_collection`: tập thơ gồm nhiều bài, ví dụ `Quốc Âm Thi Tập`.
- `poetry_anthology`: tuyển tập thơ được tuyển chọn theo tiêu chí.
- `author_poetry_selection`: mục tuyển chọn thơ theo tác giả.
- `thematic_poetry_selection`: mục tuyển chọn thơ theo chủ đề.
- `long_poem_ngam_khuc`: một tác phẩm ngâm khúc dài, không phải tập thơ.
- `narrative_poem`: một tác phẩm truyện thơ.
- `epic_poem`: một trường ca.
- `poem_excerpt`: đoạn trích thuộc một tác phẩm thơ dài khác.

Các mục tập hợp giữ `recordType: "collection"` để hệ thống không trình bày chúng như một sáng tác đơn nhất. UI hiển thị riêng nhãn dạng văn bản.

## Phân biệt hình thức tác phẩm thơ

Trường `workForm` trong `data/van/tac-pham/danh-muc.json` mô tả hình thức văn bản, không phải thể thơ:

- `individual_poem`: một bài thơ độc lập.
- `poetry_collection`: tập thơ gồm nhiều bài (ví dụ: Quốc Âm Thi Tập).
- `poetry_anthology`: tuyển tập nhiều bài theo tiêu chí tuyển chọn.
- `author_poetry_selection`: mục tuyển chọn thơ theo tác giả.
- `thematic_poetry_selection`: mục tuyển chọn thơ theo chủ đề.
- `long_poem_ngam_khuc`: một tác phẩm ngâm khúc dài, không phải tập thơ.
- `narrative_poem`: một tác phẩm truyện thơ.
- `epic_poem`: một trường ca.
- `poem_excerpt`: đoạn trích thuộc một tác phẩm thơ dài khác.

Các bản ghi tập hợp giữ `recordType: "collection"` để không bị trình bày như một sáng tác đơn nhất. Giao diện dùng `workForm` để hiển thị nhãn cụ thể.

## Bản kể lại và văn bản gốc

Các file có `textType: "editorial-retelling"` là bản kể lại mới, không phải bản phiên chép nguyên văn. Chúng phải ghi nguồn tham khảo, dị bản và trạng thái `editorial-retelling-needs-review`; không được nâng thành văn bản gốc đã xác minh chỉ vì đã có nội dung.

