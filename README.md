# 🌸 JADEVERSE —  BÁCH KHOA TOÀN THƯ

<div align="center">
  <img src="assets/web-app-manifest-192x192.png" alt="JadeVerse Logo" width="120" style="border-radius: 24px; box-shadow: 0 10px 30px rgba(139, 184, 168, 0.3);" />
  <br/>
  <h3><i>"Không chấm điểm. Mỗi bài thơ đều có hồn, nét đẹp riêng."</i></h3>
  <p>Không gian khám phá văn học, thi pháp và tinh hoa tri thức nhân loại.<br/>Nơi ngôn từ được phân tách, và vẻ đẹp được tôn vinh.</p>
  
  ![Version](https://img.shields.io/badge/version-0.0.2-8bb8a8?style=for-the-badge)
  ![PWA](https://img.shields.io/badge/PWA-Ready-557a6f?style=for-the-badge)
  ![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-No_Framework-d4c4a8?style=for-the-badge)
  ![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub_Pages-2c3e38?style=for-the-badge)
</div>

---

## I. TỔNG QUAN (OVERVIEW)

**JADEVERSE** là một hệ thống tri thức tự vận hành, được thiết kế với triết lý **"Bạch Ngọc"** (Tĩnh tại, thanh tao, không phô trương).

Ở phiên bản **v0.0.2**, JadeVerse tiếp tục phát triển như một **Không gian Chiêm nghiệm Số** với nền tảng dữ liệu, tìm kiếm, Hỏi Đạo và trải nghiệm đọc văn học. Điểm cốt lõi của phiên bản này là triết lý:

> **"Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng."**

Khác với các hệ thống AI văn học truyền thống (chấm điểm, xếp hạng, so sánh hơn kém), JadeVerse chỉ **chiêm nghiệm, gợi mở, tôn vinh**. Mọi năng lực của Mộc đều tuân thủ **Quy tắc vàng 12** — quy tắc tối thượng của hệ thống.

Giao diện PWA chạy bằng Vanilla JavaScript. Website trên GitHub Pages dùng Native JavaScript Core, RAG tra cứu DataHub và tổng hợp bằng quy tắc nội bộ. Runtime Python Native Cognitive Agent tại `moc/agent/` là đường chạy local độc lập, dùng Standard Library/SQLite, không LLM, không trọng số và không API suy luận từ xa. `moc/native/om0/` là prototype Transformer cũ, không thuộc đường chạy chính và không được coi là mô hình production. GitHub Pages không thể khởi chạy tiến trình Python local; dùng `Start-Moc-Agent.ps1` để chạy Local Agent trên máy có checkout repository.

---

## KIẾN TRÚC AI MỘC

Mộc là AI trưởng và bộ điều phối duy nhất. Tám nhóm chuyên môn được quản lý dưới Mộc; mỗi nhóm có Master và phạm vi module riêng. AI Điều phối là broker giao tiếp do Mộc sở hữu, không phải AI trưởng thứ hai hay mô hình AI độc lập.

1. AI Văn học
2. AI Ngữ liệu
3. AI Học thuật
4. AI Suy luận
5. AI Game
6. AI Kiểm định
7. AI Ngôn ngữ
8. AI Trích xuất dữ liệu

Các nhóm trao đổi nhiệm vụ và kết quả qua AI Điều phối; chỉ Mộc được khởi tạo kế hoạch phối hợp, quyết định thứ tự, kiểm định và tổng hợp câu trả lời. Master Trường vẫn là bộ phận audit/quản trị dưới Mộc.

- Kiến trúc và phân quyền: [docs/moc-ai-ecosystem.md](docs/moc-ai-ecosystem.md)
- Quy tắc phối hợp: [docs/ai-collaboration-protocol.md](docs/ai-collaboration-protocol.md)
- Tích hợp OpenMind/OM-0 vào Mộc: [docs/openmind-integration.md](docs/openmind-integration.md)
- API trích xuất: [js/network/README.md](js/network/README.md)
- Trò chơi Văn Trí: [js/ai/capabilities/literature-games.js](js/ai/capabilities/literature-games.js)

AI Trích xuất dữ liệu chỉ đọc dữ liệu qua DataHub, hỗ trợ lọc, phân trang, lấy hồ sơ theo ID và kiểm tra ID thiếu/trùng; không ghi đè dữ liệu gốc. AI Game dùng dữ liệu hợp lệ cho câu hỏi kiến thức; chế độ sáng tác phải ghi rõ văn bản mới do Mộc tạo, không gán thành trích dẫn nguồn. Năng lực suy luận của Native Cognitive Agent hiện dựa trên luật, BM25+, đồ thị quan hệ, memory và tổng hợp bằng chứng; không gọi LLM. OM-0 là prototype chưa được xác nhận là runtime production. AI Ngôn ngữ vẫn ở trạng thái giới hạn khi chưa có engine dịch đã kiểm chứng.

## CƠ THỂ REPOSITORY VÀ BỘ ĐIỀU HƯỚNG NỘI BỘ CỦA MỘC

Cơ thể Mộc là toàn bộ cấu trúc phần mềm JadeVerse. Mỗi file Git-tracked là một nút thành phần; thư mục và subsystem xác định cấu trúc bao chứa; mocFootprint mô tả vai trò; các tham chiếu mã nguồn và quan hệ dữ liệu tạo thành mạng kết nối.

docs/repository-file-map.json là nguồn định danh file và quan hệ tham chiếu. data/manifests/system-map.json bổ sung bản đồ file dữ liệu, record và quan hệ. data/ai/capability-catalog.json đóng góp các khai báo năng lực, không được hiểu là bằng chứng rằng mọi năng lực đang chạy.

Python Local Agent dùng MocSystemGraph làm topology của cơ thể. Bộ điều hướng tìm thành phần theo đường dẫn/vai trò, sau đó tìm đường có giới hạn qua các quan hệ được khai báo. Đường đi là cấu trúc phụ thuộc, không phải log thực thi; file không được thực thi chỉ vì xuất hiện trong đồ thị. System Graph vẫn tách khỏi Store văn học và không biến quan hệ chưa xác minh thành bằng chứng.

```powershell
python tools/build_repository_map.py
python tools/build_data_map.py
python -m moc.agent --system-graph-rebuild --repository-root .
python -m moc.agent --body-profile
python -m moc.agent --system-graph-audit --repository-root .
python -m moc.agent --system-graph-route "body_system.py"
```

Graph3D là năng lực định vị và điều hướng cấu trúc nội bộ trong Mộc, không phải một màn hình đồ họa.

## II. TRIẾT LÝ CỐT LÕI (CORE PHILOSOPHY)

JadeVerse v0.0.2 vận hành dựa trên 3 trụ cột:

### 1. Không Chấm Điểm (No Scoring)
- Không chấm điểm hoặc xếp hạng chất lượng văn chương. Trường `score` trong mã tìm kiếm chỉ biểu thị độ phù hợp của kết quả truy vấn, không phải điểm đánh giá tác phẩm.
- KHÔNG có UI hiển thị điểm số (VD: "8.5/10", "Bài thơ đạt 85%").
- KHÔNG có hàm `calculateScore()`, `ratePoem()`, `gradeWork()` trong code.

### 2. Tôn Vinh Vẻ Đẹp (Celebrate Beauty)
- **Năng lực Khúc Tán Thưởng**: Chỉ ra vẻ đẹp ĐÃ CÓ trong bài thơ.
- **Năng lực Lời Gợi Mở**: Mở ra chiều sâu CÓ THỂ CÓ — không phán xét.

### 3. Chiêm Nghiệm (Contemplation)
- **ContemplativeEngine**: Sinh câu hỏi để người đọc tự hỏi mình.
- **contemplative-prompts.json**: 11 chiều kích × 3 câu hỏi = 33 câu hỏi gợi mở.

---

## III. KIẾN TRÚC HỆ THỐNG (8 TẦNG NGÔI ĐỀN)

1. **Tầng 1 — GitHub Actions (Người gác cổng):** workflow kiểm tra dữ liệu/runtime, deploy, tách dữ liệu; audit nội dung và metadata là các job chỉ đọc.
2. **Tầng 2 — Python Tools (Người thợ):** Công cụ chuẩn hóa, chia tách dữ liệu theo bản ghi, kiểm tra tính toàn vẹn và cập nhật manifest.
3. **Tầng 3 — Data (Máu):** Tách biệt Index (nhẹ) và Detail (nặng). Chứa Manifests của mạng lưới.
4. **Tầng 4 — DataHub & Network (Hệ thần kinh):**
   - **DataHub:** Trung tâm truy xuất dữ liệu duy nhất (Offline-First).
   - **VDBus:** Giao tiếp thời gian thực (BroadcastChannel).
5. **Tầng 5 — HTML (Khung xương):** Cấu trúc PWA, Splash Screen, các View.
6. **Tầng 6 — CSS (Da thịt):** Giao diện Bạch Ngọc, 6 file chuyên biệt.
7. **Tầng 7 — Trí tuệ thống nhất:** Mộc là bộ điều phối duy nhất; tám nhóm chuyên môn phối hợp qua broker do Mộc sở hữu. Registry hiện có 11 capability nội bộ, không phải 11 AI độc lập. Website dùng Native Mộc Core bằng JavaScript, kết hợp NLP, DataHub và RAG; native host có thể gọi runtime cục bộ khi có checkpoint hợp lệ.
8. **Tầng 8 — Service Worker (Bộ nhớ):** Hybrid Caching, quản lý Offline.

---

## IV. CẤU TRÚC THƯ MỤC CHUẨN (BẮT BUỘC TUÂN THỦ)

Sơ đồ dưới đây tóm tắt các nhóm chính. Danh mục đường dẫn đầy đủ được duy trì tự động trong repository map; khi thêm, xóa hoặc di chuyển file, CI sẽ tái tạo map và kiểm tra các tham chiếu tĩnh.

```text
JadeVerse/
├── .github/workflows/       # CI, kiểm định, cập nhật manifest và deploy
├── assets/                  # Biểu tượng, font, ảnh và tài nguyên giao diện
├── css/                     # Design tokens, nền tảng, components, layouts, reader
├── data/
│   ├── ai/                  # Capability catalog
│   ├── manifests/           # Routing, offline revisions, static assets, data map
│   ├── tac-gia/             # Hồ sơ tác giả
│   ├── van/tac-pham/danh-gia/   # Hồ sơ phân tích/đánh giá, một JSON cho mỗi ID
│   │   ├── cho-xac-minh/     # Hồ sơ chờ xác minh, tách khỏi danh mục chính
│   │   └── phan-loai/        # Chỉ mục phân loại bổ trợ
│   ├── the-loai/            # Mô-đun định nghĩa thể loại và thể loại con
│   ├── van/tac-pham/van-ban/    # Kho riêng dành cho văn bản nguyên tác khi được bổ sung
│   ├── tu-dien/             # Các bộ từ điển
│   └── *.json               # Danh mục, chỉ mục và dữ liệu dùng chung
├── docs/                    # Kiến trúc, kiểm toán, checkpoint và repository file map
├── js/
│   ├── ai/                  # Mộc, NLP, capabilities, memory và validation; không có Agent registry hoặc runtime Agent độc lập
│   ├── network/             # DataHub, bus, DictionaryDB và facade
│   ├── runtime/             # Native Mộc Core và RAG cho website
│   └── *.js                 # Entry points, UI, router, search, offline
├── moc/
│   └── native/
│       └── om0/             # Native model runtime của Mộc (Node.js/Python)
├── tests/                   # Kiểm thử JavaScript, trình duyệt, Python và hợp đồng hệ thống
│   └── om0/                 # Kiểm thử native model runtime
├── tools/                   # Build map, manifests, split, audit và validate
├── index.html               # Entry point của website
├── manifest.json            # PWA manifest
├── sw.js                    # Service Worker
├── requirements.txt         # Dependencies Python cấp repo
├── VERSION                  # Phiên bản dự án
├── .gitignore
├── .nojekyll
└── README.md
```

Bản cây trên là tóm tắt các nhóm chức năng. Danh sách đầy đủ file/thư mục, SHA-256, kích thước, phân loại và đồ thị tham chiếu được sinh tự động tại [docs/repository-file-map.json](docs/repository-file-map.json) bằng [tools/build_repository_map.py](tools/build_repository_map.py). Bộ quét kiểm tra import JavaScript/Python, tài nguyên HTML/CSS, liên kết và đường dẫn trong Markdown, path literal trong JSON, đường dẫn workflow và lệnh CLI; `--strict` làm CI thất bại khi tham chiếu tĩnh nội bộ không phân giải được. Hệ thống chưa chứng minh được mọi đường dẫn được ghép động lúc chạy. Xem [hướng dẫn repository map](docs/repository-map-guide.md). Bản đồ dữ liệu và quan hệ bản ghi vẫn được duy trì riêng tại [data/manifests/system-map.json](data/manifests/system-map.json) bằng [tools/build_data_map.py](tools/build_data_map.py). Hai bản đồ có phạm vi khác nhau và không thay thế lẫn nhau.

### Kiểm thử JavaScript

Repository giữ các regression test để bảo vệ hành vi hiện có, nhưng không chạy test trong luồng khởi động Mộc. Workflow Runtime chỉ chạy thủ công và tập trung vào ba kiểm tra RAG/DataHub: `tests/data-hub-rag-search.test.mjs`, `tests/rag-context-forwarding.test.mjs` và `tests/rag-optional-moc.test.mjs`. Kiểm tra tính toàn vẹn dữ liệu vẫn được duy trì riêng; không để test coordinator hoặc audit bên ngoài chặn truy vấn người dùng.

Luồng định tuyến production là `ask-dao.js → MocAI.processQuery() → MocAI.dispatch() → SmartInputParser / InputUnderstanding → MocCapabilityRegistry hoặc Native RAG`. `MasterAI` và `AIDispatcher` là bí danh tương thích của cùng object Mộc. `InputAI` là parser tương thích/diagnostic được giữ lại cho `auditAIPipeline()`; nó không quyết định route của giao diện chính. Xem [docs/ai-routing-architecture.md](docs/ai-routing-architecture.md).



---

## V. NATIVE MỘC CORE — WEBSITE VÀ BẢN ĐỊA

### Website GitHub Pages

- **Mộc** chạy bằng mã JavaScript nội bộ trong js/runtime/moc-core.js.
- **Agentic RAG** do Mộc sở hữu lập kế hoạch truy xuất có giới hạn: tối đa 3 truy vấn DataHub, 5 graph seeds và 6 bản ghi liên quan; đánh giá độ phủ evidence trước khi tổng hợp.
- **RAG** lấy metadata và nội dung chi tiết qua DataHub; NativeMocCore tạo câu trả lời nền và giữ ID/provenance.
- MocAI là bộ điều phối production duy nhất; MasterAI/AIDispatcher chỉ là bí danh tương thích. Agentic RAG là planner nội bộ, không phải một agent độc lập hoặc vòng lặp tự trị không giới hạn.
- **Local LLM** chỉ là adapter tùy chọn trong native host. Một RequestContext chỉ được gọi sinh tối đa một lần; đầu ra phải giữ citation ID và không được trích dẫn ID ngoài evidence. Nếu adapter không sẵn sàng hoặc đầu ra không đạt kiểm tra, Mộc giữ câu trả lời nền.
- Website GitHub Pages không tự khởi chạy Python/Node.js worker. Repository hiện chưa có checkpoint OM-0 đã huấn luyện và đánh giá độc lập; do đó chưa thể xác nhận model local đã sẵn sàng sinh văn bản production.
- Không gọi API suy luận AI từ xa. Câu trả lời chỉ sử dụng dữ kiện có trong các bản ghi đã truy xuất và giữ nguyên trạng thái kiểm chứng/quy thuộc tác giả.

Tài liệu triển khai web: [js/runtime/README.md](js/runtime/README.md).

### Giáo trình học thuật trong Mộc Local Agent

Runtime Python local có một làn giáo dục riêng, tách khỏi làn bằng chứng văn học: bản đồ 11 giai đoạn từ bập bẹ đến năm 4 đại học, 11 lĩnh vực, 121 đơn vị học tập, các chương trình theo cấp/lớp và 13 hướng ngành đại học. Bộ định tuyến chọn học liệu từ các module curriculum hiện có và chạy qua vòng nhận thức xác định của Mộc. Đây là các đề cương nội bộ, không phải toàn bộ tri thức nhân loại hoặc giáo trình chính thức đã được xác minh độc lập. Phạm vi website GitHub Pages vẫn là trải nghiệm văn học/DataHub riêng; phần định tuyến học thuật này thuộc Python Local Agent.

Tài liệu chi tiết: [moc/agent/README.md — Education Knowledge](moc/agent/README.md#education-knowledge--từ-bập-bẹ-đến-đại-học).

### Mộc Native Runtime

- `moc/native/om0/` là nhánh nghiên cứu native-model tách biệt, không thuộc luồng trả lời production của Mộc.
- Luồng production của Mộc là model-free: không nạp checkpoint, không gọi worker suy luận, không dùng trọng số mô hình và không gọi API AI bên ngoài. Mộc xử lý bằng điều phối xác định, RAG, DataHub, Store, các bộ giải quy tắc và kiểm chứng bằng chứng.
- Các API `MocAI.attachLocalModelRuntime()` / `MocAI.invokeLocalModel()` chỉ phục vụ thử nghiệm OM-0 biệt lập; `MocAI.dispatch()` không gọi chúng và không nhận câu trả lời do model sinh.
- GitHub Pages không thể tự khởi chạy tiến trình Node.js/Python. PWA production dùng Native JavaScript Core và RAG; Python Local Agent là adapter local riêng qua hợp đồng request/evidence đã kiểm tra.
- Repository chưa có checkpoint OM-0 được huấn luyện và đánh giá độc lập. Không đưa trọng số hoặc corpus riêng tư vào Git.

Hướng dẫn Mộc Native Runtime: [moc/native/om0/README.md](moc/native/om0/README.md).

Registry prompt/skill tham khảo và provenance được hợp nhất tại [data/ai/capability-catalog.json](data/ai/capability-catalog.json). Các bot còn trạng thái draft chỉ là tài liệu tham khảo, không được tự động kích hoạt.

## Kiểm toán dữ liệu và provenance

Danh mục hiện tại có 82 tác giả, 94 hồ sơ đánh giá tác phẩm, 24 mục từ điển thể loại và 18 quyển lý thuyết. Hồ sơ đánh giá không đồng nghĩa với văn bản nguyên tác. Dữ liệu được kiểm tra cấu trúc/ID/index-detail bằng `tools/validate_data.py` cùng các regression test liên quan trong thư mục `tests/`.

Các trường thời đại, phong cách, cảm xúc, thẻ và tác quyền không được tự động suy ra từ từ khóa. Công cụ `tools/enrich_metadata.py` và `tools/auto_fill_content.py` chỉ báo cáo những trường còn thiếu; chúng không sửa dữ liệu. Xem [báo cáo kiểm toán dữ liệu](docs/data-audit-2026-12-04.md) để biết nguồn, khoảng trống và giới hạn xác minh.

### Tích hợp dữ liệu vào hệ thống

- **Tìm kiếm:** lập chỉ mục tên, bí danh/nhan đề khác, tác giả, mô tả, thể loại, thời đại, chữ viết, quốc tịch, phong cách, cảm xúc, thẻ và ghi chú quy thuộc/kiểm chứng.
- **Hồ sơ chi tiết:** DataHub lấy các trường bổ sung từ file detail; giao diện hiển thị thời đại, quốc tịch, phong cách, thể loại, sắc thái, nhan đề khác, trạng thái quy thuộc/kiểm chứng và liên kết nguồn. Danh ngôn đủ điều kiện hiển thị cũng kèm nguồn và ghi chú provenance.
- **Truy vấn AI:** Năng lực tri thức hỗ trợ lọc tác giả theo quốc tịch và phong cách; năng lực lịch sử dùng ID thật trong danh mục khi trả kết quả tác giả theo thời đại.
- **Import/offline:** `tools/update_manifests.py` tạo lại static-assets và đồng bộ Git blob SHA-1 trong `data/manifests/data-version.json`. Bộ tải offline chỉ tải các file có revision token thay đổi; file detail tác giả và hồ sơ đánh giá tác phẩm cũng nằm trong manifest này.
- **Service Worker:** cache version được tăng khi có thay đổi cần cài lại worker, tránh giữ module cũ trong cache.

Các kiểm thử tích hợp hiện hành được quản lý trong thư mục `tests/`; tên file và đường dẫn chính xác được đồng bộ tự động trong [bản đồ toàn repo](docs/repository-file-map.json).


Mộc là lớp trí tuệ xuyên suốt Ngọc Thanh: mọi file trong repository được đánh dấu vai trò và quan hệ với Mộc tại [repository-file-map.json](docs/repository-file-map.json). Dấu chân này là metadata kiến trúc, không có nghĩa mọi file tĩnh phải import Mộc. Search có một nguồn xếp hạng; DataHub cung cấp bằng chứng; Router là adapter được Mộc điều phối; `main.js` chỉ bootstrap và kết nối hệ thống.

## VI. KIỂM SOÁT ĐƯỜNG DẪN VÀ SNAPSHOT REPOSITORY

Hai bản đồ được duy trì riêng và sinh tự động từ mã nguồn hiện tại:

- [Repository file map](docs/repository-file-map.json): danh sách file Git đang theo dõi, metadata, SHA-256 và đồ thị tham chiếu tĩnh.
- [Data system map](data/manifests/system-map.json): ID bản ghi, quan hệ dữ liệu và liên kết giữa danh mục với hồ sơ chi tiết.
- [Repository map guide](docs/repository-map-guide.md): phạm vi, giới hạn và cách kiểm tra bản đồ.

Không ghi cứng số lượng file, số cạnh hoặc commit snapshot vào tài liệu dài hạn. Sau mỗi lần thêm, xóa hoặc di chuyển file, chạy:

```bash
python tools/build_repository_map.py --strict
python tools/build_repository_map.py --check --strict
python tools/build_data_map.py --check
python tools/update_manifests.py
```

CI tự tạo lại các manifest và file map sau thay đổi trên `main`. Bộ quét kiểm tra đường dẫn tĩnh trong import, HTML/CSS, Markdown, JSON, workflow và lệnh CLI; nó không chứng minh được mọi đường dẫn được ghép động lúc chạy, vì vậy các luồng động vẫn cần regression test riêng.

Phiên bản ứng dụng hiện tại được quản lý tại `VERSION` (`0.0.2`). Phiên bản cache Service Worker và revision manifest dữ liệu có chu kỳ riêng; không đồng nhất chúng với phiên bản ứng dụng.
