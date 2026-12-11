# Mộc — Native JavaScript Runtime

Mộc được triển khai bằng các module JavaScript nội bộ, không dùng mô hình trọng số, runtime suy luận bên thứ ba, API AI hoặc máy chủ suy luận.

## Request flow

main.js / ask-dao.js → MocAI → SmartInputParser / InputUnderstanding → MocCapabilityRegistry / Search / DataHub / Native RAG → OutputAI và Router adapter

- MocAI là AI trưởng và giữ quyền điều phối request duy nhất; MasterAI và AIDispatcher là bí danh tương thích của cùng object.
- Mộc sở hữu 11 capability và điều phối bảy nhóm AI chuyên môn có Master riêng. AI Suy luận dùng local model adapter chỉ do Mộc quản lý; AI Game bọc engine trò chơi văn học hiện có; AI Ngôn ngữ đang giới hạn do chưa có bộ máy dịch đã kiểm chứng.
- DataHub là nguồn dữ liệu nội bộ của nhánh RAG.
- NativeMocCore phân tích câu hỏi, chuẩn hóa bằng chứng, sắp xếp bản ghi, tổng hợp câu trả lời theo trường dữ liệu và kiểm tra ID trích dẫn.
- Năng lực phân tích tổng hợp tự gọi phần cấu trúc, Khúc Tán Thưởng và Lời Gợi Mở trong cùng một lượt; pipeline Mộc không gọi lặp các năng lực này.
- Khi không có căn cứ phù hợp, Mộc trả về trạng thái thiếu dữ liệu; không chuyển sang một bộ điều phối độc lập khác.

## Internal processing stages

1. LanguageEngine: chuẩn hóa tiếng Việt và nhận diện dạng yêu cầu ở mức quy tắc.
2. EvidenceEngine: nhận bản ghi từ DataHub, loại bản ghi lỗi/trùng và sắp xếp theo mức khớp từ khóa.
3. ReasoningEngine: kiểm tra có bằng chứng hay không và nhận diện giới hạn thông tin.
4. SynthesisEngine: tạo câu trả lời từ metadata, mô tả, nội dung, thể loại và các trường đã lưu.
5. VerificationEngine: mọi ID trích dẫn phải thuộc tập bản ghi thực tế được truy xuất.

Đây là hệ xử lý xác định dựa trên dữ liệu và quy tắc. Nó không có khả năng suy luận mở rộng như một LLM ở mọi câu hỏi; khi dữ liệu hoặc quy tắc chưa bao phủ yêu cầu, kết quả phải nêu rõ giới hạn thay vì tạo thông tin mới.

## Runtime and offline behavior

- Không tạo Web Worker để suy luận.
- Không tải Wllama, runtime mô hình WebAssembly hoặc file GGUF.
- Không tải trọng số từ Hugging Face và không dùng URL suy luận từ xa.
- Các module xử lý được tải như JavaScript của website; DataHub vẫn cần dữ liệu tại chỗ/cache hoặc quyền truy xuất tệp dữ liệu cần thiết.
- Hiệu năng phụ thuộc số bản ghi và thiết bị; mục tiêu dưới một giây phải được xác nhận bằng benchmark trên trình duyệt thực tế.

## Public interfaces

NativeMocCore.answer(question, records) trả về answer, detail, source, meta, evidenceIds và engine.

RagEngine.ask(question, callbacks) giữ giao diện bất đồng bộ cho Mộc. Callback onToken, nếu được truyền, nhận toàn bộ câu trả lời sau khi tổng hợp thay vì luồng token từ mô hình.


## Mộc là cổng của website

- `main.js` kết nối Router bằng adapter `MocAI.connectWorkspace()`; Mộc không import Router ngược nên không tạo vòng phụ thuộc.
- Điều hướng view, điều hướng bản ghi và hủy tìm kiếm điều hướng đều đi qua `MocAI.invokeCapability()` / `invokeCapabilitySync()` dưới namespace `system:ui-router`; API `MocAI.switchView()` và `MocAI.navigateToRecord()` vẫn giữ vai trò facade.
- Tải nội dung chi tiết, chuẩn bị chỉ mục tìm kiếm và truy vấn catalog có cổng Mộc tương ứng.
- VDSearchEngine là bộ xếp hạng duy nhất. DataHub chỉ hydrate kết quả từ index, không chạy thuật toán search thứ hai.

## Model adapter riêng cho Ngọc Thanh

`MocAI.attachLocalModelRuntime()` là cổng gắn một runtime local có `kind: "local"`, `product: "ngoc-thanh"`, `modelId` và `infer()`. Mộc duy nhất có quyền gọi adapter. Mặc định không có adapter, vì vậy hệ thống không giả định model đã được cài đặt. OM-0 vẫn là prototype độc lập, không phải runtime website.


## Passive background lifecycle

`MocAI.startBackgroundSupport()` is the single Mộc-owned browser lifecycle monitor. It observes online/offline, visibility, pagehide and pageshow events, exposes a read-only status snapshot, and supports explicit listener cleanup. It performs no continuous inference and does not claim to remain active after the browser suspends or closes the page. This keeps background support compatible with static GitHub Pages and browser lifecycle constraints.


### Request-scoped service adapters

Mỗi lần Mộc gọi một capability có context, gateway gắn `context.mocServices` với adapter theo Request Context hiện tại. Adapter cung cấp DataHub, Search và Memory; mọi thao tác được chuyển tiếp bằng `invokeCapability()` hoặc `invokeCapabilitySync()` dưới namespace hệ thống. Vì vậy, các capability có thể chuyển khỏi import trực tiếp mà vẫn giữ nguyên chữ ký công khai. Các adapter dùng chung ledger nên một lần đọc trùng service/method/target trong cùng request được chia sẻ Promise hoặc kết quả.


Kiến trúc nhóm AI và Master: [docs/moc-ai-ecosystem.md](../../docs/moc-ai-ecosystem.md).