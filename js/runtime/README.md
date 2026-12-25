# Mộc — Native Runtime, Agentic RAG và Local Model

Mộc là bộ điều phối duy nhất của Ngọc Thanh. Website vẫn có thể chạy bằng Native JavaScript Core và DataHub mà không cần model, API AI bên ngoài hoặc máy chủ suy luận. Native local LLM là adapter tùy chọn chạy trong host cục bộ; không được giả định model đã sẵn sàng nếu chưa có checkpoint hợp lệ.

## Request flow

`main.js / ask-dao.js → MocAI → Input Understanding → bounded Agentic RAG → DataHub / Graph → Evidence Pack → NativeMocCore → optional one-shot local LLM → verification → Memory / Output`

- MocAI giữ quyền điều phối request duy nhất; MasterAI và AIDispatcher là bí danh tương thích của cùng object.
- Agentic RAG là planner nội bộ do Mộc sở hữu, không phải một agent độc lập và không tạo vòng lặp tự trị không giới hạn.
- DataHub là nguồn dữ liệu nội bộ duy nhất của nhánh RAG.
- NativeMocCore tạo câu trả lời nền có cấu trúc và liên kết bằng chứng.
- Local LLM chỉ diễn đạt lại câu trả lời nền từ evidence đã chọn; model không được tự gọi công cụ hoặc tự mở rộng nguồn.
- Khi không có căn cứ phù hợp, Mộc trả về trạng thái thiếu dữ liệu.

## Bounded Agentic RAG

Mỗi request đi qua một kế hoạch có giới hạn:

1. Phân loại mục đích input: tra cứu, tóm tắt, phân tích, so sánh, nguồn/kiểm chứng hoặc bối cảnh lịch sử.
2. Tạo tối đa 3 truy vấn DataHub từ input gốc, truy vấn đã resolve và đối tượng trọng tâm đã định danh.
3. Hydrate metadata và nội dung chi tiết theo ID.
4. Mở rộng graph có điều kiện, tối đa 5 graph seeds và 6 bản ghi liên quan; chỉ dùng quan hệ ID do DataHub cung cấp.
5. Đánh giá độ phủ evidence, số bản ghi duy nhất và việc có tìm thấy đối tượng trọng tâm hay không.
6. Chuyển evidence cho NativeMocCore tổng hợp; không có bằng chứng thì dừng ở fallback thiếu dữ liệu.

Các giới hạn trên nhằm tránh truy xuất tràn lan, lặp truy vấn và làm tăng độ trễ không cần thiết. Agentic RAG không tự tạo thực thể, ID, đường dẫn hoặc quan hệ mới.

## One-shot local generation

- Mộc chỉ gọi `MocAI.invokeLocalModel()` sau khi có câu trả lời nền và evidence.
- Một `RequestContext` chỉ được phép claim **một lần sinh**; retry kiểm chứng không gọi model lần thứ hai.
- Prompt chứa input gốc, intent, đối tượng trọng tâm, câu trả lời nền và evidence JSON đã lọc theo allowlist.
- Native worker công bố context window của checkpoint; Mộc bỏ qua suy luận nếu cửa sổ nhỏ hơn 2.048 byte-token và nén evidence để prompt vừa cửa sổ khi đủ lớn.
- Giới hạn đầu ra theo loại yêu cầu; nhiệt độ mặc định thấp để ưu tiên tính ổn định.
- Kết quả phải giữ nguyên các citation ID có trong câu trả lời nền và vượt qua kiểm tra nhất quán với input. Nếu model lỗi, rỗng, làm mất citation hoặc lệch đối tượng, Mộc giữ câu trả lời nền.
- Không có evidence hoặc không có adapter thì không gọi model.

## Local model boundary

`MocAI.attachLocalModelRuntime()` chỉ chấp nhận adapter có `kind: "local"`, `product: "ngoc-thanh"`, `modelId` và `infer()`. Mộc là chủ thể duy nhất gọi adapter. Không chấp nhận URL suy luận từ xa hoặc API key nhà cung cấp.

OM-0 trong `moc/native/om0/` là kiến trúc Transformer byte-level do dự án tự triển khai, có worker Python/PyTorch qua stdin/stdout. Repository hiện chưa có checkpoint đã huấn luyện và đánh giá độc lập; vì vậy **chưa thể xác nhận OM-0 đang là một LLM đủ năng lực để sinh câu trả lời production**. Không được hiển thị trạng thái model sẵn sàng khi chưa nạp checkpoint hợp lệ.

GitHub Pages không thể tự khởi chạy tiến trình Python/Node.js trên thiết bị người dùng. Website tiếp tục dùng NativeMocCore và RAG; local model chỉ hoạt động trong native host đã được người dùng khởi chạy.

## Public interfaces

- `NativeMocCore.answer(question, records, context)` trả về answer, detail, source, meta, evidenceIds và engine.
- `RagEngine.ask(question, callbacks)` giữ giao diện bất đồng bộ cho Mộc.
- `AgenticRagPlanner.plan(question, context)` tạo kế hoạch truy xuất có giới hạn.
- `AgenticRagPlanner.assess(plan, records)` đánh giá độ phủ evidence.
- `MocAI.attachLocalModelRuntime(adapter)` gắn hoặc tháo local model adapter.
- `MocAI.invokeLocalModel(task, input, options)` là cổng suy luận local duy nhất.

## Mộc là cổng của website

- `main.js` kết nối Router bằng adapter `MocAI.connectWorkspace()`; Mộc không import Router ngược.
- Điều hướng view, điều hướng bản ghi và hủy tìm kiếm đều đi qua `MocAI.invokeCapability()` / `invokeCapabilitySync()` dưới namespace hệ thống.
- Tải nội dung chi tiết, chuẩn bị chỉ mục tìm kiếm và truy vấn catalog có cổng Mộc tương ứng.
- VDSearchEngine là bộ xếp hạng tìm kiếm duy nhất; DataHub hydrate kết quả từ index, không chạy thuật toán search thứ hai.

## Passive background lifecycle

`MocAI.startBackgroundSupport()` là lifecycle monitor duy nhất do Mộc sở hữu. Nó theo dõi online/offline, visibility, pagehide và pageshow; không chạy inference liên tục và không tuyên bố tiếp tục hoạt động sau khi trình duyệt tạm dừng hoặc đóng trang.

## Request-scoped service adapters

Mỗi lần Mộc gọi capability có context, gateway gắn `context.mocServices` với adapter theo Request Context hiện tại. Adapter cung cấp DataHub, Search và Memory; mọi thao tác được chuyển tiếp bằng `invokeCapability()` hoặc `invokeCapabilitySync()` dưới namespace hệ thống. Các adapter dùng chung ledger nên một lần đọc trùng service/method/target trong cùng request được chia sẻ Promise hoặc kết quả.
