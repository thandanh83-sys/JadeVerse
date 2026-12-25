# Mộc Local Agent — runtime độc lập, không LLM

## Mục tiêu

Đây là agent local chạy bằng Python standard library. Nó không nạp mô hình, không tạo trọng số, không gọi ChatGPT/Gemini/Groq hay bất kỳ API suy luận từ xa nào.

## Thành phần

- Agent Controller: nhận một yêu cầu, phân loại ý định, lập kế hoạch truy xuất có giới hạn và gọi bộ tạo câu trả lời.
- Knowledge Store văn học: nạp JSONL hoặc kiểm kê tệp trong `data/`, giữ ID nguồn, đường dẫn, metadata lồng nhau, trạng thái văn bản, URL, ấn bản và ghi chú quyền trong SQLite. Tách rõ `poetry_collection` (tập thơ) khỏi `poem` (bài thơ/tác phẩm thơ độc lập); trường `collectionId` liên kết bài thơ về tập thơ. Khi corpus có `collectionId` và `collectionTitle`, Mộc tạo nút metadata cho tập thơ trong SQLite, không tạo thêm tác phẩm trong catalogue.
- Internal Repository Index: đọc và lập chỉ mục mọi mục Git-tracked trong repository vào bảng SQLite `internal_files` riêng, không giới hạn kích thước. File văn bản UTF-8 được đọc nội dung; file nhị phân được ghi nhận kích thước, SHA-256 và chuỗi ASCII có thể trích xuất; file nhạy cảm theo tên/đường dẫn chỉ lưu marker đã che, không lưu nội dung; khóa/token/password nhận diện được trong file thường cũng được che. File không đọc được vẫn có bản ghi lỗi để kiểm kê, không bị âm thầm bỏ qua. Thư mục `.git` không thuộc manifest; submodule được ghi nhận dưới dạng gitlink/commit, không tự đọc toàn bộ nội dung repo con. Khi chạy trong Git repository, phạm vi là file đã được Git theo dõi; file untracked chưa được đưa vào manifest. Kho nội bộ tách biệt hoàn toàn và không được dùng làm bằng chứng cho câu trả lời văn học công khai.
- Retrieval: SQLite FTS5 tạo tập ứng viên; Okapi BM25 thuần Python tính điểm chuẩn hóa độ dài với k₁=1.5, b=0.75 và IDF làm mượt. Khi FTS5 không khả dụng, toàn bộ corpus được chấm bằng fallback Python. Khớp ID/nhan đề được tách khỏi BM25 để không bị bình phương.
- Graph Store: lưu quan hệ tác giả và các liên kết ID tường minh trong SQLite; BFS giới hạn 5 seeds, 6 bản ghi liên quan và 3 hops. Không tạo quan hệ văn học chỉ vì hai tác phẩm dùng chung từ khóa.
- Công thức truy xuất: IDF(n)=ln(1+(N−n+0.5)/(n+0.5)); BM25(tf)=IDF(n)·tf·(k₁+1)/(tf+k₁·(1−b+b·dl/avgdl)). Mặc định k₁=1.5, b=0.75; N được lấy từ corpus đang nạp (254 với Quốc Âm Thi Tập). Trần khi tf→∞ là IDF·(k₁+1)/(1−b+b·dl/avgdl); với dl=avgdl, trần là IDF·(k₁+1). FTS5 tạo tập ứng viên; BM25 Okapi chuẩn hóa được tính nhất quán bằng hàm Python dùng chung, fallback Python quét toàn corpus nếu FTS5 không khả dụng hoặc không trả ứng viên.
- Ranking: S = wₑ·exact + 1.6·(wᵦ·BM25)² + wɢ·graph + wᵥ·verification + Δfb; mặc định wₑ=1, wᵦ=1, wɢ=2, wᵥ=0.25. Hệ số 1.6 được cố định theo ví dụ số đã cung cấp (BM25=3, graph=0.7, verified=1 cho S=16.05), không tuyên bố là hằng số suy ra từ các trọng số khác. Khớp chính xác dùng tín hiệu riêng 50 điểm theo ưu tiên ID/nhan đề hiện hữu, không bị bình phương. Nếu exact=BM25=graph=0 thì S=0.
- Verification: bản ghi complete có trọng số 1.0; incomplete/pending/needs-review giữ 0.3 và không bị loại chỉ vì thiếu câu. Điểm này chỉ xác định độ tin cậy trạng thái dữ liệu, không đánh giá chất lượng nghệ thuật.
- Reasoning/Text Composer: sinh ReasoningTrace có bước truy xuất, ID bằng chứng, đường đi đồ thị và bảng phân rã điểm; không tự bịa trích dẫn. Không chấm điểm chất lượng thơ.
- Persistent Memory: lưu hội thoại, phản hồi và preference trong SQLite.
- Feedback Store: good/bad tạo Δfb = clip(0.5 × (good − bad), −3, +3), cộng ngoài bình phương BM25. Feedback chỉ đổi xếp hạng, không sửa corpus hay văn bản gốc.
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
