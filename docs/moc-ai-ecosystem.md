# Mộc — Hệ sinh thái AI chuyên môn

## Quyền hạn và cấu trúc

```text
MỘC — AI TRƯỞNG / ROOT MASTER
├── Master Trường — audit, quản trị và báo cáo
└── AI Điều phối — broker giao tiếp do Mộc sở hữu
    ├── Master Văn học → AI Văn học
    ├── Master Ngữ liệu → AI Ngữ liệu
    ├── Master Học thuật → AI Học thuật
    ├── Master Suy luận → AI Suy luận
    ├── Master Game → AI Game
    ├── Master Kiểm định → AI Kiểm định
    ├── Master Ngôn ngữ → AI Ngôn ngữ
    └── Master Trích xuất → AI Trích xuất dữ liệu
```

AI Điều phối không phải AI trưởng thứ hai và không phải nhóm chuyên môn thứ chín. Nó là bộ phận trung gian nằm dưới quyền Mộc, không có quyền tự đặt mục tiêu, đổi quyền hoặc trả lời người dùng thay Mộc. Mộc là bên duy nhất chọn nhóm, module, phương thức, dữ liệu đầu vào và thứ tự phối hợp.

Master Trường vẫn làm audit, quản trị và báo cáo dưới Mộc; không thay thế AI Điều phối.

## Phạm vi từng nhóm

| Nhóm | Phạm vi |
|---|---|
| AI Văn học | Tra cứu tác phẩm/tác giả, thi pháp, nhân vật, cảm thụ và gợi mở |
| AI Ngữ liệu | Tra cứu dữ liệu, quan hệ tác giả–tác phẩm, nguồn và bối cảnh |
| AI Học thuật | Phân tích, so sánh và lập luận chuyên môn |
| AI Suy luận | Phân rã vấn đề, nối kết kết quả và kiểm tra giả định qua adapter local của Mộc |
| AI Game | Trò chơi kiến thức dựa trên nguồn hợp lệ và chế độ sáng tác có nhãn nội dung mới |
| AI Kiểm định | Kiểm tra cấu trúc đầu ra, registry và liên kết evidence; không tự chứng minh mọi sự kiện |
| AI Ngôn ngữ | Diễn đạt/chuyển ngữ trong phạm vi engine đã xác minh; hiện còn giới hạn |
| AI Trích xuất dữ liệu | Trích xuất bản ghi và trường dữ liệu chỉ đọc qua DataHub |

## Hợp đồng vận hành

1. Yêu cầu người dùng đi vào luồng production hiện có của Mộc.
2. Mộc quyết định xử lý trực tiếp hay lập kế hoạch phối hợp.
3. Capability thuộc nhóm chuyên môn được định tuyến qua Master sở hữu module.
4. Với nhiều nhóm, Mộc gọi `MocAI.coordinateSpecialists(plan)`. AI Điều phối kiểm tra allowlist của toàn bộ kế hoạch trước khi chạy, chuyển nhiệm vụ tuần tự, chuyển kết quả trước vào RequestContext của bước sau và ghi audit.
5. Khi một bước thất bại, broker trả trạng thái `partial` và dừng; không tuyên bố hoàn tất.
6. Mộc nhận kết quả, có thể yêu cầu AI Kiểm định rà soát, rồi tự tổng hợp và trả lời người dùng.

## API công khai

- `MocAI.listSpecialistAIs()`
- `MocAI.getSpecialistAI(agentId)`
- `MocAI.getSpecialistMaster(agentId)`
- `MocAI.getEcosystemStatus()`
- `MocAI.coordinateSpecialists(plan)`
- `MocAI.relaySpecialistMessage(message)`
- `MocAI.getSpecialistInbox(agentId)`
- `MocAI.dataExtraction.*`
- `MocAI.games.*`

## Giới hạn vận hành

Đây là tám nhóm năng lực và Master trong cùng JavaScript runtime, không phải tám mô hình ngôn ngữ độc lập hay các tiến trình có thể tự trò chuyện nền. Broker chuyển thông điệp và collaboration context vào RequestContext của capability; nó không tự tạo ra năng lực hiểu/ngôn ngữ mới.

- AI Suy luận báo unavailable khi adapter mô hình cục bộ chưa kết nối.
- AI Ngôn ngữ giữ trạng thái limited khi chưa có engine dịch đã kiểm chứng.
- AI Game là bộ máy trò chơi văn học; chế độ cần dữ liệu không đủ điều kiện có thể không khả dụng.
- AI Kiểm định kiểm tra hợp đồng cấu trúc và evidence IDs; không độc lập xác minh mọi mệnh đề thực tế.
- AI Trích xuất dữ liệu chỉ đọc dataset allowlist qua DataHub, không sửa APP_DATA.
