# Mộc Store v1.1 — đặc tả triển khai chuẩn

**Runtime:** Python 3.12 Standard Library + SQLite. **Offline:** 100%. **LLM/GPU/trọng số học:** 0.
Mô-đun công thức chuẩn: moc/agent/store.py. retrieval.py điều phối FTS5, Python scorer và đồ thị; ranking.py là facade tương thích cho tiện ích.

## 1. Chuẩn hóa và query features

1. Thay đ/Đ bằng d/D.
2. Chuẩn Unicode NFD, lowercase, bỏ ký tự Unicode Mark (Mn).
3. Thay ký tự ngoài [a-z0-9\\s] bằng dấu cách, strip, split.
4. Giữ token có độ dài từ 2 và loại hợp stopwords tiếng Việt + tiếng Anh.
5. Bản đồ concept cố định:
   - author → tac gia
   - poem → tho
   - incomplete → khuyet cau
   - complete → day du
   - genre → the loai
   - edition → phien ban
   - status → trang thai
   - Chiều Việt→Anh tương ứng cũng được hỗ trợ.
6. Q gồm token gốc và token mở rộng; Q_bigram là bigram từ token gốc trước mở rộng. Bigram dùng dấu phân cách nội bộ riêng, không thay văn bản nguồn.

## 2. BM25-MML — saturation riêng theo trường

FTS5 chỉ lọc ứng viên. Cả nhánh FTS5 lẫn Python scan gọi đúng một hàm bm25_mml_scores().

Với f ∈ {title, author, body}:
- dl_f(d) là số token trong trường f; avgdl_f là trung bình riêng trường f trên toàn corpus.
- Km_f(d) = 1.5 * (1 - 0.75 + 0.75 * dl_f(d) / max(avgdl_f, 1.0)).
- TFsat_f(t,d) = (2.5 * tf_f(t,d)) / (Km_f(d) + tf_f(t,d)).
- IDF(t) = ln(1 + (N - df(t) + 0.5)/(df(t) + 0.5)).
- SBM25(q,d) = Σ IDF(t) * (3*TFsat_title + 2*TFsat_author + 1*TFsat_body) với t ∈ Q ∪ Q_bigram.

df(t) đếm số tài liệu có term ở ít nhất một trường. N loại poetry_collection; vì thế tập Quốc Âm Thi Tập vẫn có 254 bài độc lập, không tính nút tập thơ metadata.

## 3. Exact, partial, Jaccard và Levenshtein

- ID hoặc nhan đề chuẩn hóa khớp hoàn toàn: S_exact=5.0.
- Khớp một phần nhan đề: S_exact=2.0.
- Không khớp: S_exact=0.0.
- J(q,d) so tập token query với title + author + aliases; không dùng body. Jaccard được lưu trong breakdown để kiểm tra độ phủ metadata và làm căn cứ cạnh shared_terms. Đặc tả không gán thêm trọng số Jaccard vào S_final, nên implementation không tự thêm một hạng điểm mới.
- Levenshtein chỉ chạy nếu toàn query không có exact/partial và không có BM25 dương (SBM25 < 1e-9). Chỉ xét ID/title/author/aliases; ngưỡng 0.80. Đây là danh sách gợi ý gần đúng, không tự nâng thành exact hoặc bằng chứng xếp hạng vì công thức S_final không chỉ định trọng số Levenshtein.

## 4. Typed verified graph

- Node types: record, author, genre, edition, status.
- Edge types: author_of, written_by, in_genre, has_edition, variant_of, next_poem, prev_poem, has_status, shared_terms.
- graph_nodes và graph_edges là schema typed riêng; bảng relations cũ được giữ để tương thích dữ liệu SQLite, không dùng làm adjacency cho ranking v1.1.
- Chỉ duyệt verified=1. Author/genre/edition/variant/sequence edges chỉ được verified từ trường ID/metadata tường minh có trạng thái phù hợp. Các liên kết ID mơ hồ hoặc không phân giải được không được tạo.
- shared_terms chỉ lấy title + aliases, tuyệt đối không lấy author/body; điều kiện Jaccard ≥ 0.12 và giao ≥ 2 token. Cạnh mang nhãn lexical-only, không khẳng định liên hệ văn học.
- Với đường p có L cạnh: path_score(p) = 0.7^(L-1) * Π weight(e).
- S_graph(v) là tổng điểm của tối đa ba đường hợp lệ tốt nhất tới v, giới hạn 5 seeds, 6 node record liên quan, 2 hops; shortest path tối đa 3 hops.
- Không có đường: thông điệp cố định "chưa tìm thấy quan hệ được kiểm chứng".

## 5. Min-max, relevance energy và ranking

Min-max dùng EPS=1e-9:
- Nếu max-min > EPS: (x-min)/(max-min).
- Nếu max=min > EPS: 1.0 cho mọi phần tử.
- Nếu max <= EPS: 0.0 cho mọi phần tử.

M(d)=source_quality(d)*Q_verify(d).
R(q,d)=norm(S_BM25(q,d)+0.5*S_graph(q,d)).
E_rel(q,d)=M(d)*R(q,d)^2.

S_non_exact = 1.0*norm(S_BM25) + 2.0*norm(S_graph) + 0.5*norm(E_rel).

S_final = 0 nếu exact≤0, BM25≤0 và graph≤0.
Ngược lại: S_final = 1.0*S_exact + S_non_exact*Q_verify*C + Delta_fb.

Neo exact luôn ở ngoài phép nhân Q_verify*C để giữ tác phẩm có văn bản khuyết khi tra cứu trực tiếp theo ID/nhan đề.

**Source quality:** store đọc giá trị số sourceQuality/source_quality nếu metadata cung cấp và clamp vào [0,1]. Các bản ghi hiện có chưa có trường này một cách nhất quán; mặc định trung tính là 1.0, không suy đoán từ số lượng URL hoặc tự đánh giá nguồn.

## 6. Verification, completeness và feedback

Q_verify: verified=1.0; unverified/không có xác nhận=0.6; disputed=0.3. Trạng thái disputed có ưu tiên cao nếu xuất hiện trong metadata.

C: complete=1.0; incomplete=0.3; unknown=0.1. Đọc từ contentReferenceStatus, textStatus và trường completeness tương ứng; không suy diễn nội dung bài thơ bị khuyết.

raw_fb = clamp(good-bad, -20, 20).
Delta_fb = 3*tanh(raw_fb/5); feedback nằm ngoài E_rel và ngoài S_non_exact.
Bảng audit feedback được giữ. Bảng feedback_targets có UNIQUE(turn_id,record_id); vote lặp cùng lượt/tác phẩm thay target cũ. Reset/rollback xóa cả audit và effect tương ứng, không sửa kho văn học.

## 7. Time decay và EvidencePack

- D_time = 2^(-delta_t/30); chỉ áp dụng memory/feedback mutable, không áp dụng cho sự thật văn học canonical.
- Stable softmax tính top K≤8, trừ s_max; budget_i=max(1,floor(B_total*p_i)). Theo công thức này, tổng budget có thể thấp hơn hoặc cao hơn B_total do floor và minimum 1; không tự phân phối phần dư ngoài công thức đã chốt.

## 8. Hằng số khóa

| Tên | Giá trị | Tên | Giá trị |
|---|---:|---|---:|
| BM25_K1 | 1.5 | BM25_B | 0.75 |
| W_FIELD_TITLE | 3.0 | W_FIELD_AUTHOR | 2.0 |
| W_FIELD_BODY | 1.0 | EXACT_ID_TITLE | 5.0 |
| PARTIAL_TITLE | 2.0 | LEV_THRESHOLD | 0.80 |
| W_EXACT | 1.0 | W_BM25 | 1.0 |
| W_GRAPH | 2.0 | W_ENERGY | 0.5 |
| ALPHA_RESONANCE | 0.5 | Q_VERIFY | 1.0 / 0.6 / 0.3 |
| C | 1.0 / 0.3 / 0.1 | FEEDBACK_CAP | 3.0 |
| FEEDBACK_TAU | 5.0 | FEEDBACK_RAW_CLAMP | 20 |
| MAX_PRIMARY_RECORDS | 8 | MAX_GRAPH_SEEDS | 5 |
| MAX_RELATED_RECORDS | 6 | GRAPH_MAX_HOPS | 2 |
| GRAPH_SHORTEST_MAX_HOPS | 3 | GRAPH_TOP_K_PATHS | 3 |
| GRAPH_GAMMA | 0.7 | JACCARD_MIN | 0.12 |
| SHARED_INTER_MIN | 2 | EPS | 1e-9 |
| TIME_HALF_LIFE_DAYS | 30.0 | | |

## 9. Bảo toàn văn học

Giữ nguyên văn bản nguồn, ID, đường dẫn, provenance và tác phẩm khuyết, gồm nhan-tran, tru, nghien-trung-nguu. Không tự lấp câu thiếu, không nối knowledge nội bộ repository vào bằng chứng văn học, không dùng điểm ranking làm điểm đánh giá chất lượng thơ.
