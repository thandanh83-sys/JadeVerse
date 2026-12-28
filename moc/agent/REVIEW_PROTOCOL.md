# Quy trình nghiệm thu thủ công cho Mộc

**Trạng thái:** quy trình và biểu mẫu; chưa có cạnh Graph hoặc nhãn benchmark nào được duyệt bởi tài liệu này.  
**Phạm vi:** kiểm định quan hệ Graph và benchmark truy xuất; không thay đổi Store v1.2, công thức xếp hạng hoặc corpus.

## 1. Nguyên tắc bắt buộc

1. Dữ liệu truy xuất, điểm BM25, tên cạnh Graph hoặc kết quả của Mộc không tự trở thành ground truth.
2. Mỗi quyết định cần người duyệt, thời điểm, nguồn gốc kiểm tra và lý do có thể kiểm toán.
3. Chưa có quyết định hợp lệ thì trạng thái tiếp tục là `unverified`; không suy ra `verified` từ việc cạnh tồn tại, có weight hoặc được retrieval sử dụng.
4. Không chọn một tác giả hoặc phiên bản thắng khi nguồn bất đồng. Ghi `uncertain` hoặc `conflict` và giữ nguyên trạng thái cần xem xét.
5. Tách hai kết luận: **đúng cấu trúc/provenance** không đồng nghĩa **đúng ngữ nghĩa**. HMAC attestation xác nhận tính toàn vẹn của payload đã ký, không chứng minh nội dung câu trả lời đúng.

## 2. Duyệt 1.016 cạnh Graph chưa xác minh

Nguồn danh sách chuẩn là artifact `moc-graph-unverified-review.json` do workflow Mộc tạo. Artifact này là snapshot đọc-only; phải đối chiếu commit SHA của artifact trước khi duyệt.

Với từng cạnh, người duyệt cần kiểm tra:

- `edge_id`, `relationship`, hai đầu `source`/`target`, `weight` và `evidence_note`.
- ID bản ghi, tiêu đề, loại nút, đường dẫn nguồn và repository path ở cả hai đầu nếu có.
- Nội dung nguồn thực tế tại đúng đường dẫn; không dùng tên cạnh hoặc `evidence_note` thay cho nguồn.
- Quan hệ có được nguồn xác nhận trực tiếp hay chỉ là suy luận từ metadata, trùng từ khóa, thứ tự trong tập hoặc thông tin không đủ rõ.
- Tính nhất quán với những bản ghi liên quan; nếu có nhiều nguồn mâu thuẫn, phải giữ kết quả ở trạng thái cần xem xét.

### Kết quả duyệt được phép

| Decision | Ý nghĩa | Hành động |
|---|---|---|
| `verified` | Nguồn sơ cấp/đáng tin xác nhận đúng quan hệ và đúng hai endpoint | Chỉ sau phê duyệt rõ ràng mới được xem xét chuyển cạnh sang verified |
| `rejected` | Quan hệ sai, endpoint sai hoặc không có căn cứ | Giữ cạnh không được dùng làm bằng chứng; ghi lý do |
| `uncertain` | Nguồn thiếu, mâu thuẫn, không đọc được hoặc chỉ hỗ trợ gián tiếp | Giữ `unverified`; không sử dụng cho traversal sự kiện |

### Biểu mẫu ledger cho mỗi quyết định

Lưu quyết định ngoài Store v1.2, theo JSONL hoặc một tệp review có version control:

```json
{
  "review_schema": "moc.graph-review.v1",
  "edge_id": "ID lấy nguyên văn từ artifact",
  "source_node_id": "ID endpoint nguồn",
  "relationship": "loại cạnh",
  "target_node_id": "ID endpoint đích",
  "decision": "verified | rejected | uncertain",
  "reviewer": "định danh người duyệt",
  "reviewed_at": "ISO-8601 timestamp",
  "source_refs": [
    {
      "path": "data/đường-dẫn-thực-tế.json",
      "record_id": "ID bản ghi nguồn",
      "field_or_span": "JSON path như note, content.body, versions/0/text; có thể dùng note[0:80] cho span ký tự",
      "excerpt": "Đoạn trích nguyên văn tối đa 500 ký tự",
      "excerpt_sha256": "SHA-256 của đoạn trích nguyên văn"
    }
  ],
  "rationale": "Lý do ngắn, gắn với chứng cứ",
  "conflict_status": "none | unresolved"
}
```

**Cú pháp `field_or_span` được validator chấp nhận:** tên trường cấp một (ví dụ `body`), đường dẫn lồng nhau dùng dấu chấm hoặc dấu gạch chéo (ví dụ `content.body`, `versions/0/text`, `/content/body`), chỉ số mảng bằng `[0]`, và span chuỗi bằng `field[start:end]`. Excerpt phải xuất hiện trong đúng giá trị được trỏ tới; excerpt nằm ở trường khác của cùng record sẽ bị từ chối.

Không điền tên reviewer, thời gian, excerpt hash hoặc quyết định hộ người duyệt. Không commit ledger có các giá trị placeholder như một quyết định thật. Nếu thay đổi snapshot corpus/artifact, phải rà soát lại những quyết định phụ thuộc vào nguồn đã đổi.

### Cổng kiểm tra trước khi cập nhật trạng thái Graph

- Ledger phải có đúng một quyết định cho mỗi `edge_id` trong batch; không có ID trùng, thiếu endpoint hoặc edge lạ.
- `verified` đòi hỏi tối thiểu một nguồn thực tế, hash khớp, hai endpoint khớp và rationale cụ thể.
- `rejected`/`uncertain` không được tự động chuyển thành verified.
- Quan hệ `author_of`, `written_by`, `has_edition`, `has_status`, `in_genre` phải được duyệt theo ý nghĩa riêng; không suy rộng kết quả của một loại quan hệ sang loại khác.
- Không ghi trực tiếp quyết định vào Store v1.2 bằng một script cập nhật hàng loạt. Cần thay đổi có review, test rollback, audit trước/sau và commit có thể truy nguyên.

## 3. Xây benchmark truy xuất 1.000 case do con người duyệt

Validator chuẩn: `tools/validate_moc_benchmark.py`. `tools/review_moc_benchmark.py` chỉ chạy Mộc preflight về cấu trúc và provenance, không gắn trạng thái duyệt. Validator nghiệm thu mặc định đòi hỏi cả preflight hợp lệ lẫn object `human_review` có attestation khớp; `--preflight-only` chỉ là kiểm tra kỹ thuật và không được tính là ground truth.

### Phân phối bắt buộc

| Category | Số case |
|---|---:|
| `exact_id_path_title` | 150 |
| `bm25_content` | 200 |
| `metadata_author` | 150 |
| `graph_relationship` | 150 |
| `variants_composite` | 100 |
| `reasoning_analysis` | 100 |
| `ambiguous_missing` | 100 |
| `regression_language` | 50 |
| **Tổng** | **1.000** |

### Trường tối thiểu ở mỗi case

- `query_id`: duy nhất; `query`: câu hỏi cố định của benchmark.
- `category`: một trong 8 loại trên.
- `evidence_mode`: `record` hoặc `work`.
- `expect_abstain`: boolean; case abstain không có `relevant_records`; case không abstain phải có ít nhất một bản ghi liên quan.
- `relevant_records`: từng mục có `id`, `work_id`, `path` và `source_excerpt` nguyên văn cùng `source_excerpt_sha256`.
- `forbidden_record_ids`: danh sách ID không được trả về trong ngữ cảnh của case.
- `acceptance`: tiêu chí đạt cụ thể, kiểm tra được.
- `moc_preflight`: kết quả kiểm tra cấu trúc/provenance do Mộc tạo; chỉ có trạng thái `passed` hoặc `failed`, không phải phê duyệt ground truth.
- `human_review`: object do người duyệt nhập, gồm `decision: "approved"`, `reviewer` (định danh người thật), `reviewed_at` (ISO-8601 có timezone), `rationale` và đủ 5 kiểm tra: `query_relevance`, `source_evidence`, `answerability`, `forbidden_records`, `acceptance_rule`.
- `human_review_attestation_sha256`: hash ràng buộc phần query/labels và object `human_review`; mọi sửa đổi sau duyệt làm hash không còn hợp lệ. Hash này phát hiện thay đổi dữ liệu, không tự xác thực danh tính người duyệt.

Validator xác minh đường dẫn phải nằm trong `data/`, file tồn tại trong repo, excerpt tối thiểu 12 ký tự, hash SHA-256 khớp và excerpt xuất hiện nguyên văn trong file nguồn. Mỗi cặp record/path không lặp, query ID không trùng, reviewer phải có giá trị và reviewed_at phải là timestamp ISO-8601 hợp lệ có timezone; phân phối và tổng case phải khớp chính xác.

### Cách tạo và phê duyệt

1. Chọn case từ câu hỏi sử dụng thực tế hoặc thiết kế thủ công theo từng category; không lấy top result của Mộc làm nhãn.
2. Chọn excerpt ngắn, đủ nhận dạng và nguyên văn từ file data nguồn; tính SHA-256 trên UTF-8 chính xác của excerpt.
3. Chạy Mộc preflight để kiểm tra schema, đường dẫn, excerpt, hash, record binding và tính nhất quán của nhãn. Kết quả chỉ được ghi vào `moc_preflight`; tuyệt đối không coi đó là duyệt.
4. Người duyệt độc lập đọc câu hỏi và nguồn, xác định relevant IDs, forbidden IDs, answerability và acceptance; ghi object `human_review` gồm định danh người duyệt, thời điểm thực tế, rationale và đủ năm kiểm tra bắt buộc.
5. Tạo `human_review_attestation_sha256` bằng hàm `human_review_digest(case)` trong validator; hash chỉ ràng buộc nội dung, không thay thế xác minh danh tính hoặc review thực tế.
6. Chạy validator mặc định (không dùng `--preflight-only`) và lưu báo cáo cùng commit SHA của corpus/benchmark. Chỉ trạng thái validator này mới đủ điều kiện cho benchmark acceptance.
7. Chạy retrieval benchmark trên chính snapshot đã khóa; giữ riêng labels, raw results, metric report và phiên bản cấu hình.
8. Không điều chỉnh weight/formula để khớp benchmark rồi dùng chính benchmark đó làm bằng chứng độc lập. Nếu điều chỉnh ranking, cần benchmark holdout mới do người khác duyệt.

### Diễn giải kết quả

- 40-case hiện hữu chỉ là diagnostic/regression fixture; không được gọi là human-reviewed benchmark.
- Workflow báo SUCCESS khi file 1.000 case chưa tồn tại có thể chỉ có nghĩa bước validation có điều kiện đã bỏ qua. Khi file tồn tại, Mộc preflight không được tự phê duyệt; validator strict phải xác nhận đủ human_review và attestation của cả 1.000 case.
- Một con số Recall/Precision không có reviewed labels không chứng minh chất lượng toàn corpus.
- Phải báo cáo riêng record-level và work-level retrieval, abstention, false positives, latency, nhóm lỗi và cỡ mẫu.

### Kiểm định ledger trước khi nhập vào quy trình kiểm soát

Công cụ kiểm định độc lập: `tools/validate_moc_graph_review.py`.

```bash
python tools/validate_moc_graph_review.py \
  --queue moc-graph-unverified-review.json \
  --ledger moc-graph-review.jsonl \
  --repo-root .
```

Thêm `--require-complete` để yêu cầu ledger có quyết định cho toàn bộ edge trong snapshot. Mặc định cho phép duyệt theo batch và báo số cạnh còn thiếu. Validator kiểm tra edge ID, hai endpoint, relationship, reviewer, timestamp có timezone, rationale, quyết định, path nguồn, excerpt nguyên văn và SHA-256; ledger sai hoặc thiếu không được chấp nhận. Exit code 0 là ledger hợp lệ theo schema, 1 là lỗi validation, 2 là lỗi đọc/JSON. Công cụ không sửa SQLite, không cập nhật `verified`, không ghi quyết định trở lại queue.

## 4. Cổng nghiệm thu sau khi review

Chỉ đóng các hạng mục này khi có artifact kiểm tra được:

- Graph: tổng số cạnh trong snapshot, số verified/rejected/uncertain, số nguồn/hash lỗi, số conflict còn mở và coverage theo từng relationship type.
- Benchmark: đủ 1.000 case đúng phân phối, tất cả `approved`, source excerpt/hash hợp lệ, báo cáo metric theo category và commit SHA bất biến.
- Retrieval: cùng một snapshot dữ liệu, cấu hình ghi rõ, không rò internal-file lane vào literary evidence; abstention và forbidden IDs được kiểm tra.
- Regression: Python, JS, Browser E2E, Live Pages và DataHub/Pages acceptance chạy trên cùng SHA cuối.

**Trạng thái hiện tại:** hàng đợi Graph xuất được 1.016/1.016 cạnh nhưng chưa có quyết định duyệt con người; benchmark 1.000 case chưa được populate/review. Mộc preflight chỉ xác minh provenance; không thể thay thế việc duyệt relevance/answerability của con người. Vì vậy hai cổng này tiếp tục OPEN.
