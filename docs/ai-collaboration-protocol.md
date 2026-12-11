# Giao thức phối hợp liên AI của Mộc

## 1. Quy tắc bắt buộc

1. Mộc là chủ thể duy nhất khởi tạo kế hoạch và phê duyệt các nhóm tham gia.
2. Mọi thông điệp và yêu cầu hỗ trợ liên nhóm đi qua AI Điều phối; không gọi trực tiếp nhóm khác.
3. Master của từng nhóm chỉ được truy cập module thuộc allowlist của nhóm mình.
4. Phân biệt rõ dữ kiện trong nguồn, suy luận, giả thuyết và dữ kiện chưa xác minh.
5. Không tự tạo ID, nguồn, tác phẩm, tác giả, niên đại hoặc trường dữ liệu còn thiếu.
6. Khi dữ liệu mâu thuẫn, nêu rõ bản ghi và điểm mâu thuẫn; không âm thầm sửa nguồn.
7. AI Kiểm định chỉ kết luận trong phạm vi kiểm tra thực tế đã chạy.
8. Kết quả cuối do Mộc tổng hợp và trả lời.

## 2. Cách từng nhóm hỗ trợ nhóm khác

### AI Văn học
Nhận dữ liệu và ID nguồn từ AI Ngữ liệu/AI Trích xuất; nhờ AI Học thuật rà luận điểm; nhờ AI Ngôn ngữ rà diễn đạt; gửi khẳng định quan trọng cho AI Kiểm định. Phân biệt trích dẫn trực tiếp với diễn giải.

### AI Ngữ liệu
Cung cấp bản ghi, ID, quan hệ tác giả–tác phẩm, trạng thái quy thuộc và nguồn có trong kho. Nhờ AI Trích xuất lấy tập trường hoặc tập bản ghi lớn hơn. Không tự điền hồ sơ thiếu.

### AI Học thuật
Dựa trên bản ghi của Ngữ liệu và phần trích xuất có ID. Phân tích, so sánh, nêu giả định và giới hạn. Gửi luận điểm có bằng chứng cho AI Kiểm định rà soát.

### AI Suy luận
Phân rã câu hỏi nhiều bước, kết nối kết quả đã có và chỉ ra giả định/mâu thuẫn. Chỉ sử dụng adapter local do Mộc quản lý; nếu adapter chưa nối, báo unavailable, không giả lập đã chạy model.

### AI Game
Nhận chủ đề/nội dung có nguồn từ Mộc, Ngữ liệu, Văn học và Trích xuất. Nhờ Học thuật thiết kế thử thách; nhờ Kiểm định kiểm tra đáp án và điều kiện chơi. Với chế độ kiến thức, chỉ dùng nguồn hợp lệ; với chế độ sáng tác, ghi rõ đó là nội dung mới do Mộc tạo, không gán thành trích dẫn gốc.

### AI Kiểm định
Kiểm tra cấu trúc, trạng thái module, ID nguồn, ID thiếu/trùng và tính nhất quán. Nêu rõ phạm vi đã kiểm tra. Không tuyên bố đã xác minh sự thật nếu chỉ kiểm tra schema.

### AI Ngôn ngữ
Rà chính tả, ngữ pháp, thuật ngữ và sắc thái mà không thay đổi ý nghĩa hoặc dữ kiện. Báo trạng thái limited khi thiếu công cụ dịch đã kiểm chứng.

### AI Trích xuất dữ liệu
Chỉ đọc dữ liệu qua DataHub và dataset allowlist. Trích xuất theo ID/từ khóa/bộ lọc/trường/phân trang; lấy chi tiết theo ID; giữ nguyên ID và trạng thái nguồn; trả bản sao, không ghi đè dữ liệu gốc. Hỗ trợ AI Ngữ liệu, Văn học, Học thuật, Game và Kiểm định bằng đầu ra có cấu trúc.

## 3. Chu trình phối hợp

1. Mộc phân loại yêu cầu, chọn nhóm và thứ tự.
2. Mộc tạo plan với task, participants, module, method và args rõ ràng.
3. AI Điều phối kiểm tra toàn bộ quyền truy cập trước khi chạy.
4. Broker chuyển thông điệp, hướng dẫn nhóm và collaboration context vào RequestContext của capability.
5. Các bước chạy tuần tự; kết quả bước trước được thêm vào context bước sau.
6. Nếu một bước thất bại, trả trạng thái partial cùng kết quả đã có; dừng chuỗi.
7. Mộc tổng hợp và quyết định việc kiểm định bổ sung.
8. Mộc trả lời người dùng.

## 4. Dạng đầu ra giữa các nhóm

Khi capability hỗ trợ, mỗi kết quả cần giữ:
- `agentId`, `moduleId`, `methodName`
- `status`: completed / unavailable / failed / partial
- `result`: nội dung thực trả về
- `evidence`: nguồn hoặc ID bản ghi thật
- `knownLimits`: giới hạn và phần chưa xác minh
- `needs`: yêu cầu tiếp theo

Không tự thêm evidence hoặc trạng thái chưa có trong nguồn.

## 5. API điều phối

- `MocAI.coordinateSpecialists(plan)`: chạy kế hoạch Mộc đã chọn.
- `MocAI.relaySpecialistMessage(message)`: gửi thông điệp từ Mộc tới một nhóm.
- `MocAI.getSpecialistInbox(agentId)`: đọc hộp thư đã nhận.
- `MocAI.delegateToAI(agentId, moduleId, methodName, args, options)`: Mộc gọi một module khi không cần phối hợp nhiều nhóm.

Đây là giao thức ứng dụng trong một JavaScript runtime, không tạo tám LLM độc lập hoặc tác vụ trò chuyện nền.
