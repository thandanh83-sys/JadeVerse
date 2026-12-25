# Mộc Local Agent — runtime độc lập, không LLM

## Mục tiêu

Đây là agent local chạy bằng Python standard library. Nó không nạp mô hình, không tạo trọng số, không gọi ChatGPT/Gemini/Groq hay bất kỳ API suy luận từ xa nào.

## Thành phần

- Agent Controller: nhận một yêu cầu, phân loại ý định, lập kế hoạch truy xuất có giới hạn và gọi bộ tạo câu trả lời.
- Knowledge Store văn học: nạp JSONL hoặc kiểm kê tệp trong `data/`, giữ ID nguồn, đường dẫn, metadata lồng nhau, trạng thái văn bản, URL, ấn bản và ghi chú quyền trong SQLite. Tách rõ `poetry_collection` (tập thơ) khỏi `poem` (bài thơ/tác phẩm thơ độc lập); trường `collectionId` liên kết bài thơ về tập thơ. Khi corpus có `collectionId` và `collectionTitle`, Mộc tạo nút metadata cho tập thơ trong SQLite, không tạo thêm tác phẩm trong catalogue.
- Internal Repository Index: đọc và lập chỉ mục mọi mục Git-tracked trong repository vào bảng SQLite `internal_files` riêng, không giới hạn kích thước. File văn bản UTF-8 được đọc nội dung; file nhị phân được ghi nhận kích thước, SHA-256 và chuỗi ASCII có thể trích xuất; file nhạy cảm theo tên/đường dẫn chỉ lưu marker đã che, không lưu nội dung; khóa/token/password nhận diện được trong file thường cũng được che. File không đọc được vẫn có bản ghi lỗi để kiểm kê, không bị âm thầm bỏ qua. Thư mục `.git` không thuộc manifest; submodule được ghi nhận dưới dạng gitlink/commit, không tự đọc toàn bộ nội dung repo con. Khi chạy trong Git repository, phạm vi là file đã được Git theo dõi; file untracked chưa được đưa vào manifest. Kho nội bộ tách biệt hoàn toàn và không được dùng làm bằng chứng cho câu trả lời văn học công khai.
- Retrieval (Store v1.1): SQLite FTS5 chỉ lọc ứng viên; Python tính BM25-MML duy nhất, bão hòa Michaelis–Menten riêng cho title/author/body, trọng số 3/2/1, field-specific document length và average length. Khi FTS5 tắt, Python scan gọi cùng scorer.
- Typed Graph Store: node types record/author/genre/edition/status; edge types chỉ thuộc author_of, written_by, in_genre, has_edition, variant_of, next_poem, prev_poem, has_status, shared_terms. Chỉ duyệt verified=1. shared_terms chỉ dùng title+aliases, không dùng author/body; Jaccard ≥0.12 và giao ≥2 token. S_graph là tổng tối đa 3 đường tốt nhất, gamma=0.7, 5 seeds, 6 records, 2 hops; shortest path tối đa 3 hops.
- Mộc Store v1.1:
  - IDF(t) = ln(1 + (N - df(t) + 0.5) / (df(t) + 0.5)).
  - Theo từng trường f: Km_f = 1.5 * (1 - 0.75 + 0.75 * dl_f / max(avgdl_f,1)); TFsat_f = 2.5 * tf_f / (Km_f + tf_f).
  - BM25-MML = Σ IDF(t) * (3*TFsat_title + 2*TFsat_author + TFsat_body), gồm query unigrams và bigrams. N loại poetry_collection; corpus Quốc Âm Thi Tập có N=254.
  - Exact ID/nhan đề = 5.0; partial title = 2.0. Levenshtein ≥0.80 chỉ chạy khi cả exact và BM25 rỗng; nó tạo suggestions metadata, không tự thành bằng chứng ranking.
  - Jaccard so Q với title+author+aliases (không body); score được lưu trong breakdown nhưng không tự cộng vào S_final vì đặc tả không cấp trọng số Jaccard.
- Ranking:
  - M(d) = source_quality(d) * Q_verify(d); R(q,d) = norm(BM25 + 0.5*graph); E_rel = M * R².
  - S_non_exact = norm(BM25) + 2*norm(graph) + 0.5*norm(E_rel).
  - S_final = 0 nếu không có exact/BM25/graph; ngược lại exact + S_non_exact * Q_verify * C + Δfb.
  - Q_verify: verified=1.0, unverified=0.6, disputed=0.3. C: complete=1.0, incomplete=0.3, unknown=0.1. Exact luôn ngoài tích Q*C.
  - Min-max EPS=1e-9; flat positive range=1.0, giá trị tối đa ≤EPS=0.0. E_rel không phải điểm chất lượng văn học.
- Source quality:
  - Store đọc sourceQuality/source_quality dạng số trong metadata nếu có và clamp [0,1]. Các bản ghi hiện chưa có trường này đồng nhất; mặc định trung tính 1.0, không tự suy từ số lượng URL.
- Feedback:
  - raw_fb = clamp(good-bad,-20,20); Δfb = 3*tanh(raw_fb/5). Feedback nằm ngoài năng lượng, audit và target UNIQUE(turn_id,record_id), có rollback.
- Time/EvidencePack:
  - Half-life 30 ngày chỉ áp dụng memory/feedback mutable, không decay dữ kiện văn học canonical.
  - Softmax top K≤8 dùng exp(score-s_max); budget_i=max(1,floor(B_total*p_i)).


- Reasoning/Text Composer: sinh ReasoningTrace có bước truy xuất, ID bằng chứng, đường đi đồ thị và bảng phân rã điểm; không tự bịa trích dẫn. Không chấm điểm chất lượng thơ.
- Persistent Memory: lưu hội thoại, phản hồi và preference trong SQLite.
- Feedback Store: good/bad tạo Δfb = 3*tanh(clamp(good-bad,-20,20)/5), cộng ngoài E_rel và S_non_exact. Feedback chỉ đổi xếp hạng, không sửa corpus hay văn bản gốc; UNIQUE(turn_id,record_id), audit và rollback.
- Security Skill (`moc/agent/security.py`) kết hợp 6 playbook phòng thủ nội bộ trong `moc/agent/security_skills/`: phát hiện prompt injection gián tiếp, bảo vệ ranh giới gọi công cụ, quản lý bí mật, gia cố CI/CD và chuỗi cung ứng, xác minh đầu ra/nhật ký, ứng phó sự cố. Registry chỉ đọc Markdown, kiểm tra cấu trúc và không thực thi nội dung skill. Bộ quét đánh dấu đầu vào đáng ngờ và cách ly bản ghi truy xuất có dấu hiệu chỉ dẫn chèn; sự kiện chỉ lưu digest/nguồn/quyết định, không lưu payload. Tool policy mặc định từ chối, chỉ cho phép hai thao tác tra cứu chỉ-đọc được liệt kê.

## Hai launcher

- `Start-Moc.ps1`: đồng bộ nhánh `main` từ GitHub (nếu working tree sạch), sau đó mở website tĩnh tại `http://127.0.0.1:8000/`. Launcher này không khởi chạy Python Local Agent và không tự nạp SQLite.
- `Start-Moc-Agent.ps1`: chạy Python Local Agent; kiểm tra SQLite, nạp corpus Quốc Âm Thi Tập nếu kho văn học chưa có dữ liệu, sau đó khởi chạy agent. Lệnh mặc định của agent sẽ đồng bộ `data/` và lập chỉ mục repository vào hai bảng/kho tách biệt trước phiên hỏi đáp.

## Chạy

Từ thư mục gốc JadeVerse:

\`\`\`powershell
python -m moc.agent --ingest-all --data-root data
python -m moc.agent --ingest-repository --repository-root .
python -m moc.agent --stats
python -m moc.agent --once "Thủ vĩ ngâm"
python -m moc.agent
\`\`\`

Khởi chạy mặc định `python -m moc.agent` sẽ đồng bộ thư mục `data/` và lập chỉ mục repository vào hai kho tách biệt trước khi vào phiên hỏi đáp. `--ingest-all` chỉ nạp kho dữ liệu; `--ingest-repository` chỉ lập chỉ mục repository; `--stats` hiển thị số file nội bộ đã lập chỉ mục. Mỗi lần khởi chạy mặc định đều chạy lại bước đồng bộ; dữ liệu được upsert theo ID/path.

Trong phiên tương tác:
- `/feedback good Câu trả lời hữu ích`: gắn phản hồi với lượt hỏi gần nhất.
- `/feedback bad Cần dẫn nguồn rõ hơn`: lưu đánh giá chưa hài lòng.
- `/feedback neutral`: lưu đánh giá trung lập.
- `/feedback-reset confirm`: xóa toàn bộ phản hồi đã lưu; thao tác cần từ khóa xác nhận.
- `/feedback-reset confirm since YYYY-MM-DD HH:MM:SS`: rollback phản hồi từ mốc thời gian.
- `/preference response_style concise|balanced|detailed`: thay đổi mức độ cô đọng câu trả lời.
- `/stats`: xem số bản ghi tri thức, lượt hội thoại, phản hồi và preference.

Mỗi kết quả hỏi đáp có `turn_id`, `verified` và `verification_code` riêng; mã xác minh thay đổi theo từng lượt. HMAC-SHA256 ràng buộc nội dung, request ID, thời điểm, nonce và digest của danh sách bằng chứng; xác minh trước khi lưu/xuất, từ chối nội dung bị sửa, ngữ cảnh bằng chứng sai, hết hạn hoặc nonce phát lại. Yêu cầu không thuộc văn học bị từ chối. Các playbook an ninh chỉ dùng nội bộ, không mở rộng phạm vi trả lời công khai ngoài văn học. Phản hồi chỉ được lưu làm dữ liệu cải thiện, chưa tự động thay đổi luật suy luận.

Mặc định SQLite nằm tại \`~/.moc/agent-memory.sqlite3\`. Dùng \`--db\` hoặc biến môi trường \`MOC_AGENT_DB\` để đổi vị trí.

## Phạm vi hiện tại

Bản đầu tiên hỗ trợ corpus Quốc Âm Thi Tập 254 bản ghi đã chuẩn bị. Việc nạp vào SQLite chỉ diễn ra khi chạy lệnh \`--ingest\`; commit mã nguồn không tự nạp dữ liệu vào máy local của người dùng.

Bản này là agent xác định (deterministic), không phải LLM. Phần phân tích hiện thực hiện suy luận có giới hạn từ metadata, cấu trúc và dấu hiệu từ vựng trong văn bản đã nạp; chưa phải suy luận ngôn ngữ tổng quát, chưa tự xác minh sự thật bên ngoài và chưa viết sáng tạo tổng quát ngang một mô hình ngôn ngữ lớn. Khi thiếu bằng chứng, Mộc phải nói rõ.

Feedback có tác động giới hạn, có kiểm toán: chỉ thay đổi điểm xếp hạng bằng Δfb bị chặn trong [-3,+3] và không ghi đè tri thức gốc. Preference `response_style` có thể điều chỉnh độ cô đọng phần phân tích. Có lệnh rollback feedback theo toàn bộ lịch sử hoặc mốc thời gian. Đây là học thích nghi có kiểm soát, không phải huấn luyện mô hình hay tự sửa mã.

## Kiểm thử

\`\`\`powershell
python -m unittest discover -s tests -p "test_moc_local_agent.py" -v
\`\`\`

## Ranh giới bảo mật

Bộ xác minh chạy trong Runtime, dùng khóa ngẫu nhiên trong bộ nhớ của phiên; không cần máy tính cục bộ hay dịch vụ xác minh bên ngoài. Đây là kiểm tra toàn vẹn và chống phát lại trong phiên, không phải chứng thực phần cứng hoặc chống được kẻ tấn công đã chiếm quyền tiến trình. Nhật ký bảo mật chỉ lưu metadata và digest. Kho playbook nội bộ có nguồn tham khảo/giấy phép tại `moc/agent/security_skills/SOURCES.md` và `LICENSE-APACHE-2.0`.

## Ranh giới an toàn dữ liệu

Không phục dựng phần văn bản bị khuyết. Không bỏ metadata nguồn/quyền. Không dùng corpus cho huấn luyện trọng số. Câu trả lời phải giữ ID và URL bằng chứng để có thể kiểm tra.
