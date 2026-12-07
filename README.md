# 🌸 VĂN ĐẠO — ĐẠI BÁCH KHOA TOÀN THƯ

<div align="center">
  <img src="assets/web-app-manifest-192x192.png" alt="Văn Đạo Logo" width="120" style="border-radius: 24px; box-shadow: 0 10px 30px rgba(139, 184, 168, 0.3);" />
  <br/>
  <h3><i>"Không chấm điểm. Mỗi bài thơ đều có hồn, nét đẹp riêng."</i></h3>
  <p>Không gian khám phá văn học, thi pháp và tinh hoa tri thức nhân loại.<br/>Nơi ngôn từ được phân tách, và vẻ đẹp được tôn vinh.</p>
  
  ![Version](https://img.shields.io/badge/version-1.3.2-8bb8a8?style=for-the-badge)
  ![PWA](https://img.shields.io/badge/PWA-Ready-557a6f?style=for-the-badge)
  ![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-No_Framework-d4c4a8?style=for-the-badge)
  ![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub_Pages-2c3e38?style=for-the-badge)
</div>

---

## I. TỔNG QUAN (OVERVIEW)

**VĂN ĐẠO** là một hệ thống tri thức tự vận hành, được thiết kế với triết lý **"Bạch Ngọc"** (Tĩnh tại, thanh tao, không phô trương).

Ở phiên bản **v1.3.2**, Văn Đạo tiếp tục phát triển như một **Không gian Chiêm nghiệm Số** với nền tảng dữ liệu, tìm kiếm, Hỏi Đạo và trải nghiệm đọc văn học. Điểm cốt lõi của phiên bản này là triết lý:

> **"Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng."**

Khác với các hệ thống AI văn học truyền thống (chấm điểm, xếp hạng, so sánh hơn kém), Văn Đạo chỉ **chiêm nghiệm, gợi mở, tôn vinh**. Mọi AI Agents đều tuân thủ **Quy tắc vàng 12** — quy tắc tối thượng của hệ thống.

Giao diện PWA chạy bằng Vanilla JavaScript. Mộc trên GitHub Pages dùng Native JavaScript Core, RAG tra cứu DataHub và tổng hợp bằng quy tắc nội bộ; không tải mô hình, không dùng Wllama, GGUF, Hugging Face model download hay API suy luận từ xa. Runtime OM-0 dùng Node.js và Python/PyTorch vẫn là prototype riêng, không phải backend của website.

---

## II. TRIẾT LÝ CỐT LÕI (CORE PHILOSOPHY)

Văn Đạo v1.3.2 vận hành dựa trên 3 trụ cột:

### 1. Không Chấm Điểm (No Scoring)
- Không chấm điểm hoặc xếp hạng chất lượng văn chương. Trường `score` trong mã tìm kiếm chỉ biểu thị độ phù hợp của kết quả truy vấn, không phải điểm đánh giá tác phẩm.
- KHÔNG có UI hiển thị điểm số (VD: "8.5/10", "Bài thơ đạt 85%").
- KHÔNG có hàm `calculateScore()`, `ratePoem()`, `gradeWork()` trong code.

### 2. Tôn Vinh Vẻ Đẹp (Celebrate Beauty)
- **Khúc Tán Thưởng** (thay PraiserAgent): Chỉ ra vẻ đẹp ĐÃ CÓ trong bài thơ.
- **Lời Gợi Mở** (thay CriticAgent): Mở ra chiều sâu CÓ THỂ CÓ — không phán xét.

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
6. **Tầng 6 — CSS (Da thịt):** Giao diện Bạch Ngọc, 5 file chuyên biệt.
7. **Tầng 7 — Trí tuệ thống nhất:** Website dùng Native Mộc Core bằng JavaScript, kết hợp NLP, DataHub và 11 Agent chuyên môn; runtime OM-0 là prototype độc lập.
8. **Tầng 8 — Service Worker (Bộ nhớ):** Hybrid Caching, quản lý Offline.

---

## IV. CẤU TRÚC THƯ MỤC CHUẨN (BẮT BUỘC TUÂN THỦ)

Nếu cấu trúc này bị thay đổi, hệ thống sẽ sụp đổ (trắng trang). Hãy đối chiếu kỹ trước khi thêm/xóa file.

```text
van_hien/
├── .github/workflows/       # CI, kiểm định, cập nhật manifest và deploy
├── assets/                  # Biểu tượng, font, ảnh và tài nguyên giao diện
├── css/                     # Design tokens, nền tảng, components, layouts, reader
├── data/
│   ├── ai/                  # Capability catalog
│   ├── manifests/           # Routing, offline revisions, static assets, data map
│   ├── tac-gia/             # Hồ sơ tác giả
│   ├── tac-pham/            # Hồ sơ tác phẩm đã xác minh
│   ├── tac-pham-chua-xac-minh/ # Hồ sơ lưu trữ chờ xác minh
│   ├── tu-dien/             # Các bộ từ điển
│   └── *.json               # Danh mục, chỉ mục và dữ liệu dùng chung
├── docs/                    # Kiến trúc, kiểm toán, checkpoint và repository file map
├── js/
│   ├── ai/                  # Mộc, NLP, capabilities, agents, memory, validation
│   ├── network/             # DataHub, bus, DictionaryDB và facade
│   ├── runtime/             # Native Mộc Core và RAG cho website
│   └── *.js                 # Entry points, UI, router, search, offline
├── runtime/                 # Prototype OM-0 và runtime bản địa Python/Node
├── tests/                   # Kiểm thử JavaScript, trình duyệt và hợp đồng hệ thống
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

Bản cây trên là tóm tắt các nhóm chức năng. Danh sách đường dẫn đầy đủ, SHA-256, kích thước, phân loại và các tham chiếu tĩnh được sinh tự động tại [docs/REPOSITORY_FILE_MAP.json](docs/REPOSITORY_FILE_MAP.json) bằng [tools/build_repository_map.py](tools/build_repository_map.py). Bản đồ dữ liệu và quan hệ bản ghi vẫn được duy trì riêng tại [data/manifests/system-map.json](data/manifests/system-map.json) bằng [tools/build_data_map.py](tools/build_data_map.py). Hai bản đồ có phạm vi khác nhau và không thay thế lẫn nhau.

text
vandao/
├── .github/workflows/          # Bot tự động (deploy, split, validate)
├── assets/                      # Font, Hình nền, Icons
│   ├── fonts/AlexBrush-Regular.woff2
│   ├── khung.jpg
│   ├── nen.jpg
│   ├── favicon.svg / favicon.ico
│   ├── apple-touch-icon.png
│   └── web-app-manifest-{192,512}x{192,512}.png
│
├── css/                         # TẦNG GIAO DIỆN
│   ├── variables.css            # Design Tokens
│   ├── base.css                 # Reset CSS, Canvas nước/sương
│   ├── components.css           # Nút bấm, Tooltip, Hỏi Đạo (v5.0.0)
│   ├── layouts.css              # Header, Modal, Settings, Mạng Lưới
│   └── reader.css               # Trang chủ, Đọc bài, Thi pháp
│
├── data/                        # TẦNG DỮ LIỆU
│   ├── ai/                      # Registry, prompt/skill và provenance hợp nhất
│   ├── manifests/               # Routing, static-assets và data-version cho delta update
│   ├── tac-gia/                 # 82 hồ sơ JSON chi tiết tác giả
│   ├── tac-pham/                # 94 hồ sơ JSON chi tiết tác phẩm
│   ├── tac-pham-chua-xac-minh/  # Hồ sơ lưu trữ/chờ xác minh, không nhập vào danh mục active
│   ├── tu-dien/                 # symbols.json, dien-tich.json, han-viet.json
│   ├── data-*.json              # Index & từ điển (danh ngôn, lời bình...)
│   └── contemplative-prompts.json  # [v4.0.0] 11 chiều kích × 3 câu hỏi
│
├── js/                          # TẦNG BỘ NÃO (ES6 Modules)
│   ├── runtime/                  # Mộc Native JavaScript Core + RAG
│   │   ├── rag-engine.js
│   │   └── moc-core.js
│   │
│   ├── network/                 # HỆ THẦN KINH
│   │   ├── data-hub.js          # 🧠 TRÁI TIM DỮ LIỆU
│   │   ├── bus.js               # 🔗 Giao tiếp Real-time
│   │   └── index.js             # Facade
│   │
│   ├── ai/                      # HỆ TRÍ TUỆ (Multi-Agent)
│   │   ├── core.js              # Cache, Fortune Levels, Dictionary
│   │   ├── input-ai.js          # Nhận diện câu hỏi (Semantic Parser)
│   │   ├── moc-master.js        # Bộ điều phối production duy nhất (Mộc)
│   │   ├── master.js            # Facade tương thích MasterAI/AIDispatcher
│   │   ├── output-ai.js         # Định dạng câu trả lời (v7.0.0)
│   │   ├── identity.js          # Bản sắc (Ta - Bạn)
│   │   ├── dialogue-engine.js   # Intro, Follow-up, Outro
│   │   ├── literary-engine.js   # Phân tích 4 tầng thơ
│   │   ├── memory-engine.js     # Ký ức hội thoại
│   │   ├── smart-input-parser.js # Omnibox Routing
│   │   ├── nlp-tools.js         # Chuẩn hóa, teencode, stopwords
│   │   ├── math-utils.js        # Levenshtein, Dice, Jaccard, Cosine
│   │   ├── contemplative-engine.js  # [v4.0.0] Sinh câu hỏi chiêm nghiệm
│   │   ├── validators/
│   │   │   └── insight-validator.js  # [v4.0.0] Chống bịa, chống phán xét
│   │   ├── nlp/
│   │   │   ├── entity-extractor.js
│   │   │   ├── intent-definitions.js  # (v2.0.0 — open-depth)
│   │   │   └── language-signals.js    # (v2.0.0 — open)
│   │   └── agents/              # 🎭 11 CHUYÊN GIA
│   │       ├── index.js         # Auto-Registry (v8.0.0)
│   │       ├── literature.js
│   │       ├── poetics.js
│   │       ├── knowledge.js
│   │       ├── history.js
│   │       ├── analysis.js      # (v3.0.0)
│   │       ├── khuc-tan-thuong.js  # [v4.0.0] Thay PraiserAgent
│   │       ├── goi-mo.js        # [v4.0.0] Thay CriticAgent
│   │       ├── character.js
│   │       ├── comparison.js
│   │       ├── translation.js
│   │       └── fortune.js       # (v4.0.0)
│   │
│   ├── config.js                # APP_DATA, STATE, HELPERS (v4.1.0)
│   ├── utils.js                 # Hàm tiện ích
│   ├── search.js                # TF-IDF + Cosine Similarity
│   ├── render.js                # Hiển thị giao diện (v3.0.0)
│   ├── router.js                # Chuyển trang, Deep Navigation
│   ├── offline.js               # Tải dữ liệu Offline
│   ├── ask-dao.js               # Giao diện Hỏi Đạo
│   ├── audit.js                 # Bác sĩ chẩn đoán (v5.0.0)
│   ├── ai.js                    # Facade AI (v5.0.0)
│   └── main.js                  # Entry point (v7.0.0)
│
├── docs/                       # Kiến trúc, kiểm toán dữ liệu và báo cáo bảo trì
├── runtime/                    # RUNTIME AI BẢN ĐỊA
│   ├── assistant.mjs            # Một vòng hội thoại Mộc + memory cục bộ
│   ├── model/                   # OM-0, worker, training và preflight
│   └── requirements.txt         # PyTorch cho runtime bản địa
│
├── tools/                       # TẦNG PYTHON
│   ├── split_works.py
│   ├── split_authors.py
│   ├── auto_fill_content.py
│   ├── enrich_metadata.py
│   ├── minify_data.py
│   ├── update_manifests.py
│   └── validate_data.py
│
├── tests/                       # TẦNG KIỂM THỬ (Node.js built-in test runner)
│   ├── assistant-runtime.test.mjs
│   ├── moc-browser-runtime.test.mjs
│   ├── moc-rag-engine.test.mjs
│   ├── data-quality-contract.test.mjs
│   ├── data-system-map.test.mjs
│   ├── metadata-verification.test.mjs
│   ├── author-work-routing.test.mjs
│   ├── author-work-integration.test.mjs
│   ├── system-question-matrix.test.mjs
│   ├── resilience-security.test.mjs
│   ├── search-qa-stress.test.mjs
│   ├── history-agent.test.mjs
│   ├── data-hub-detail.test.mjs
│   ├── data-hub-metadata.test.mjs
│   ├── search-metadata.test.mjs
│   ├── render-metadata.test.mjs
│   ├── author-facets.test.mjs
│   ├── data-file-coverage.test.mjs
│   ├── memory-routing.test.mjs
│   ├── literary-engine.test.js
│   ├── insight-validator.test.js
│   ├── contemplative-engine.test.js
│   ├── goi-mo-agent.test.mjs
│   ├── routing-contract.test.mjs
│   ├── site-metadata.test.mjs
│   └── assertions.mjs           # Assertion helpers, no third-party test dependency
│
├── index.html                   # 🏗️ TẦNG 5: KHUNG XƯƠNG
├── manifest.json                # 📱 Cấu hình PWA
├── sw.js                        # 💾 TẦNG 8: SERVICE WORKER
├── requirements.txt             # 📝 Cẩm nang bảo trì + 12 Quy tắc vàng
└── README.md                    # 📖 Tài liệu bạn đang đọc


### Kiểm thử JavaScript

Repository dùng `node:test` và `node:assert` có sẵn trong Node.js 22; không cần `package.json`, Vitest hay dependency chỉ để chạy test. Chạy toàn bộ suite bằng các lệnh trong `.github/workflows/validate-runtime.yml`.

Luồng định tuyến production là `ask-dao.js → MocAI.processQuery() → MocAI.dispatch() → SmartInputParser / InputUnderstanding → capability, Agent hoặc Native RAG`. `MasterAI` và `AIDispatcher` là bí danh tương thích của cùng object Mộc. `InputAI` là parser tương thích/diagnostic được giữ lại cho `auditAIPipeline()`; nó không quyết định route của giao diện chính. Xem [docs/AI_ROUTING_ARCHITECTURE.md](docs/AI_ROUTING_ARCHITECTURE.md).



---

## V. NATIVE MỘC CORE — WEBSITE VÀ BẢN ĐỊA

### Website GitHub Pages

- **Mộc** chạy bằng mã JavaScript nội bộ trong js/runtime/moc-core.js.
- **RAG** lấy metadata và nội dung chi tiết qua DataHub trước khi tổng hợp.
- MocAI là bộ điều phối production duy nhất; MasterAI/AIDispatcher chỉ là bí danh tương thích. 11 Agent hiện có tiếp tục xử lý các năng lực chuyên môn đã đăng ký.
- Không tải Wllama, WebAssembly inference runtime, GGUF hoặc trọng số từ Hugging Face; không gọi API suy luận AI từ xa.
- Câu trả lời chỉ sử dụng dữ kiện có trong các bản ghi đã truy xuất và giữ nguyên trạng thái kiểm chứng/quy thuộc tác giả.
- Đây là hệ thống xác định bằng quy tắc, không phải LLM. Khi dữ liệu hoặc quy tắc không đủ, Mộc phải nêu rõ giới hạn thay vì sáng tạo dữ kiện.

Tài liệu triển khai web: [js/runtime/README.md](js/runtime/README.md).

### Runtime OM-0 bản địa

- runtime/ là prototype Python/Node riêng, có worker/model/preflight và CLI.
- Đây không phải backend mà website GitHub Pages đang sử dụng và không được khởi chạy từ trình duyệt.
- Checkpoint chưa được huấn luyện/đánh giá không được xem là mô hình sẵn sàng.

Hướng dẫn runtime native: [runtime/README.md](runtime/README.md).

Registry prompt/skill tham khảo và provenance được hợp nhất tại [data/ai/capability-catalog.json](data/ai/capability-catalog.json). Các bot còn trạng thái draft chỉ là tài liệu tham khảo, không được tự động kích hoạt.

## Kiểm toán dữ liệu và provenance

Danh mục hiện tại có 82 tác giả, 94 tác phẩm, 24 mục từ điển thể loại và 18 quyển lý thuyết. Dữ liệu được kiểm tra cấu trúc/ID/index-detail bằng `tools/validate_data.py` và `tests/data-quality-contract.test.mjs`.

Các trường thời đại, phong cách, cảm xúc, thẻ và tác quyền không được tự động suy ra từ từ khóa. Công cụ `tools/enrich_metadata.py` và `tools/auto_fill_content.py` chỉ báo cáo những trường còn thiếu; chúng không sửa dữ liệu. Xem [báo cáo kiểm toán dữ liệu](docs/DATA_AUDIT_2026-12-04.md) để biết nguồn, khoảng trống và giới hạn xác minh.

### Tích hợp dữ liệu vào hệ thống

- **Tìm kiếm:** lập chỉ mục tên, bí danh/nhan đề khác, tác giả, mô tả, thể loại, thời đại, chữ viết, quốc tịch, phong cách, cảm xúc, thẻ và ghi chú quy thuộc/kiểm chứng.
- **Hồ sơ chi tiết:** DataHub lấy các trường bổ sung từ file detail; giao diện hiển thị thời đại, quốc tịch, phong cách, thể loại, sắc thái, nhan đề khác, trạng thái quy thuộc/kiểm chứng và liên kết nguồn. Danh ngôn đủ điều kiện hiển thị cũng kèm nguồn và ghi chú provenance.
- **Truy vấn AI:** KnowledgeAgent hỗ trợ lọc tác giả theo quốc tịch và phong cách; HistoryAgent dùng ID thật trong danh mục khi trả kết quả tác giả theo thời đại.
- **Import/offline:** `tools/update_manifests.py` tạo lại static-assets và đồng bộ Git blob SHA-1 trong `data/manifests/data-version.json`. Bộ tải offline chỉ tải các file có revision token thay đổi; file detail tác giả/tác phẩm cũng nằm trong manifest này.
- **Service Worker:** cache version được tăng khi có thay đổi cần cài lại worker, tránh giữ module cũ trong cache.

Các kiểm thử tích hợp tương ứng nằm trong `tests/search-qa-stress.test.mjs`, `tests/search-metadata.test.mjs`, `tests/history-agent.test.mjs`, `tests/data-hub-detail.test.mjs`, `tests/data-hub-metadata.test.mjs`, `tests/render-metadata.test.mjs` và `tests/author-facets.test.mjs`.
