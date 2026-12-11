# 🌸 JADEVERSE — ĐẠI BÁCH KHOA TOÀN THƯ

<div align="center">
  <img src="assets/web-app-manifest-192x192.png" alt="JadeVerse Logo" width="120" style="border-radius: 24px; box-shadow: 0 10px 30px rgba(139, 184, 168, 0.3);" />
  <br/>
  <h3><i>"Không chấm điểm. Mỗi bài thơ đều có hồn, nét đẹp riêng."</i></h3>
  <p>Không gian khám phá văn học, thi pháp và tinh hoa tri thức nhân loại.<br/>Nơi ngôn từ được phân tách, và vẻ đẹp được tôn vinh.</p>
  
  ![Version](https://img.shields.io/badge/version-0.0.1-8bb8a8?style=for-the-badge)
  ![PWA](https://img.shields.io/badge/PWA-Ready-557a6f?style=for-the-badge)
  ![Vanilla JS](https://img.shields.io/badge/Vanilla_JS-No_Framework-d4c4a8?style=for-the-badge)
  ![GitHub Pages](https://img.shields.io/badge/Deploy-GitHub_Pages-2c3e38?style=for-the-badge)
</div>

---

## I. TỔNG QUAN (OVERVIEW)

**JADEVERSE** là một hệ thống tri thức tự vận hành, được thiết kế với triết lý **"Bạch Ngọc"** (Tĩnh tại, thanh tao, không phô trương).

Ở phiên bản **v0.0.1**, JadeVerse tiếp tục phát triển như một **Không gian Chiêm nghiệm Số** với nền tảng dữ liệu, tìm kiếm, Hỏi Đạo và trải nghiệm đọc văn học. Điểm cốt lõi của phiên bản này là triết lý:

> **"Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng."**

Khác với các hệ thống AI văn học truyền thống (chấm điểm, xếp hạng, so sánh hơn kém), JadeVerse chỉ **chiêm nghiệm, gợi mở, tôn vinh**. Mọi năng lực của Mộc đều tuân thủ **Quy tắc vàng 12** — quy tắc tối thượng của hệ thống.

Giao diện PWA chạy bằng Vanilla JavaScript. Mộc trên GitHub Pages dùng Native JavaScript Core, RAG tra cứu DataHub và tổng hợp bằng quy tắc nội bộ; không tự khởi chạy tiến trình mô hình. Mộc là AI duy nhất của Ngọc Thanh. Mộc có native runtime mô hình cục bộ tại `moc/native/om0/`, chạy bằng Node.js và Python/PyTorch qua stdin/stdout, không dùng API suy luận từ xa. Native runtime không phải tiến trình của GitHub Pages.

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
- API trích xuất: [js/network/README.md](js/network/README.md)
- Trò chơi Văn Trí: [js/ai/capabilities/literature-games.js](js/ai/capabilities/literature-games.js)

AI Trích xuất dữ liệu chỉ đọc dữ liệu qua DataHub, hỗ trợ lọc, phân trang, lấy hồ sơ theo ID và kiểm tra ID thiếu/trùng; không ghi đè dữ liệu gốc. AI Game dùng dữ liệu hợp lệ cho câu hỏi kiến thức; chế độ sáng tác phải ghi rõ văn bản mới do Mộc tạo, không gán thành trích dẫn nguồn. AI Suy luận chỉ dùng adapter mô hình cục bộ do Mộc quản lý; AI Ngôn ngữ vẫn ở trạng thái giới hạn khi chưa có engine dịch đã kiểm chứng.

## II. TRIẾT LÝ CỐT LÕI (CORE PHILOSOPHY)

JadeVerse v0.0.0 vận hành dựa trên 3 trụ cột:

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
6. **Tầng 6 — CSS (Da thịt):** Giao diện Bạch Ngọc, 5 file chuyên biệt.
7. **Tầng 7 — Trí tuệ thống nhất:** Website dùng Native Mộc Core bằng JavaScript, kết hợp NLP, DataHub và 11 năng lực chuyên môn do Mộc điều phối; native host có thể chạy mô hình cục bộ của Mộc thông qua worker riêng.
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
│   ├── tac-pham/            # Hồ sơ tác phẩm đã xác minh
│   │   └── cho-xac-minh/      # Hồ sơ lưu trữ chờ xác minh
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
│       └── native-model/             # Native model runtime của Mộc (Node.js/Python)
├── tests/                   # Kiểm thử JavaScript, trình duyệt, Python và hợp đồng hệ thống
│   └── native-model/                 # Kiểm thử native model runtime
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

Repository dùng `node:test` và `node:assert` có sẵn trong Node.js 22; không cần `package.json`, Vitest hay dependency chỉ để chạy test. Chạy toàn bộ suite bằng các lệnh trong `.github/workflows/validate-runtime.yml`.

Luồng định tuyến production là `ask-dao.js → MocAI.processQuery() → MocAI.dispatch() → SmartInputParser / InputUnderstanding → MocCapabilityRegistry hoặc Native RAG`. `MasterAI` và `AIDispatcher` là bí danh tương thích của cùng object Mộc. `InputAI` là parser tương thích/diagnostic được giữ lại cho `auditAIPipeline()`; nó không quyết định route của giao diện chính. Xem [docs/ai-routing-architecture.md](docs/ai-routing-architecture.md).



---

## V. NATIVE MỘC CORE — WEBSITE VÀ BẢN ĐỊA

### Website GitHub Pages

- **Mộc** chạy bằng mã JavaScript nội bộ trong js/runtime/moc-core.js.
- **RAG** lấy metadata và nội dung chi tiết qua DataHub trước khi tổng hợp.
- MocAI là bộ điều phối production duy nhất; MasterAI/AIDispatcher chỉ là bí danh tương thích. Mộc sở hữu và điều phối 11 năng lực chuyên môn; không có Agent độc lập.
- Không tải Wllama, WebAssembly inference runtime, GGUF hoặc trọng số từ Hugging Face; không gọi API suy luận AI từ xa.
- Câu trả lời chỉ sử dụng dữ kiện có trong các bản ghi đã truy xuất và giữ nguyên trạng thái kiểm chứng/quy thuộc tác giả.
- Đây là hệ thống xác định bằng quy tắc, không phải LLM. Khi dữ liệu hoặc quy tắc không đủ, Mộc phải nêu rõ giới hạn thay vì sáng tạo dữ kiện.

Tài liệu triển khai web: [js/runtime/README.md](js/runtime/README.md).

### Mộc Native Runtime

- `moc/native/om0/` là runtime mô hình bản địa thuộc Mộc, được quản lý và phát triển như một bộ phận của hệ thống Mộc trong Ngọc Thanh.
- Mộc điều phối hội thoại qua `MocAI.attachLocalModelRuntime()` / `MocAI.invokeLocalModel()`; adapter native của Mộc chuyển yêu cầu tới worker Python/PyTorch qua stdin/stdout. Không mở HTTP inference server và không gọi API AI bên ngoài.
- Đây là native host runtime; GitHub Pages không thể tự khởi chạy tiến trình Node.js/Python. Luồng PWA hiện vẫn dùng Native JavaScript Core và RAG.
- Repository chưa có checkpoint native model đã huấn luyện và đánh giá độc lập. Mã nguồn đã tích hợp không đồng nghĩa mô hình đã sẵn sàng suy luận.
- Không đưa trọng số, corpus riêng tư hoặc artifact huấn luyện vào Git. Chỉ huấn luyện với corpus có quyền sử dụng và manifest provenance được kiểm tra.

Hướng dẫn Mộc Native Runtime: [moc/native/om0/README.md](moc/native/om0/README.md).

Registry prompt/skill tham khảo và provenance được hợp nhất tại [data/ai/capability-catalog.json](data/ai/capability-catalog.json). Các bot còn trạng thái draft chỉ là tài liệu tham khảo, không được tự động kích hoạt.

## Kiểm toán dữ liệu và provenance

Danh mục hiện tại có 82 tác giả, 94 tác phẩm, 24 mục từ điển thể loại và 18 quyển lý thuyết. Dữ liệu được kiểm tra cấu trúc/ID/index-detail bằng `tools/validate_data.py` cùng các regression test liên quan trong thư mục `tests/`.

Các trường thời đại, phong cách, cảm xúc, thẻ và tác quyền không được tự động suy ra từ từ khóa. Công cụ `tools/enrich_metadata.py` và `tools/auto_fill_content.py` chỉ báo cáo những trường còn thiếu; chúng không sửa dữ liệu. Xem [báo cáo kiểm toán dữ liệu](docs/data-audit-2026-12-04.md) để biết nguồn, khoảng trống và giới hạn xác minh.

### Tích hợp dữ liệu vào hệ thống

- **Tìm kiếm:** lập chỉ mục tên, bí danh/nhan đề khác, tác giả, mô tả, thể loại, thời đại, chữ viết, quốc tịch, phong cách, cảm xúc, thẻ và ghi chú quy thuộc/kiểm chứng.
- **Hồ sơ chi tiết:** DataHub lấy các trường bổ sung từ file detail; giao diện hiển thị thời đại, quốc tịch, phong cách, thể loại, sắc thái, nhan đề khác, trạng thái quy thuộc/kiểm chứng và liên kết nguồn. Danh ngôn đủ điều kiện hiển thị cũng kèm nguồn và ghi chú provenance.
- **Truy vấn AI:** Năng lực tri thức hỗ trợ lọc tác giả theo quốc tịch và phong cách; năng lực lịch sử dùng ID thật trong danh mục khi trả kết quả tác giả theo thời đại.
- **Import/offline:** `tools/update_manifests.py` tạo lại static-assets và đồng bộ Git blob SHA-1 trong `data/manifests/data-version.json`. Bộ tải offline chỉ tải các file có revision token thay đổi; file detail tác giả/tác phẩm cũng nằm trong manifest này.
- **Service Worker:** cache version được tăng khi có thay đổi cần cài lại worker, tránh giữ module cũ trong cache.

Các kiểm thử tích hợp hiện hành được quản lý trong thư mục `tests/`; tên file và đường dẫn chính xác được đồng bộ tự động trong [bản đồ toàn repo](docs/repository-file-map.json).


Mộc là lớp trí tuệ xuyên suốt Ngọc Thanh: mọi file trong repository được đánh dấu vai trò và quan hệ với Mộc tại [repository-file-map.json](docs/repository-file-map.json). Dấu chân này là metadata kiến trúc, không có nghĩa mọi file tĩnh phải import Mộc. Search có một nguồn xếp hạng; DataHub cung cấp bằng chứng; Router là adapter được Mộc điều phối; `main.js` chỉ bootstrap và kết nối hệ thống.

## VI. REPOSITORY SNAPSHOT VÀ ĐƯỜNG DẪN CHUẨN (2026-12-09)

Snapshot đã đối chiếu trực tiếp với nhánh `main` tại commit `995b693bb1c8e6b266d27978fea081f887ff48d1`.

| Hạng mục | Đường dẫn chuẩn | Vai trò |
|---|---|---|
| Website entry | `index.html` | Điểm vào GitHub Pages |
| Bootstrap/UI | `js/main.js`, `js/render.js`, `js/router.js`, `js/ask-dao.js` | Khởi tạo, hiển thị, điều hướng và Hỏi Đạo |
| Mộc coordinator | `js/ai/moc-master.js` | Bộ điều phối production duy nhất |
| Capability registry | `js/ai/capabilities/index.js` | Đăng ký năng lực canonical |
| Native Mộc Core | `js/runtime/moc-core.js` | Phân tích, suy luận theo quy tắc, tổng hợp và kiểm chứng trên dữ liệu đã truy xuất |
| RAG | `js/runtime/rag-engine.js` | Truy xuất bằng chứng qua DataHub |
| DataHub/network | `js/network/data-hub.js`, `js/network/bus.js`, `js/network/dictionary-db.js`, `js/network/index.js` | Dữ liệu, giao tiếp tab và từ điển cục bộ |
| Search/offline | `js/search.js`, `js/offline.js`, `sw.js` | Tìm kiếm, tải offline và cache |
| AI catalog/Skills | `data/ai/capability-catalog.json`, `data/ai/claude-skills-index.json`, `js/ai/skills-engine.js`, `js/ai/native-skills/` | Metadata năng lực và các native Skill handlers |
| Data manifests | `data/manifests/` | Routing, revisions, static assets và data graph |
| Content data | `data/` | Chỉ mục, hồ sơ tác giả/tác phẩm, từ điển và lý thuyết |
| Mộc Native Runtime | `moc/native/om0/` | Runtime mô hình cục bộ do Mộc quản lý; cần checkpoint đã huấn luyện và không chạy trực tiếp trên GitHub Pages |
| Tests | `tests/` | Regression, runtime, browser, data contract và native native model |
| Build/validation tools | `tools/` | Tạo map, manifests, chuẩn hóa và kiểm định |
| Repository map | `docs/repository-file-map.json` | Inventory và đồ thị tham chiếu toàn repo |
| Data graph | `data/manifests/system-map.json` | Quan hệ bản ghi dữ liệu, không thay thế repository map |

**Kết quả kiểm tra đường dẫn tại snapshot này:**
- 395 file được Git theo dõi, 28 thư mục.
- Repository map chứa đủ 395 file; không thiếu file và không có mục file đã bị xóa.
- 830 cạnh tham chiếu tĩnh; 0 tham chiếu nội bộ chưa phân giải; 2 tham chiếu tùy chọn được ghi nhận riêng.
- Toàn bộ 395 file có metadata `mocFootprint`; đây là dấu chân kiến trúc, không phải yêu cầu mọi file phải import hoặc thực thi Mộc.
- Validate Data và GitHub Pages deployment đều thành công trên commit snapshot nêu trên.

**Quy tắc cập nhật đường dẫn:** không tự đổi tên file dữ liệu hoặc ID. Khi thêm, xóa hay di chuyển file, cập nhật tất cả import, HTML/CSS assets, JSON path literals, workflow/CLI, README và tài liệu liên quan; sau đó chạy `python tools/build_repository_map.py --check --strict`, kiểm tra data map và chạy các workflow CI. Repository map phải được sinh lại từ cây Git, không chỉnh tay. Các đường dẫn động ghép lúc chạy vẫn cần regression test riêng vì static scanner không thể chứng minh chúng.

Các đường dẫn chi tiết, SHA-256, kích thước, phân loại và tham chiếu được tra cứu trong [repository file map](docs/repository-file-map.json); hướng dẫn kiểm tra nằm tại [repository map guide](docs/repository-map-guide.md). Phiên bản ứng dụng là `VERSION` (`0.0.0`); phiên bản manifest dữ liệu có chu kỳ riêng và không được tự động đồng nhất với phiên bản ứng dụng.
