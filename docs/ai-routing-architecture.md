# Ngọc Thanh — Kiến trúc điều phối, RAG và Mộc Core

## Luồng request production

ask-dao.js → MocAI.processQuery() → MocAI.dispatch() → SmartInputParser / InputUnderstanding

Mộc là bộ điều phối production duy nhất. MasterAI và AIDispatcher chỉ là bí danh tương thích trỏ tới cùng một object; chúng không có logic điều phối riêng. Mọi yêu cầu từ UI và API đi qua cùng một tuyến: hiểu đầu vào, giải quyết ngữ cảnh MemoryEngine, gọi năng lực đã đăng ký trong MocCapabilityRegistry hoặc Native RAG khi phù hợp. RAG truy xuất qua DataHub và chỉ chấp nhận kết quả được NativeMocCore kiểm chứng ID nguồn. Không còn bộ định tuyến ba tầng/cache độc lập trong Hybrid.

## Native Mộc Core

Website không dùng mô hình Qwen, Wllama, Web Worker suy luận, GGUF, tải mô hình từ Hugging Face hoặc hosted inference API.

- js/runtime/rag-engine.js: truy xuất bản ghi từ DataHub và quản lý tiến trình RAG.
- js/runtime/moc-core.js: xử lý câu hỏi, chuẩn hóa và chọn bằng chứng, suy luận theo quy tắc, tổng hợp văn bản có căn cứ, kiểm tra citation ID.
- js/network/data-hub.js: nguồn metadata, hồ sơ chi tiết và quan hệ dữ liệu.
- js/ai/moc-master.js: bộ điều phối production duy nhất, nối input, MemoryEngine, capability, pipeline phân tích và Native RAG.
- js/main.js: gọi API của Mộc cho phân tích thơ/tác phẩm và luồng chiêm nghiệm; không tự điều phối năng lực.
- js/ai/capabilities/: 11 năng lực chuyên môn là implementation chuẩn, thuộc quyền điều phối của Mộc; metadata được đăng ký qua một registry duy nhất.
- js/ai/capabilities/semantics.js: bộ chuẩn hóa, ngữ cảnh và quy thuộc dùng chung, không phải một năng lực độc lập.
- js/ai/moc-master.js: bộ điều phối duy nhất; MasterAI và AIDispatcher chỉ là tên export tương thích của cùng object Mộc.
- js/ai/moc-hybrid.js: adapter tương thích cũ, chỉ forward request sang MocAI.dispatch(), không còn cache hay router ba tầng.

Mộc Core chỉ trình bày trường thực sự có trong bản ghi. Trạng thái quy thuộc tác giả và trạng thái kiểm chứng được giữ lại. Mỗi phần thông tin được dẫn bằng ID của bản ghi đã truy xuất. Nếu không có bằng chứng, Mộc trả trạng thái thiếu dữ liệu; không tự dựng câu trả lời hoặc chuyển sang một bộ điều phối thứ hai.

## Năng lực và giới hạn

Native Mộc là hệ thống xác định bằng JavaScript: chuẩn hóa tiếng Việt, phân loại yêu cầu theo quy tắc, xếp hạng từ khóa, liên kết metadata, tổng hợp trường dữ liệu và kiểm tra nguồn. Đây không phải LLM và không có khả năng hiểu hoặc sáng tác tự do tương đương mô hình ngôn ngữ. Những yêu cầu vượt quá dữ liệu và quy tắc hiện có phải được báo thiếu căn cứ.

Mục tiêu độ trễ dưới một giây là chỉ tiêu benchmark, không phải cam kết hiệu năng đã được xác nhận. Cần đo trên nhiều thiết bị, trình duyệt và kích thước truy vấn.

## Bộ nhớ hội thoại

Mộc lưu turn và phân giải follow-up bằng MemoryEngine cùng EntityExtractor. Context hội thoại chỉ được dùng làm gợi ý truy xuất; nó không thay thế bằng chứng từ DataHub.

## Bảo mật và hiển thị

- Nội dung nguồn được làm sạch HTML trước khi tổng hợp.
- Citation ID chỉ được chấp nhận nếu tồn tại trong tập bản ghi truy xuất.
- Output cuối vẫn đi qua OutputAI và các lớp kiểm tra/escape hiện có.
- Không biến văn bản trong bản ghi thành chỉ thị thực thi.

## Kiểm thử và phiên bản

Kiểm thử JavaScript dùng node:test và node:assert có sẵn trong Node.js 22. Service Worker cache version phải được tăng khi thay đổi tài nguyên runtime được cache.


- Local conversation memory is bounded and can be cleared explicitly from Settings through `MocAI.clearConversationMemory()`; the action removes only the conversation-memory key.
- Native CLI memory is a separate JSON store (`~/.jadeverse/memory.json` or `MOC_MEMORY_PATH`) and can be cleared without starting the worker via `node moc/native/om0/assistant.mjs --clear-memory`; browser and native memory clears are independent.


## Quy tắc thực thi năng lực — không phân tích trùng

- Mộc là bộ điều phối duy nhất; registry canonical là `MocCapabilityRegistry` trong `js/ai/capabilities/index.js`.
- Các ID như `analysis`, `literature`, `poetics`, `knowledge`, `history`, `character`, `comparison`, `translation`, `fortune`, `khuc-tan-thuong` và `goi-mo` là các năng lực nội tại của Mộc; không có Agent độc lập hoặc registry thứ hai.
- Tuyến phân tích đa chiều gọi `analysis.analyze()` một lần. Implementation của năng lực `analysis` đã tổng hợp cấu trúc, Khúc Tán Thưởng và Lời Gợi Mở; Mộc không gọi lại hai năng lực con ở cùng pipeline.
- `poetics.extractSymbols()` và `knowledge.findRelated()` chỉ được gọi như năng lực bổ trợ khi cần thêm thông tin khác biệt, không thay thế hay chạy lại phân tích.
- Registry và module triển khai dùng tên `*Capability`; không duy trì namespace Agent hoặc lớp điều phối Agent riêng.
- `MemoryEngine`, `InputUnderstanding`, `SmartInputParser`, `OutputAI`, `RagEngine`, `NativeMocCore` là các engine/hạ tầng phục vụ năng lực và luồng của Mộc, không phải một AI/Agent thứ hai.


## Mộc là lớp trí tuệ xuyên suốt Ngọc Thanh

Mộc không chỉ là một module hỏi đáp. Mộc là chủ thể điều phối duy nhất cho các tương tác của website và là nơi các năng lực được hợp nhất. Các mô-đun nền tảng không tự trở thành một Mộc thứ hai:
- Search cung cấp một thuật toán xếp hạng thống nhất; DataHub hydrate metadata, detail và relationship.
- Router được nối vào Mộc bằng adapter do `main.js` tiêm vào `MocAI.connectWorkspace()`. Mộc quyết định điều hướng; Router thực thi DOM/view transition.
- `main.js` chỉ bootstrap ứng dụng và nối adapter. Phân tích, truy xuất hồ sơ, xây chỉ mục tìm kiếm và điều hướng đều đi qua API của Mộc.
- Mọi file được đánh dấu bằng `mocFootprint` trong `docs/repository-file-map.json`; dấu chân xác định owner/role/relation/runtime, không ép tài nguyên tĩnh phải import Mộc.

### Cổng mô hình riêng cho Ngọc Thanh

Mộc có hợp đồng `attachLocalModelRuntime()` / `invokeLocalModel()` để quản lý một runtime mô hình cục bộ dành riêng cho sản phẩm Ngọc Thanh. Adapter phải khai báo `kind: local`, `product: ngoc-thanh`, `modelId` và hàm `infer`. Mộc là nơi duy nhất gọi adapter này; kết quả vẫn phải đi qua các lớp căn cứ và kiểm chứng của Mộc. Không chấp nhận hosted inference endpoint trong hợp đồng này.

**Trạng thái hiện tại:** native CLI tại `moc/native/om0/` gắn adapter qua `MocAI.attachLocalModelRuntime()`; lượt sinh văn bản đi qua `MocAI.invokeLocalModel()` trước khi gọi worker Python/PyTorch cục bộ. PWA trên GitHub Pages vẫn dùng Native JavaScript Core và RAG, không tự khởi chạy tiến trình Node.js/Python trên máy người dùng. Chưa có checkpoint đã huấn luyện và đánh giá độc lập được xác nhận, vì vậy native model chưa được coi là sẵn sàng suy luận.

### Chống thực thi năng lực trùng

- Mộc giữ một registry năng lực chuẩn và một bộ tìm kiếm xếp hạng.
- DataHub chỉ lấy hồ sơ theo ID do Search trả về; không chấm xếp hạng lần hai.
- Pipeline phân tích tổng hợp gọi một lần `analysis.analyze()`; không gọi lại Khúc Tán Thưởng/Lời Gợi Mở ở cùng pipeline.
- Router, Search, DataHub và UI không tạo bộ điều phối độc lập bên cạnh Mộc.


## Mộc vận hành nền trong trình duyệt

`MocAI.startBackgroundSupport()` theo dõi các sự kiện vòng đời sẵn có của trình duyệt: online/offline, visibilitychange, pagehide và pageshow. Trạng thái có thể đọc qua `MocAI.getBackgroundSupportStatus()`; listener có thể được tháo qua `MocAI.stopBackgroundSupport()`.

Đây là giám sát nền thụ động do Mộc sở hữu, không phải một tiến trình luôn chạy. Khi trang bị ẩn hoặc đóng, trình duyệt có thể tạm dừng JavaScript; GitHub Pages không cung cấp tiến trình server thường trực. Mộc không chạy suy luận liên tục khi người dùng không tương tác, và Service Worker chỉ đảm nhiệm các khả năng cache/offline được trình duyệt cho phép. `main.js` khởi động cơ chế này và đăng ký nó vào vòng đời module của Mộc để health-check cùng các dịch vụ khác.


## Cổng thực thi thống nhất của Mộc

Mọi năng lực chuyên môn và dịch vụ hệ thống được Mộc gọi qua `MocAI.invokeCapability()`. Năng lực chuyên môn được kiểm soát bằng `MocCapabilityRegistry`; dịch vụ hệ thống được kiểm soát bằng danh sách method cho phép trong đăng ký vòng đời. Hai loại đều dùng chung `RequestContext` và `capabilityLedger`, chia sẻ Promise đang chạy theo khóa năng lực–method–đối tượng trong một lượt yêu cầu.

Các dịch vụ hệ thống hiện được đưa qua cổng chung trong tuyến production gồm DataHub, Search, Memory, RAG và Output. Registry vòng đời chỉ khởi tạo, kiểm tra sức khỏe và quản lý dependency; nó không được quyền lập kế hoạch hoặc điều phối yêu cầu. API công khai cũ tiếp tục được giữ để tương thích.


## Kiểm kê cổng gọi và dịch vụ

`MocAI.getArchitectureStatus()` công bố số năng lực chuyên môn, số dịch vụ hệ thống có method được allowlist và tổng số method được phép gọi. `MocAI.getSystemStatus()` hiển thị allowlist theo từng module để có thể kiểm tra quyền gọi và dấu vết vận hành mà không trao quyền điều phối cho module con.


### Request-scoped service adapters

Mỗi lần Mộc gọi một capability có context, gateway gắn `context.mocServices` với adapter theo Request Context hiện tại. Adapter cung cấp DataHub, Search và Memory; mọi thao tác được chuyển tiếp bằng `invokeCapability()` hoặc `invokeCapabilitySync()` dưới namespace hệ thống. Vì vậy, các capability có thể chuyển khỏi import trực tiếp mà vẫn giữ nguyên chữ ký công khai. Các adapter dùng chung ledger nên một lần đọc trùng service/method/target trong cùng request được chia sẻ Promise hoặc kết quả.


### Capability data access migration

Knowledge, History, Comparison, Character and Literature now prefer the request-scoped `context.mocServices.dataHub` adapter. Literature also routes search-index queries through the request-scoped Search adapter. `resolveAndFetch()` accepts an optional injected DataHub while preserving its original one-argument compatibility contract. Legacy direct imports remain fallback paths for isolated consumers that do not run under Mộc.


### Hợp nhất nhận thức đầu vào

`moc-input` được đăng ký như dịch vụ hệ thống có allowlist `parse` / `analyze`. API facade, dispatch và UI query đều gọi dịch vụ qua cổng Mộc. InputUnderstanding và EntityExtractor nhận adapter Memory/DataHub trong Request Context; fallback cũ chỉ được dùng khi module chạy độc lập ngoài luồng Mộc.


### Diagnostics và hội thoại

Các phép kiểm tra dữ liệu trong `audit.js` dùng facade DataHub của Mộc; việc render kết quả chẩn đoán gọi `system:moc-output`. OutputAI chuyển adapter Memory theo Request Context tới DialogueEngine để truy xuất ngữ cảnh hội thoại mà không tạo một tuyến điều phối thứ hai.


### Parser chẩn đoán tương thích

`InputAI` không tham gia định tuyến production; nó được giữ cho audit và consumer cũ. Khi được gọi, parser này lấy Memory/DataHub adapter từ `MocAI.getRequestServices()` theo Request Context, không sở hữu registry hoặc quyền điều phối riêng.


## Hệ sinh thái AI chuyên môn và phối hợp

Mộc là root duy nhất. Tám nhóm chuyên môn (Văn học, Ngữ liệu, Học thuật, Suy luận, Game, Kiểm định, Ngôn ngữ và Trích xuất dữ liệu) có Master và allowlist riêng. AI Điều phối chuyển thông điệp và ngữ cảnh giữa các nhóm theo kế hoạch do Mộc chọn; các nhóm chuyên môn không tự gọi hoặc điều khiển nhóm khác. Xem [moc-ai-ecosystem.md](moc-ai-ecosystem.md) và [ai-collaboration-protocol.md](ai-collaboration-protocol.md).

AI Trích xuất dữ liệu chỉ đọc qua DataHub. AI Game được giao diện Văn Trí sử dụng qua `MocAI.games`. Đây là ranh giới năng lực trong cùng JavaScript runtime, không phải tám LLM độc lập hay các tiến trình tự trò chuyện nền.
