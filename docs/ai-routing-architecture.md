# Văn Hiến — Kiến trúc điều phối, RAG và Mộc Core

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
- js/ai/capabilities/: 11 năng lực chuyên môn là implementation chuẩn, thuộc quyền điều phối của Mộc.
- js/ai/agents/: facade/re-export tương thích cũ (AgentMap, AgentRegistry và tên symbol lịch sử); không đại diện cho các thực thể tự vận hành và không phải một tầng điều phối production.
- js/ai/master.js: facade tương thích; MasterAI và AIDispatcher là alias cùng object Mộc.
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
- Native CLI memory is a separate JSON store (`~/.van-hien/memory.json` or `VAN_HIEN_MEMORY_PATH`) and can be cleared without starting the worker via `node experiments/om0/assistant.mjs --clear-memory`; browser and native memory clears are independent.


## Quy tắc thực thi năng lực — không phân tích trùng

- Mộc là bộ điều phối duy nhất; registry canonical là `MocCapabilityRegistry` trong `js/ai/capabilities/index.js`.
- Các ID như `analysis`, `literature`, `poetics`, `knowledge`, `history`, `character`, `comparison`, `translation`, `fortune`, `khuc-tan-thuong` và `goi-mo` là các năng lực của Mộc, không phải Agent độc lập hoặc mô hình AI riêng.
- Tuyến phân tích đa chiều gọi `analysis.analyze()` một lần. Implementation của năng lực `analysis` đã tổng hợp cấu trúc, Khúc Tán Thưởng và Lời Gợi Mở; Mộc không gọi lại hai năng lực con ở cùng pipeline.
- `poetics.extractSymbols()` và `knowledge.findRelated()` chỉ được gọi như năng lực bổ trợ khi cần thêm thông tin khác biệt, không thay thế hay chạy lại phân tích.
- `js/ai/agents/` và các tên `*Agent`/AgentRegistry còn lại chỉ được giữ như tương thích nguồn/API cũ trong quá trình chuyển đổi; không được mô hình hóa thành các actor có bộ nhớ, quyền điều phối hoặc mô hình riêng.
- `MemoryEngine`, `InputUnderstanding`, `SmartInputParser`, `OutputAI`, `RagEngine`, `NativeMocCore` là các engine/hạ tầng phục vụ năng lực và luồng của Mộc, không phải một AI/Agent thứ hai.
