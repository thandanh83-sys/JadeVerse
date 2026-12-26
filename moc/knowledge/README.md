# Mộc Knowledge Corpus — Quốc Âm Thi Tập

## Mục đích

Thư mục này chứa bản corpus phẳng để Mộc nạp vào Knowledge/RAG theo đơn vị **mỗi bài thơ là một bản ghi JSONL**. Nguồn chuẩn vẫn là `data/van/tac-pham/van-ban/thi-ca/quoc-am-thi-tap.json`; không chỉnh sửa bản sao JSONL bằng tay.

## Thành phần

- `corpora/quoc-am-thi-tap.jsonl`: 254 dòng, 254 ID bài thơ duy nhất.
- `corpora/manifest.json`: nguồn, số lượng, trạng thái nạp, các mục khuyết và Git blob SHA-1 để kiểm tra toàn vẹn.

Mỗi bản ghi giữ ID, nhan đề, số thứ tự, văn bản Quốc ngữ, trạng thái văn bản, URL nguồn, ấn bản phiên âm, ghi chú quyền và dị bản (nếu có). Dị bản nằm trong bản ghi bài thơ gốc, không được đếm thành bài độc lập.

## Quy tắc nạp

1. Xác minh SHA-1 của file JSONL khớp `corpusGitBlobSha1` trong manifest trước khi nạp.
2. Đọc JSONL theo từng dòng; từ chối dòng JSON lỗi hoặc ID trùng.
3. Lưu ID bài thơ làm khóa định danh; không ghép chỉ bằng nhan đề.
4. Giữ nguyên `textStatus`, `sourceUrl`, `sourceEdition`, `rightsNote` và `variants` khi lập chỉ mục.
5. Truy xuất phải ưu tiên bằng chứng từ bản ghi; trích dẫn nguồn khi trả lời.
6. Không tự hoàn thiện câu khuyết, không biến dị bản thành văn bản chính, không suy diễn tác giả chắc chắn khi nguồn chỉ ghi quy thuộc.
7. Khi corpus thay đổi, so sánh manifest/hash và chỉ nạp phần thay đổi; không tạo bản ghi trùng.

## Trạng thái văn bản chưa hoàn chỉnh

- `nhan-tran` (249): thiếu câu 7.
- `tru` (252): thiếu câu 6.
- `nghien-trung-nguu` (254): thiếu hai câu cuối.

Giữ nguyên dấu khuyết và trạng thái nguồn; không phục dựng.

## Ranh giới giữa RAG và huấn luyện

- **RAG/Knowledge retrieval:** corpus đã được chuẩn bị cho mục đích truy xuất có dẫn nguồn.
- **Huấn luyện trọng số OM-0:** chưa được cho phép bởi manifest. Cần rà soát quyền sử dụng riêng cho mục đích model-training, quyền riêng tư, chia tập train/validation/test và phê duyệt corpus trước khi chạy trainer.
- Việc tạo file corpus không có nghĩa Mộc đã đọc, ghi nhớ, nạp vào runtime hoặc cập nhật trọng số. Trạng thái hiện tại trong manifest là `prepared-not-yet-loaded-into-running-moc`.

## Nguồn

Nguồn chuẩn: `data/van/tac-pham/van-ban/thi-ca/quoc-am-thi-tap.json`. Bản sao JSONL được tạo tự động từ mảng `selectedPoems` và giữ metadata nguồn/quyền của từng bài.
