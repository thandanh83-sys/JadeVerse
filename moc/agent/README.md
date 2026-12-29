# Mộc Local Agent — runtime độc lập, không LLM

## Mục tiêu

Đây là agent local chạy bằng Python standard library. Nó không nạp mô hình, không tạo trọng số, không gọi ChatGPT/Gemini/Groq hay bất kỳ API suy luận từ xa nào.

## Nhân cách và bộ não Mộc

Mộc có một nhân cách duy nhất trong mọi nhiệm vụ: hồn nhiên, tò mò, ham học, chân thành, tinh nghịch nhẹ khi phù hợp và có trách nhiệm. Mộc luôn tự xưng là "Mộc", gọi người đối thoại là "Bạn". Các lĩnh vực chỉ thay đổi trọng tâm, thuật ngữ và cấu trúc giải thích; không tạo persona riêng.

Hợp đồng nhân cách dùng chung được đồng bộ giữa `js/ai/identity.js`, `js/ai/moc-style.js`, `moc/agent/brain.py`, `moc/agent/human_cognition.py` và `moc/agent/developmental_system.py`. Vòng phát triển dựa trên bộ não hiện có: perception → understanding → memory → curiosity → planning → retrieval → verification → expression → reflection. Memory và phản hồi không được tự biến câu trả lời chưa kiểm chứng thành tri thức; thay đổi quy tắc lõi cần kiểm thử và phê duyệt.

## Cơ thể Repository của Mộc

Cơ thể Mộc chính là toàn bộ repository JadeVerse được chuyển thành topology có thể truy vấn và điều hướng. Mỗi file Git-tracked là một nút thành phần; các thư mục, subsystem, vai trò mocFootprint, dependency và quan hệ dữ liệu tạo thành các kết nối. Không dựng cơ thể người, avatar, HTML hay renderer trực quan.

moc/agent/system_graph.py là nền tảng topology. Nó đọc docs/repository-file-map.json, data/manifests/system-map.json và capability catalog; mỗi đường dẫn, quan hệ và mã hash được giữ cùng nguồn. Các runtime entrypoint được nối tới file thực tế trong repository.

moc/agent/body_system.py là adapter điều phối topology với các năng lực hiện có:
- snapshot(): kiểm kê toàn bộ file và vai trò cấu thành cơ thể.
- navigate(): tìm thành phần theo query, rồi lập các đường đi thật từ runtime entrypoint qua dependency đã khai báo.
- navigate_knowledge(): dùng riêng Cognitive Graph cho quan hệ tri thức.
- plan(), sense(), reach(), protect() và attest(): tiếp tục dùng planner, perception, ToolGateway, SecuritySkillRegistry và OutputAttestor hiện có.

Bộ điều hướng dùng các quan hệ có nguồn như starts_at, static_reference, data_relation, implemented_by và stored_in, có trọng số và giới hạn số bước. Quan hệ tĩnh không chứng minh mã đã chạy; cạnh chưa xử lý không được đi qua. System Graph không thực thi file, không ghi vào Store văn học và không tự cấp quyền thao tác.

Kiểm tra và sử dụng:
```powershell
python -m moc.agent --system-graph-rebuild --repository-root .
python -m moc.agent --body-sync --repository-root .
python -m moc.agent --body-profile
python -m moc.agent --system-graph-route "body_system.py"
python -m unittest discover -s tests -p "test_moc_body_system.py" -v
python -m unittest discover -s tests -p "test_moc_system_graph.py" -v
```

Trạng thái integrated chỉ có nghĩa là file trong manifest đã được biểu diễn và topology có quan hệ để định tuyến; không khẳng định Mộc đã hiểu ngữ nghĩa hoàn toàn mọi file hoặc tất cả mã nguồn đều đang hoạt động.

Kiểm toán tính toàn vẹn:
- audit_repository_coverage() đối chiếu manifest với `git ls-files`, kiểm tra file tồn tại và SHA-256; symlink được băm theo link text, không đi theo target.
- integrity_report() kiểm tra node gốc, runtime entrypoint và cạnh không có endpoint.
- body_report() chỉ báo integrated khi map hiện hành, độ phủ file và graph integrity đạt điều kiện.
- dispatch_tool() định vị ToolGateway trong System Graph rồi gọi ToolGateway.invoke(); graph không cấp quyền. ToolInvocationPolicy và schema của gateway vẫn là thẩm quyền cuối.
- Mỗi kết quả dispatch có route provenance; route chỉ mô tả cấu trúc, không phải execution trace.

CLI kiểm toán:
```powershell
python -m moc.agent --system-graph-audit --repository-root .
```

## Triển khai toàn bộ repository vào một SQLite Store

Tạo một database bền vững chứa các lane riêng biệt của Mộc: dữ liệu văn học trong Store v1.2, chỉ mục nội bộ của mọi file Git-tracked, Repository Reflection, System Graph và Cognitive Graph. Không nhập mã nguồn/hội thoại vào bằng chứng văn học; không thay đổi công thức xếp hạng.

\`\`\`powershell
python -m moc.agent --deploy-store --db "$HOME\.moc\jadeverse-full.sqlite3" --data-root data --repository-root .
python -m moc.agent --db "$HOME\.moc\jadeverse-full.sqlite3" --stats
\`\`\`

Lệnh chỉ báo \`complete\` khi toàn bộ file dữ liệu được kiểm kê (file rỗng được phân loại riêng), toàn bộ file Git-tracked được phản ánh, số file trong internal index khớp số file đã phản ánh và System Graph đạt integrity. Nếu thiếu nguồn hoặc sai độ phủ, lệnh trả mã thoát khác 0 và trạng thái \`incomplete\`; không tự bỏ qua lỗi để báo thành công.

GitHub Actions tạo thêm artifact \`moc-full-store-main\` từ cùng lệnh và chỉ upload sau khi toàn bộ job kiểm thử thành công. Artifact chứa SQLite database cùng báo cáo/hash để có thể triển khai trên máy local. Database không được commit vào Git; benchmark corpora vẫn ở các SQLite tạm riêng, không đi vào Store production.

## Giám sát Local HTTP bridge

Bridge Python vẫn là tiến trình riêng với UI; muốn chạy cùng trình duyệt ở máy local, bật giám sát tường minh:

```powershell
.\Start-Moc-Agent.ps1 -Serve -Supervise -AllowedOrigin "http://127.0.0.1:8000"
```

Hoặc gọi CLI trực tiếp:

```powershell
python -m moc.agent --serve --supervise --host 127.0.0.1 --port 8765 --allowed-origin "http://127.0.0.1:8000"
```

Supervisor chỉ gọi `http://127.0.0.1:<port>/v1/health`, gửi Origin đã allow-list và chỉ công nhận schema health `moc.local-health.v1` ở trạng thái `READY`. Khi tiến trình chết hoặc health lỗi liên tiếp, nó dừng tiến trình cũ rồi khởi động lại với exponential backoff; mặc định tối đa 5 lần. Dùng `--supervisor-max-restarts 0` hoặc `-MaxRestarts 0` để không giới hạn. Ctrl+C dừng tiến trình con; tiến trình chạy nền không dùng shell và không truyền truy vấn người dùng vào log.

Tùy chọn supervisor không tự bật khi chạy CLI thông thường. Bridge vẫn chỉ bind `127.0.0.1`, yêu cầu Origin cụ thể và token phiên như trước.

## Khóa HMAC và chống phát lại xuyên tiến trình

Mặc định, nếu không cấu hình khóa, Mộc tạo khóa HMAC ngẫu nhiên trong tiến trình và giữ nonce trong bộ nhớ. Chế độ này phù hợp phát triển cục bộ nhưng không tạo danh tính bền vững hoặc khả năng xác minh giữa nhiều lần chạy.

Để bật chế độ khóa ổn định do người vận hành cấp:
- Cấp biến môi trường `MOC_ATTESTATION_KEY_HEX` từ secret manager của hệ điều hành hoặc môi trường chạy.
- Giá trị phải là chuỗi hexadecimal hợp lệ, tối thiểu 64 ký tự (32 byte). Giá trị rỗng, sai định dạng hoặc quá ngắn khiến Mộc từ chối khởi động.
- Mọi tiến trình cần xác minh chéo phải nhận cùng khóa và cùng file SQLite của Local Agent.
- Khi khóa được cấu hình, Mộc lưu nonce đã dùng trong bảng SQLite có khóa chính duy nhất và giao dịch `BEGIN IMMEDIATE`; nhiều tiến trình dùng chung DB sẽ không thể cùng chấp nhận một nonce.
- Không ghi khóa vào repository, manifest, log, trình duyệt hoặc file cấu hình được commit.

Ví dụ PowerShell chỉ minh họa tên biến; giá trị thực phải được inject từ secret manager, không nhập vào lịch sử shell:
```powershell
$env:MOC_ATTESTATION_KEY_HEX = "<inject-from-your-secret-manager>"
.Start-Moc-Agent.ps1 -Serve -Supervise
```

Nếu không có biến môi trường, Mộc vẫn dùng chế độ ephemeral tương thích hiện tại. Cơ chế xoay vòng khóa tự động và quản lý khóa bằng OS keystore chưa được triển khai; đây vẫn là cổng nghiệm thu bảo mật mở. Khi thay khóa thủ công, cần phối hợp dừng và khởi động lại mọi tiến trình dùng chung DB; chữ ký được tạo bằng khóa cũ sẽ không xác minh bằng khóa mới.

## Thành phần

- Agent Controller: nhận một yêu cầu, phân loại ý định, lập kế hoạch truy xuất có giới hạn và gọi bộ tạo câu trả lời.
- Knowledge Store văn học: nạp JSONL hoặc kiểm kê tệp trong `data/`, giữ ID nguồn, đường dẫn, metadata lồng nhau, trạng thái văn bản, URL, ấn bản và ghi chú quyền trong SQLite. Tách rõ `poetry_collection` (tập thơ) khỏi `poem` (bài thơ/tác phẩm thơ độc lập); trường `collectionId` liên kết bài thơ về tập thơ. Khi corpus có `collectionId` và `collectionTitle`, Mộc tạo nút metadata cho tập thơ trong SQLite, không tạo thêm tác phẩm trong catalogue.
- Internal Repository Index: đọc và lập chỉ mục mọi mục Git-tracked trong repository vào bảng SQLite `internal_files` riêng, không giới hạn kích thước. File văn bản UTF-8 được đọc nội dung; file nhị phân được ghi nhận kích thước, SHA-256 và chuỗi ASCII có thể trích xuất; file nhạy cảm theo tên/đường dẫn chỉ lưu marker đã che, không lưu nội dung; khóa/token/password nhận diện được trong file thường cũng được che. File không đọc được vẫn có bản ghi lỗi để kiểm kê, không bị âm thầm bỏ qua. Thư mục `.git` không thuộc manifest; submodule được ghi nhận dưới dạng gitlink/commit, không tự đọc toàn bộ nội dung repo con. Khi chạy trong Git repository, phạm vi là file đã được Git theo dõi; file untracked chưa được đưa vào manifest. Kho nội bộ tách biệt hoàn toàn và không được dùng làm bằng chứng cho câu trả lời văn học công khai.
- Repository Reflection: Mộc chạy bốn lượt xác định trên từng tệp đã index: observe (hash, kích thước, loại), understand (cấu trúc Python/JSON/JSONL/Markdown), connect (thư mục và ứng viên test), critique (lỗi parse, nội dung thiếu và giới hạn). Báo cáo append-only được lưu trong repository_reflection_runs và repository_file_reflections, gắn với SHA-256. Đây là phân tích cấu trúc có thể kiểm tra, không phải chain-of-thought riêng tư hay hiểu ngữ nghĩa tuyệt đối. Không thực thi nội dung file, không tự học, không sửa file và không dùng internal files làm bằng chứng văn học. Chạy bằng python -m moc.agent --reflect-repository --repository-root .

- Retrieval (Store v1.2-FINAL-MASTER): SQLite FTS5 tạo C0 bằng OR/phrase/exact candidates; Python tính BM25-MML trên toàn corpus bằng đúng một hàm. Query bigrams chỉ lọc phrase candidates, không được cộng vào BM25. N/df/avgdl lấy trên corpus và cache tại corpus_stats.
- Typed Graph Store v1.2: node types record/author/genre/edition/status; edge types author_of, written_by, in_genre, has_edition, variant_of, next_poem, prev_poem, has_status, shared_terms. BFS duyệt cạnh verified=1 qua tất cả node types với visited per seed. H=2 mặc định, H=3 ở path mode; top3 path sum theo path_score rồi path_id.
- Ngôn ngữ: Unicode NFD + ASCII-fold; stopwords VI/EN; expand_en_vi một chiều EN→VI. Levenshtein chỉ kích hoạt khi exact=0, BM25<EPS và Q khác rỗng; nếu C0 rỗng, fallback quét toàn corpus (B11).
- BM25-MML: IDF(t)=ln(1+(N-df+0.5)/(df+0.5)); saturation Michaelis–Menten riêng từng trường title/author/body, k1=1.5, b=.75, trọng số 3/2/1. FTS5 không cung cấp điểm.
- Exact/Jaccard/Lev: exact ID/title=5, partial title=2, Jaccard trên title+author+aliases, Lev threshold=.80 với bonus scale=2. Jaccard là chẩn đoán/edge condition, không tự thêm trọng số vào final score.
- Graph: gamma=.7; tối đa 5 seeds, 6 related, 3 path mỗi đỉnh; cạnh shared_terms lấy title+aliases không dùng author/body; Jaccard≥.12 và giao≥2 token. Cạnh này chỉ nói về lexical overlap.
- Ranking v1.2:
  - M(d)=source_quality(d)×D_time(d), KHÔNG nhân Q_verify.
  - R=norm_C(BM25+.5×graph); E_rel=M×R².
  - S_non_exact=norm_C(BM25)+2×norm_C(graph)+.5×norm_C(E_rel)+norm_C(Lev).
  - S_ret=exact+S_non_exact chỉ là chẩn đoán.
  - S_final=0 nếu không evidence; ngược lại max(0, exact+S_non_exact×Q_verify×C+Δfb).
  - Q_verify=1/.6/.3; C=1/.3/.1; exact-anchor nằm ngoài Q_verify×C.
- Source quality: canonical=1.0, verified_secondary=.85, manuscript=.6, uncertain=.4, mặc định=.7. Chỉ lấy numeric/level explicit, không suy từ số lượng URL.
- Time/feedback: D_time=2^(-max(0,Δt)/30); invalid/None/future timestamp cho D_time=1. Delta_fb=3×tanh(clamp(sum_good-sum_bad,-20,20)/5), aggregate qua turns, UNIQUE(turn_id,record_id), audit và rollback.
- Bitmask: flags static gồm verified/complete/incomplete/has_feedback; dynamic gồm exact/BM25/graph/Levenshtein. MASK_EVIDENCE=120, nên LEV-only là evidence hợp lệ.
- EvidencePack: stable softmax top K≤8, trừ s_max; B_TOTAL_DEFAULT=800; budget_i=max(1,floor(800×p_i)).
- Metadata integrity: id_norm/title_norm, source quality/status/completeness, SHA-256, SimHash64 được migration vào knowledge; Python UDF được đăng ký trên từng SQLite connection trước khi trigger metadata chạy. FTS5 có 3 trigger đồng bộ riêng.
- Biên quan trọng: query rỗng trả [] ; Q rỗng vẫn exact lookup nhưng bỏ BM25/graph/Lev; full exact ID/title lookup không fan-out graph; final score clamp không âm và tie-break (-Q10(score,6), id).
- Reasoning/Text Composer: sinh ReasoningTrace có bước truy xuất, ID bằng chứng, đường đi đồ thị và bảng phân rã điểm; không tự bịa trích dẫn. Không chấm điểm chất lượng thơ.
- Persistent Memory: lưu hội thoại, phản hồi và preference trong SQLite.
- Feedback Store: good/bad tạo Δfb = 3*tanh(clamp(good-bad,-20,20)/5), cộng ngoài E_rel và S_non_exact. Feedback chỉ đổi xếp hạng, không sửa corpus hay văn bản gốc; UNIQUE(turn_id,record_id), audit và rollback.
- Security Skill (`moc/agent/security.py`) kết hợp 6 playbook phòng thủ nội bộ trong `moc/agent/security_skills/`: phát hiện prompt injection gián tiếp, bảo vệ ranh giới gọi công cụ, quản lý bí mật, gia cố CI/CD và chuỗi cung ứng, xác minh đầu ra/nhật ký, ứng phó sự cố. Registry chỉ đọc Markdown, kiểm tra cấu trúc và không thực thi nội dung skill. Bộ quét đánh dấu đầu vào đáng ngờ và cách ly bản ghi truy xuất có dấu hiệu chỉ dẫn chèn; sự kiện chỉ lưu digest/nguồn/quyết định, không lưu payload. Tool policy mặc định từ chối, chỉ cho phép hai thao tác tra cứu chỉ-đọc được liệt kê.

## Cognitive Graph — mạng nhận thức đa miền của Mộc

`moc/agent/cognitive_graph.py` là lớp đồ thị tri thức dùng nội bộ cho bộ não ký hiệu của Mộc; không phải trình xem HTML 3D và không thay thế Store v1.2. Đồ thị có nhiều nhánh giao nhau, nút có kiểu/domain/stage/trạng thái nhận thức/nội dung/provenance/hash nguồn; cạnh có quan hệ, trạng thái xác minh và nguồn tạo lập.

Các lane được giữ riêng:
- Episodic memory: chỉ nhập metadata đã rút gọn từ nhật ký append-only `moc_life_events`; lưu hash truy vấn, intent, quyết định và ID bằng chứng, không lưu câu hỏi/câu trả lời thô. Hash-chain được kiểm tra khi dựng đồ thị; mỗi lượt mới được đồng bộ thành một nút sự kiện.
- Literary evidence: bản ghi từ bảng `knowledge` và Typed Graph hiện có; cạnh văn học giữ nguyên cờ verified/unverified.
- Learning curriculum: các giai đoạn, miền/môn và học phần được đọc qua API giáo trình mầm non, tiểu học, THCS, THPT, đại học và lifelong knowledge. Các trường có cấu trúc như `concepts`, `topics`, `learning_outcomes`, `example`, `practice`, `task` và câu hỏi kiểm tra được tách thành nút typed; khái niệm trùng tên sau chuẩn hóa được nối dùng chung giữa các học phần.
- Internal system: file, subsystem, capability và data record từ System Graph; luôn gắn domain `internal_system`, không được coi là bằng chứng văn học hay sự kiện công khai.

Mộc không tự tạo tri thức từ câu trả lời. Trạng thái truy xuất không phải bằng chứng đúng-sai; cạnh chưa xác minh bị loại khỏi traversal mặc định. Có thể bật `--cognitive-graph-include-unverified` để kiểm tra cạnh đó, nhưng kết quả vẫn phải được xem là chưa xác minh. Mọi nút/quan hệ đều giữ provenance; nội dung hội thoại và phản hồi không được tự động đưa vào đồ thị tri thức.

Dựng đồ thị sau khi đồng bộ nguồn:
```powershell
python -m moc.agent --ingest-all --data-root data
python -m moc.agent --graph-rebuild
python -m moc.agent --system-graph-rebuild --repository-root .
python -m moc.agent --cognitive-graph-rebuild
python -m moc.agent --cognitive-graph-summary
python -m moc.agent --cognitive-graph-query "đạo hàm" --cognitive-graph-domain lifelong
python -m moc.agent --cognitive-graph-export reports/moc-cognitive-graph.json
```

`--cognitive-graph-query` trả về các seed lexical và tiểu đồ thị liên kết tối đa hai bước; đây là truy xuất xác định, chưa phải suy luận tổng quát. Mỗi lượt hỏi văn học và giáo dục đều ghi dấu kích hoạt tiểu đồ thị vào reasoning trace; sau khi ghi metadata lượt hỏi, Mộc đồng bộ một nút episodic event mới từ nhật ký append-only. Nội dung câu hỏi/câu trả lời thô không được sao chép sang graph memory. `store.py v1.2-FINAL-MASTER` không bị sửa. Đồ thị nhận thức lưu ở các bảng `moc_cognitive_*` riêng trong cùng SQLite database.

### Kết hợp Store v1.2 với Cognitive Graph

Store và Cognitive Graph dùng chung kết nối SQLite của `LocalStore`, nhưng giữ đúng vai trò riêng:
- Store v1.2 là nguồn nội dung văn học chuẩn, bộ truy xuất và bộ xếp hạng. FTS5/BM25-MML, Typed Graph và công thức xếp hạng không bị Cognitive Graph ghi đè.
- Cognitive Graph chỉ lưu nút tham chiếu, metadata, quan hệ và provenance. Nội dung thân bài vẫn nằm trong bảng `knowledge`; graph node chỉ giữ `record_id`, `body_available`, trạng thái và hash nguồn, không nhân bản toàn văn.
- Sau khi Store chọn evidence IDs, Mộc ánh xạ chính xác thành `literary:record:<canonical_id>` rồi mở rộng các cạnh đã xác minh trong miền literature. Kết quả chỉ được ghi vào reasoning trace, không thêm tài liệu vào evidence pack, không đổi thứ hạng và không tự nâng mức xác minh.
- Nhánh giáo dục làm tương tự với ID học phần `curriculum:<catalog>:unit:<id>`; miền mở rộng bị giới hạn theo cấp học/lĩnh vực đã định tuyến.
- ID không tồn tại được trả về trong `missing_seed_ids`; không ghép bằng tên gần giống. Cạnh chưa xác minh và nút ngoài miền bị loại mặc định.
- Cognitive Graph lưu fingerprint của các bản ghi `knowledge` và Typed Graph (`graph_nodes`, `graph_edges`). Trước khi truy xuất/mở rộng, Mộc đối chiếu fingerprint; nếu Store thay đổi, graph được dựng lại từ dữ liệu chuẩn. `summary` công bố `store_snapshot_current` và số bản ghi Store đã lập chỉ mục.

API nội bộ `expand_from_seed_ids` nhận ID nút chính xác. Kiểm thử ranh giới Store–Graph nằm trong `tests/test_moc_cognitive_graph.py`. Không sửa `moc/agent/store.py` và không thay đổi công thức Store v1.2.

### Suy luận đồ thị xác định

`moc/agent/cognitive_reasoning.py` bổ sung bốn phép kiểm tra có thể giải thích:
- `trace_paths`: tìm đường có hướng giữa hai ID nút bằng BFS; mặc định chỉ đi qua cạnh `verified`, không suy ra cạnh từ độ giống từ khóa.
- `prerequisite_plan`: sắp xếp tiên quyết theo quan hệ `prerequisite_of` đã xác minh. Quy ước bắt buộc: cạnh đi từ kiến thức tiên quyết đến kiến thức phụ thuộc.
- Bộ nạp giáo trình chỉ tạo cạnh tiên quyết khi nguồn khai báo rõ `prerequisite_ids`, `prerequisites` hoặc `requires_units`; tham chiếu không tìm thấy được giữ thành nút `unresolved_reference`, không tự nối đoán.
- `contradictions`: chỉ liệt kê cạnh khai báo tường minh bằng `contradicts`, `contradiction_of` hoặc `conflicts_with`; không tự kết luận hai nội dung mâu thuẫn.
- `audit`: kiểm tra cạnh mồ côi, provenance trống, trạng thái cạnh ngoài tập cho phép; nút cô lập chỉ là thông tin, không tự động bị xem là lỗi.

Ví dụ:
```powershell
python -m moc.agent --cognitive-graph-audit
python -m moc.agent --cognitive-graph-path "concept:ID_A" "concept:ID_B"
python -m moc.agent --cognitive-graph-path "concept:ID_A" "concept:ID_B" --cognitive-graph-include-unverified
python -m moc.agent --cognitive-graph-prerequisites "concept:ID_TARGET"
python -m moc.agent --cognitive-graph-contradictions
```

Các lệnh trên chỉ hoạt động trên những nút/cạnh đã có trong SQLite. Đồ thị chưa tự tạo nội dung kiến thức phổ quát, chưa tự phát hiện mọi mâu thuẫn ngữ nghĩa và chưa chứng minh được toàn bộ chương trình từ bập bẹ đến đại học đã có đủ dữ liệu. Muốn mở rộng phạm vi tri thức cần nạp các nguồn có cấu trúc, nguồn gốc và giấy phép phù hợp; không được đánh đồng số nút với độ bao phủ kiến thức.

## Speech Development — tiến trình học nói của Mộc

Mộc có một chương trình luyện biểu đạt tiếng Việt theo năm giai đoạn: `babble` (bập bẹ/âm tiết đầu tiên) → `first_words` (từ đầu tiên) → `two_word_phrases` (ghép từ) → `simple_sentences` (câu ngắn) → `natural_dialogue` (hội thoại tự nhiên). Giai đoạn đầu bắt đầu với các âm tiết và từ mẫu như "a", "ba", "ma", "mẹ", "ba mẹ".

Đây là curriculum văn bản cho khả năng biểu đạt, không phải hệ thống nghe âm thanh, nhận diện phoneme hoặc tạo giọng nói. Mộc không được giả vờ đã nghe/phát âm. Tiếng bập bẹ chỉ xuất hiện trong bài luyện; không làm méo câu trả lời tri thức, cảnh báo an toàn hoặc nội dung cần chính xác. Mọi giai đoạn chỉ tiến lên từng bước sau khi người hướng dẫn duyệt; không tự động tăng cấp. Lần chạy đầu bắt đầu ở `babble`.

Lệnh tương tác: `/speech` hiển thị bài luyện hiện tại; `/speech-practice <cụm mẫu> | <phần luyện>` kiểm tra một lần luyện. API Python trên `MocLocalAgent`:
- `speech_profile()`: đọc giai đoạn hiện tại.
- `speech_lesson()`: lấy bài luyện hiện tại.
- `check_speech_practice(expected, submitted)`: kiểm tra bài luyện văn bản; không lưu nội dung lần thử.
- `advance_speech_stage(target_stage, reviewer=..., note=..., approved=True)`: duyệt lên đúng một giai đoạn; thiếu phê duyệt chỉ trả về `review_required`.

Trạng thái nằm trong các bảng `moc_speech_profile` và `moc_speech_events`, tách khỏi kho văn học, retrieval và Graph. Nhật ký chỉ lưu digest của ghi chú duyệt, không lưu nội dung luyện nói thô. Nhãn reviewer là thông tin do tiến trình local cung cấp, chưa phải xác thực danh tính độc lập.

## Hai launcher

- `Start-Moc.ps1`: đồng bộ nhánh `main` từ GitHub (nếu working tree sạch), sau đó mở website tĩnh tại `http://127.0.0.1:8000/`. Launcher này không khởi chạy Python Local Agent và không tự nạp SQLite.
- `Start-Moc-Agent.ps1`: kiểm tra thống kê SQLite rồi khởi chạy Python Local Agent. Script không nạp riêng corpus JSONL mẫu; chế độ tương tác mặc định và `-Serve` đều đồng bộ các tệp dữ liệu được hỗ trợ trong `data/` và lập chỉ mục repository vào kho nội bộ tách biệt trước khi nhận câu hỏi.

## Chạy

Từ thư mục gốc JadeVerse:

\`\`\`powershell
python -m moc.agent --ingest-all --data-root data
python -m moc.agent --ingest-repository --repository-root .
python -m moc.agent --stats
python -m moc.agent --once "Thủ vĩ ngâm"
python -m moc.agent
\`\`\`

Khởi chạy mặc định `python -m moc.agent` sẽ đồng bộ thư mục `data/` và lập chỉ mục repository vào hai kho tách biệt trước khi vào phiên hỏi đáp. Luồng `data/` lưu manifest SHA-256 theo đường dẫn trong SQLite: mỗi lần đồng bộ vẫn kiểm tra byte của các file nguồn, nhưng chỉ parse/upsert file có nội dung thay đổi hoặc bản ghi còn thiếu; file không đổi được bỏ qua. File nguồn bị xóa và bản ghi cũ do chính file đó sở hữu sẽ được đối soát, loại bỏ trong cùng giao dịch. Chỉ mục FTS/Graph chỉ được dựng lại khi bản ghi thay đổi, bị xóa hoặc FTS thiếu. Báo cáo gồm `files_skipped_unchanged`, `records_skipped_unchanged`, `stale_records_removed`, `bytes_hashed` và `retrieval_rebuilt`. `--ingest-all` chỉ nạp kho dữ liệu; `--ingest-repository` chỉ lập chỉ mục repository; `--stats` hiển thị số file nội bộ đã lập chỉ mục. Store v1.2 và công thức xếp hạng giữ nguyên.

Trong phiên tương tác:
- `/feedback good Câu trả lời hữu ích`: gắn phản hồi với lượt hỏi gần nhất.
- `/feedback bad Cần dẫn nguồn rõ hơn`: lưu đánh giá chưa hài lòng.
- `/feedback neutral`: lưu đánh giá trung lập.
- `/feedback-reset confirm`: xóa toàn bộ phản hồi đã lưu; thao tác cần từ khóa xác nhận.
- `/feedback-reset confirm since YYYY-MM-DD HH:MM:SS`: rollback phản hồi từ mốc thời gian.
- `/preference response_style concise|balanced|detailed`: thay đổi mức độ cô đọng câu trả lời.
- `/stats`: xem số bản ghi tri thức, lượt hội thoại, phản hồi và preference.

Mỗi kết quả hỏi đáp có `turn_id`, `verified` và `verification_code` riêng; mã xác minh thay đổi theo từng lượt. HMAC-SHA256 ràng buộc nội dung, request ID, thời điểm, nonce và digest của danh sách bằng chứng; xác minh trước khi lưu/xuất, từ chối nội dung bị sửa, ngữ cảnh bằng chứng sai, hết hạn hoặc nonce phát lại. Trường `verified` biểu thị tính toàn vẹn đầu ra trong phiên, không chứng minh kiến thức là đúng. Làn văn học và làn giáo dục dùng hợp đồng bằng chứng riêng; các playbook an ninh chỉ dùng nội bộ và không mở rộng phạm vi tri thức. Phản hồi chỉ được lưu làm dữ liệu cải thiện, chưa tự động thay đổi luật suy luận.

Mặc định SQLite nằm tại \`~/.moc/agent-memory.sqlite3\`. Dùng \`--db\` hoặc biến môi trường \`MOC_AGENT_DB\` để đổi vị trí.

## Education Knowledge — từ bập bẹ đến đại học

`EducationKnowledgeRouter` định tuyến yêu cầu học tập qua các giáo trình hiện có, độc lập với Knowledge Store văn học:

- Bản đồ liên tục có 11 giai đoạn (từ `babble` đến `university_year4`), 11 lĩnh vực và 121 đơn vị học tập; mỗi đơn vị có nội dung khái niệm, ví dụ/bài luyện và hướng dẫn kiểm tra theo cấu trúc của nguồn.
- Chương trình chi tiết được tách theo mầm non, tiểu học lớp 1–5, THCS lớp 6–9, THPT lớp 10–12; đại học có 13 hướng ngành và lộ trình tham khảo bốn năm.
- Những yêu cầu có cấp/lớp/ngành/môn rõ ràng hoặc câu hỏi học thuật khớp một lĩnh vực sẽ được chuyển vào `educational_curriculum`. Câu hỏi phân tích tác phẩm vẫn đi qua `literary_evidence`; hai làn không lấy dữ liệu của nhau làm bằng chứng.
- Trace giáo dục đi qua perception, understanding, memory, planning, retrieval, evidence review, curiosity, metacognition, developmental cognition và BrainEngine. Đơn vị nguồn được gắn đường dẫn module cùng SHA-256 của nội dung đơn vị để kiểm tra thay đổi.
- Mọi học liệu giáo dục hiện được ghi là đề cương do repository lưu giữ, **chưa xác minh độc lập bằng nguồn ngoài**. HMAC chỉ xác minh tính toàn vẹn đầu ra và ngữ cảnh bằng chứng; `semantic_entailment` vẫn là `not_proven`.

Đây là bản đồ chương trình và các đề cương sẵn có, **không phải toàn bộ tri thức nhân loại, không phải toàn bộ sách giáo khoa/giáo trình, và không thay thế chương trình chính thức hoặc yêu cầu tín chỉ của từng trường**. Mộc không tự xác nhận người học thành thạo, không tự tăng cấp, không cấp bằng, không chẩn đoán y tế/tâm lý, và không tự biến phản hồi thành sự thật.

Ví dụ:

```powershell
python -m moc.agent --once "Bài học bập bẹ và âm tiết đầu tiên"
python -m moc.agent --once "Dạy mình về phân số, Toán lớp 5"
python -m moc.agent --once "Ôn tập Khoa học tự nhiên lớp 8"
python -m moc.agent --once "Bài học Hóa học lớp 11"
python -m moc.agent --once "Học phần Đại học năm 2 Toán học"
```

Xem tình trạng và số lượng giáo trình qua `agent.education_curriculum_profile()`; kiểm thử bằng `tests/test_moc_education_knowledge_router.py`.

## Phạm vi hiện tại

Corpus JSONL Quốc Âm Thi Tập là một đầu vào riêng/legacy, có thể nạp tường minh bằng \`--ingest\` và \`--corpus\`; nó không đại diện cho toàn bộ kho văn học hiện tại. Luồng khởi chạy tương tác mặc định và \`--serve\` gọi \`ingest_all(data/)\`, sau đó lập chỉ mục repository vào kho nội bộ riêng. Có thể chạy \`--ingest-all --data-root data\` để đồng bộ kho dữ liệu độc lập. Việc commit mã nguồn không tự nạp dữ liệu vào SQLite trên máy người dùng.

Bản này là agent xác định (deterministic), không phải LLM. Làn văn học thực hiện truy xuất trên corpus văn học đã nạp; làn giáo dục truy xuất các bản đồ và đề cương chương trình đã có trong repository. Hai làn không dùng dữ liệu của nhau làm bằng chứng. Hệ thống chưa phải suy luận ngôn ngữ tổng quát, chưa tự xác minh sự thật bên ngoài, chưa bao phủ mọi tri thức và chưa viết sáng tạo tổng quát ngang một mô hình ngôn ngữ lớn. Khi thiếu mục phù hợp hoặc thiếu bằng chứng, Mộc phải nói rõ.

Feedback có tác động giới hạn, có kiểm toán: chỉ thay đổi điểm xếp hạng bằng Δfb bị chặn trong [-3,+3] và không ghi đè tri thức gốc. Preference `response_style` có thể điều chỉnh độ cô đọng phần phân tích. Có lệnh rollback feedback theo toàn bộ lịch sử hoặc mốc thời gian. Đây là học thích nghi có kiểm soát, không phải huấn luyện mô hình hay tự sửa mã.

## Kiểm thử

\`\`\`powershell
python -m unittest discover -s tests -p "test_moc_local_agent.py" -v
\`\`\`

## Ranh giới bảo mật

Bộ xác minh chạy trong Runtime, dùng khóa ngẫu nhiên trong bộ nhớ của phiên; không cần máy tính cục bộ hay dịch vụ xác minh bên ngoài. Đây là kiểm tra toàn vẹn và chống phát lại trong phiên, không phải chứng thực phần cứng hoặc chống được kẻ tấn công đã chiếm quyền tiến trình. Nhật ký bảo mật chỉ lưu metadata và digest. Kho playbook nội bộ có nguồn tham khảo/giấy phép tại `moc/agent/security_skills/SOURCES.md` và `LICENSE-APACHE-2.0`.

## Ranh giới an toàn dữ liệu

Không phục dựng phần văn bản bị khuyết. Không bỏ metadata nguồn/quyền. Không dùng corpus cho huấn luyện trọng số. Bản ghi kiểm toán nội bộ giữ ID và URL bằng chứng để có thể kiểm tra; public projection chỉ xuất câu trả lời và các URL HTTPS công khai, không xuất ID hoặc đường dẫn nội bộ.
## Unified Retrieval — một luồng kết quả duy nhất

~~~python
from moc.agent import MocLocalAgent

agent = MocLocalAgent()
try:
    evidence = agent.unified_search('Nguyễn Trãi')
    results = evidence['results']  # Luồng kết quả hợp nhất duy nhất
    for item in results:
        print(item['evidence_type'], item['canonical_id'], item['score'])
finally:
    agent.close()
~~~

- `moc/agent/unified_retrieval.py` điều phối toàn bộ truy xuất trong một pipeline và trả về một danh sách chuẩn `results`.
- Các bộ truy xuất con vẫn giữ đúng chuyên môn: exact ID/title/path, FTS5 candidate generation, BM25-MML, alias, metadata Jaccard, Graph đã xác minh, Levenshtein, SimHash suggestions, internal-file search và conversation context.
- Tất cả candidate bằng chứng được hợp nhất theo khóa `(source_store, canonical_id)`; không gộp nhầm hai bản ghi khác kho. Mỗi kết quả có `evidence_type`, `matched_branches` và `provenance`.
- Thứ tự kết quả thống nhất: tier tăng dần, Q10(score, 6) giảm dần, source_store và canonical_id tăng dần. Đây là chính sách điều phối/hiển thị; không thay đổi công thức Store v1.2-FINAL-MASTER và không tuyên bố điểm thô giữa các loại nguồn là cùng một thang đo xác suất.
- SimHash vẫn là gợi ý tương đồng trong diagnostics, không phải bằng chứng và không tự tạo quan hệ `variant_of`.
- `literary_evidence`, `internal_references` và `conversation_context` được giữ như các projection tương thích ngược từ cùng kết quả chuẩn. Chúng không còn là ba engine hoặc ba pipeline độc lập.
- Ranh giới nguồn vẫn bắt buộc: tệp nội bộ và hội thoại không được biến thành bằng chứng văn học. `ask()` tiếp tục tuân thủ `LiteraryOnlyPolicy`; chỉ lớp truy xuất hợp nhất trả về mọi loại kết quả đã gắn nhãn.
- DataHub chỉ enrich metadata và đường dẫn; không thêm ranker/BM25 thứ hai.
- CLI: `python -m moc.agent --unified-search "Nguyễn Trãi"`; phiên tương tác: `/unified-search Nguyễn Trãi` hoặc `/search-all Nguyễn Trãi`. Kết quả JSON có `results` là luồng chuẩn và các projection tương thích ngược.


## Human-like Cognitive Architecture — deterministic, inspectable

    Perception → Semantic Understanding → Memory Recall → Cognitive Planning
              → Curiosity / Gap Detection → Existing Unified Retrieval
              → Evidence + Rights + Conflict Validation → Discourse / Expression
              → Metacognitive Reflection → Persistent Turn Memory

human_cognition.py adds a bounded cognitive layer around the existing Local Agent; it does not create a second runtime.

- **Perception and language understanding:** records text modality, a probabilistic language hint, discourse cues, intent, entities, reference resolution and requested literary facets. Image, audio and video perception are not implemented.
- **Memory:** uses the existing SQLite turn history and exact evidence-linked entities as episodic context. Prior answers are never promoted to literary evidence.
- **Reasoning and decision:** reuses CognitiveCore, Unified Retrieval, evidence contracts and rights/security gates. It reports unresolved identity, content, rights, ambiguity and source conflicts.
- **Curiosity:** converts observable gaps into at most five research questions. It does not browse autonomously, infer missing text or edit source records.
- **Natural-language expression:** a Vietnamese presentation pass normalizes layout without altering claims. DiscourseManager selects a rhetorical order by intent and tracks follow-up continuity; it is not a general-purpose language model.
- **Metacognition and self-model:** records structural consistency, unmatched evidence IDs, unmapped claims and conflicts. Semantic entailment remains not_proven.
- **Controlled learning:** feedback remains an audited, bounded ranking signal. It does not train weights, alter source text, approve Graph edges or rewrite code.

Internal diagnostics:

    python -m moc.agent --self-model
    python -m moc.agent --memory-audit
    python -m moc.agent --learning-audit

Interactive commands: /self, /memory, /learning. These diagnostics are not part of the public literary-answer surface.


## Human-mentored development and capability growth

The development ledger treats growth as a software verification process, not as a claim that Mộc is a child, conscious, or emotionally aware.

- A fixed identity charter states Mộc's role, communication principles, evidence duties and limits.
- Six capability milestones cover identity, episodic memory, grounded reasoning, dialogue expression, metacognitive review and controlled learning.
- Progress is append-only and hash-chained in separate \`moc_development_*\` tables. It does not alter Store v1.2 knowledge rows, FTS indexes, retrieval weights or Graph verification state.
- A milestone changes to \`approved\` only after an explicit local mentor review with a reviewer label, a note and at least one evidence reference. The note is stored as a digest, not plaintext.
- Reviewer labels and evidence references are not independently authenticated by the local process. The ledger detects later tampering; it does not prove the reviewer identity or the semantic truth of a test result.
- Mộc may report gaps and recommend the next learning steps, but it cannot approve itself, rewrite code, change literary sources or promote Graph edges.

Inspect the profile and milestones:

    python -m moc.agent --growth-report
    python -m moc.agent --growth-plan

A human operator can record a review after personally checking its result:

    python -m moc.agent --growth-review identity_charter --growth-decision approve --growth-reviewer mentor --growth-note "Đã kiểm tra tiêu chí và kết quả kiểm thử." --growth-evidence tests/test_moc_development.py

Replace the milestone, evidence reference and review note with the actual verified values. The command records the decision; it does not execute tests or authenticate the reviewer's identity. A rejected milestone remains visible and can be reviewed again with new evidence.
Interactive commands: \`/growth\` and \`/growth-plan\`.


## Typed Graph operator controls

Các thao tác Graph được cung cấp dưới dạng lệnh CLI rõ ràng. Mọi lệnh export chỉ đọc; không tự xác minh hoặc nâng cấp cạnh:

```powershell
# Đồng bộ lại FTS và dựng lại Typed Graph từ Knowledge Store
python -m moc.agent --graph-rebuild

# Thống kê nút, quan hệ và trạng thái xác minh
python -m moc.agent --graph-summary

# Kiểm tra cấu trúc, endpoint, loại quan hệ và provenance
python -m moc.agent --graph-audit

# Xuất riêng nút và toàn bộ cạnh
python -m moc.agent --graph-export-nodes reports/graph-nodes.json
python -m moc.agent --graph-export-edges reports/graph-edges.json

# Xuất hàng đợi cạnh chưa xác minh để con người duyệt
python -m moc.agent --graph-export-unverified reports/graph-review-queue.json
```

Các file export dùng UTF-8 và JSON `ensure_ascii=False`. Export cạnh giữ nguyên trường `verified`; export hàng đợi review không gán sẵn quyết định. Việc kiểm duyệt bằng chứng tiếp tục qua `tools/validate_moc_graph_review.py`; xác nhận hợp lệ của ledger không tự thay đổi trạng thái Graph. `--graph-rebuild` chỉ tái tạo chỉ mục và quan hệ từ dữ liệu đã có, không tự thêm sự thật mới.

Kiểm thử CLI:

```powershell
python -m unittest discover -s tests -p "test_moc_cli.py" -v
python -m unittest discover -s tests -p "test_moc_vietnamese_writing*.py" -v
```


## System Graph — toàn bộ cấu trúc JadeVerse cho Mộc

System Graph là đồ thị kiến trúc riêng, không thay thế Typed Graph văn học và không sửa `store.py v1.2-FINAL-MASTER`. Nó đọc ba nguồn đã được kiểm soát: `docs/repository-file-map.json`, `data/manifests/system-map.json` và `data/ai/capability-catalog.json`.

Nút gồm: system, git_branch (snapshot nhánh đang checkout), subsystem, directory, file, data_file, capability, data_record và unresolved_reference. Cạnh gồm: contains_snapshot, has_subsystem, contains_directory, contains_file, implemented_by, static_reference, declares_capability, contains_data_file, contains_record, stored_in, data_relation và has_unresolved_reference.

Các tham chiếu tĩnh và quan hệ dữ liệu được nhập đúng theo map nguồn. Các tham chiếu chưa xử lý được giữ thành nút unresolved; không tự nối, không tự xác minh và không biến metadata năng lực thành bằng chứng runtime. Đồ thị nằm trong các bảng `moc_system_graph_*`, tách khỏi `knowledge`, `relations`, `graph_nodes` và `graph_edges`.

Chạy tại thư mục gốc repository:

```powershell
python -m moc.agent --system-graph-rebuild --repository-root .
python -m moc.agent --system-graph-summary
python -m moc.agent --system-graph-route "body_system.py"
python -m moc.agent --system-graph-export reports/moc-system-graph.json
python -m moc.agent --system-graph-export-nodes reports/moc-system-graph-nodes.json
python -m moc.agent --system-graph-export-edges reports/moc-system-graph-edges.json
```

Đồ thị phản ánh snapshot của nhánh đang checkout. Bản đồ phải được cập nhật trước bằng `python tools/build_repository_map.py` và `python tools/build_data_map.py` khi cấu trúc hoặc dữ liệu thay đổi.


## Bộ điều phối nhận thức thống nhất

`moc/agent/cognitive_orchestrator.py` là điểm điều phối duy nhất cho các bước nhận thức xác định: perception, semantic interpretation, episodic memory, planning, evidence assessment, curiosity, metacognitive review, developmental cycle, brain-state policy và graph reasoning. `MocLocalAgent` giữ vai trò ingress/runtime; các engine chuyên biệt vẫn là implementation component, không còn được gọi rải rác trực tiếp ở những điểm điều phối chính.

- `CognitiveCore` lập kế hoạch và đánh giá cấu trúc bằng chứng; không thay Store.
- `BrainEngine` tổng hợp trạng thái và quyết định phản hồi; không phải mô hình sinh.
- `HumanCognition` cung cấp các phép quan sát, diễn giải, memory context, curiosity và metacognition.
- `DevelopmentalCognitionEngine` tạo trace chu kỳ phát triển có giới hạn; `DevelopmentalSystem` lưu sự kiện có kiểm soát.
- `MocCognitiveGraph` cung cấp ngữ cảnh quan hệ; `MocCognitiveReasoner` truy vết đường đi, prerequisite, contradiction và audit.
- Curriculum và speech/language engines tiếp tục là nguồn học tập riêng; chúng không được biến thành bằng chứng văn học.

Quyền hạn vẫn tách biệt: Store v1.2 là thẩm quyền nội dung/xếp hạng văn học; EducationKnowledgeRouter và curriculum quản lý làn giáo dục; graph chỉ cung cấp ngữ cảnh/cạnh đã xác minh; hội thoại chỉ là ngữ cảnh. Không có LLM ngoài, model weights, GPU hoặc semantic entailment được tuyên bố.

Kiểm thử: `tests/test_moc_cognitive_orchestrator.py`.


### Unified CognitiveOrchestrator — current integration

All central Python cognitive dispatch now routes through `moc/agent/cognitive_orchestrator.py`: perception, semantic interpretation, memory snapshots, development audit/personality, education routing, planning, evidence assessment, curiosity, metacognition, developmental cycles, research planning, brain-state policy, graph retrieval/expansion and graph reasoning. `MocLocalAgent` remains the request boundary and delegates those stages to the orchestrator. The orchestrator composes existing modules; it does not duplicate their algorithms or own a second corpus.

The `DevelopmentLedger` and `DevelopmentalSystem` retain separate governed tables because they have different append-only contracts; their use is unified through the orchestrator rather than by destructive schema merging. Browser/PWA remains a separate deterministic adapter. Cross-runtime ranking parity and a single-process deployment are not claimed.


Kiểm tra sơ đồ điều phối đang chạy:

```powershell
python -m moc.agent --cognitive-orchestrator-manifest
```


The education router now receives the same curriculum engine instances exposed by `SpeechDevelopmentEngine.curriculum_engines()`. Speech/language practice and educational query routing therefore read the same in-memory curriculum objects instead of creating duplicate catalogues inside one LocalAgent.


## Đồng bộ chỉ mục repository nội bộ

- `ingest_repository()` lấy danh sách tệp Git-tracked làm nguồn chuẩn trong một Git checkout; chỉ dùng recursive scan khi Git không khả dụng.
- Mỗi lần đồng bộ thành công thay thế inventory hiện hành, loại tệp đã rời khỏi repository khỏi `internal_files`, giữ lại lịch sử reflection và trả về inventory SHA-256.
- Quá trình index + prune nằm trong SQLite savepoint. Lỗi bất ngờ rollback toàn bộ lần chạy.
- Mỗi SQLite database chỉ gắn với một repository root. Dùng database riêng nếu index repository khác.
- Database cũ chưa có root metadata được giữ nguyên trong lượt migration đầu tiên; lượt sync thành công tiếp theo mới prune phần dư.
- Chỉ mục nội bộ tách biệt khỏi kho chứng cứ văn học và không được dùng làm bằng chứng cho câu trả lời về tác phẩm.
