# Văn Hiến — AI Runtime Architecture

Văn Hiến là sản phẩm; Mộc là hệ thống xử lý ngôn ngữ và tri thức nội bộ của website.

## Public website — GitHub Pages

Runtime production của website hiện dùng Native JavaScript Mộc Core:

- `js/runtime/moc-core.js`: Language, Evidence, Reasoning, Synthesis và Verification Engine dựa trên quy tắc/dữ liệu nội bộ.
- `js/runtime/rag-engine.js`: truy xuất DataHub và chuyển bản ghi cho Native Mộc Core.
- `js/ai/moc-master.js`: MocAI là bộ điều phối production duy nhất, nối input, Memory, capability, Agent, catalogue search và Native RAG.
- `js/ai/master.js`: facade tương thích; MasterAI và AIDispatcher là bí danh của cùng object MocAI.
- Không dùng Wllama, Qwen GGUF, model weights, hosted inference API hoặc Web Worker suy luận.
- Không cần tải trọng số mô hình và không cần huấn luyện mô hình cho runtime website này.

Native Mộc là hệ thống xác định bằng JavaScript, không phải LLM. Chất lượng xử lý phụ thuộc vào độ bao phủ của quy tắc, từ điển, dữ liệu và các Engine. Khi bằng chứng không đủ, hệ thống phải nói rõ giới hạn thay vì tự tạo thông tin. Chi tiết nằm trong [js/runtime/README.md](../js/runtime/README.md).

## OM-0 — experimental local research prototype

Thư mục `runtime/` còn giữ prototype OM-0 chạy riêng bằng Node.js và Python. Đây không phải backend của website và không được gọi từ GitHub Pages.

- Prototype có worker Python, CLI và cấu trúc checkpoint riêng.
- Mã OM-0 hiện chưa phải hệ thống sinh ngôn ngữ đã được xác nhận chất lượng.
- Prototype này không được tự khởi động cùng website và không phải điều kiện để Native Mộc Core hoạt động.
- Không cần huấn luyện hay tạo checkpoint OM-0 để phát triển/triển khai Native Mộc trên website.

Các hướng nghiên cứu OM-0 chỉ được tiếp tục như một nhánh kỹ thuật riêng sau khi có yêu cầu và đánh giá độc lập. Không trộn runtime/checkpoint OM-0 vào đường production của website.

## Runtime boundaries

- GitHub Pages chỉ chạy HTML/CSS/JavaScript và các API trình duyệt.
- MocAI giữ quyền điều phối duy nhất; MasterAI/AIDispatcher chỉ là tên tương thích, không tạo bộ điều phối song song.
- 11 Agent hiện có tiếp tục xử lý năng lực chuyên môn; không tạo Agent mới trong đợt chuyển runtime.
- Không được tuyên bố chất lượng LLM hoặc thời gian phản hồi dưới một giây nếu chưa có bộ đánh giá và benchmark thực tế.
