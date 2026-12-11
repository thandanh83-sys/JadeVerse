# Giao thức phối hợp liên AI của Mộc

## 1. Vị trí và quyền hạn

`AI Điều phối` là bộ phận trung gian do Mộc sở hữu, không phải AI trưởng thứ hai và không phải thành viên thứ chín của các nhóm chuyên môn. Nó không có mô hình, bộ nhớ độc lập, quyền tự chọn mục tiêu hoặc quyền cấp quyền.

Thứ bậc:
```text
MỘC — AI TRƯỞNG / ROOT MASTER
└── AI Điều phối — bộ trung gian giao tiếp và điều phối
    ├── Master Văn học → AI Văn học
    ├── Master Ngữ liệu → AI Ngữ liệu
    ├── Master Trích xuất → AI Trích xuất dữ liệu
    ├── Master Học thuật → AI Học thuật
    ├── Master Suy luận → AI Suy luận
    ├── Master Game → AI Game
    ├── Master Kiểm định → AI Kiểm định
    └── Master Ngôn ngữ → AI Ngôn ngữ
```

Mộc quyết định mục tiêu, chọn nhóm tham gia, phê duyệt thứ tự và nhận kết quả cuối. AI Điều phối chỉ chuyển thông điệp, chuyển ngữ cảnh, chạy kế hoạch đã được Mộc chỉ định và ghi nhật ký. Master Trường là bộ phận quản trị/audit riêng, không thay AI Điều phối.

## 2. Quy tắc giao tiếp bắt buộc

1. Không AI chuyên môn nào gọi trực tiếp API hoặc điều khiển AI chuyên môn khác.
2. Mọi yêu cầu hỗ trợ, thông điệp và kết quả liên nhóm phải đi qua AI Điều phối.
3. Mộc là bên duy nhất khởi tạo kế hoạch phối hợp và cấp danh sách nhóm tham gia.
4. Master của mỗi nhóm chỉ phân công module bên trong nhóm mình, không tự tạo nhánh công việc liên nhóm.
5. AI nhận nhiệm vụ chỉ xử lý trong phạm vi module và phương thức được cấp quyền.
6. AI phải phân biệt dữ kiện, suy luận, giả thuyết và phần chưa xác minh.
7. Không được tự bịa dữ liệu còn thiếu; phải trả trạng thái thiếu dữ liệu hoặc yêu cầu Mộc chuyển tới nhóm có chuyên môn phù hợp.
8. Khi phát hiện mâu thuẫn, AI báo rõ nguồn và điểm mâu thuẫn, không tự sửa dữ kiện nguồn.
9. AI Kiểm định kiểm tra cấu trúc, nguồn dẫn và tính nhất quán; không được tuyên bố đã chứng minh sự thật nếu chỉ kiểm tra schema.
10. Mộc là bên tổng hợp, quyết định kết quả cuối và trả lời người dùng.

## 3. Năng lực phối hợp theo từng nhóm

### AI Văn học
- Nhận dữ liệu tác phẩm/tác giả từ AI Ngữ liệu trước khi kết luận về dữ kiện thư mục.
- Nhờ AI Học thuật kiểm tra cấu trúc lập luận, so sánh hoặc cách diễn giải.
- Nhờ AI Ngôn ngữ rà soát ngữ pháp, sắc thái và thuật ngữ khi cần.
- Nhờ AI Kiểm định rà soát các khẳng định quan trọng và nguồn dẫn.
- Trả lại phân tích văn học, tách dẫn chứng trực tiếp khỏi diễn giải.

### AI Ngữ liệu
- Cung cấp ID, tên chuẩn, tác giả, thể loại, niên đại và nguồn có trong kho.
- Trả nguồn gốc và trạng thái xác minh cùng dữ liệu.
- Báo thiếu bản ghi thay vì tự điền thông tin.
- Tiếp nhận yêu cầu truy vấn cụ thể từ Văn học, Học thuật và Kiểm định.
- Phối hợp với AI Trích xuất dữ liệu khi cần chọn tập bản ghi, lấy một số trường hoặc phân trang kết quả.

### AI Trích xuất dữ liệu
- Chỉ đọc dữ liệu đang được DataHub cung cấp; không tự đọc tệp tùy ý hoặc vượt qua cửa ngõ dữ liệu.
- Trích xuất theo dataset được cho phép, ID, từ khóa, bộ lọc, trường và phân trang; lấy nội dung chi tiết theo ID thông qua DataHub khi cần.
- Giữ nguyên ID, giá trị nguồn và trạng thái dữ liệu; không tự điền trường còn thiếu.
- Kiểm tra cấu trúc, ID bị thiếu và ID trùng; báo rõ các chỉ số có vấn đề.
- Không sửa, ghi đè hoặc xóa dữ liệu gốc; kết quả trích xuất là bản sao chỉ đọc để Mộc và nhóm khác sử dụng.

### AI Học thuật
- Nhận dữ liệu nền từ Ngữ liệu và câu hỏi chuyên môn từ Văn học.
- Phân tích, so sánh, kiểm tra logic và nêu giới hạn của lập luận.
- Không biến giả thuyết thành sự kiện.
- Trả các luận điểm kèm căn cứ để Kiểm định rà soát.

### AI Suy luận
- Hỗ trợ phân rã vấn đề, nối kết dữ liệu, phát hiện giả định và kiểm tra nhất quán.
- Chỉ dùng model adapter được Mộc gắn và quản lý.
- Nếu runtime không kết nối, báo unavailable; không giả lập việc đã suy luận bằng mô hình.
- Không có quyền tự cấp thêm công cụ hoặc tự mở rộng quyền.

### AI Game
- Nhận mục tiêu học tập và nội dung đã xác minh từ Mộc/Ngữ liệu/Văn học.
- Nhờ Học thuật thiết kế thử thách có lập luận; nhờ Ngôn ngữ rà soát câu chữ.
- Nhờ Kiểm định kiểm tra đáp án và điều kiện thắng.
- Không biến thông tin chưa xác minh thành đáp án đúng.

### AI Kiểm định
- Kiểm tra định dạng, bằng chứng, tính nhất quán, quyền truy cập và trạng thái module.
- Chỉ kết luận trong phạm vi kiểm tra thực tế đã chạy.
- Nêu rõ lỗi, mức độ, dữ kiện thiếu và nhóm cần xử lý.
- Không thay thế đánh giá chuyên môn của nhóm sở hữu dữ liệu.

### AI Ngôn ngữ
- Rà soát ngữ pháp, chính tả, cách diễn đạt và thuật ngữ trong phạm vi công cụ sẵn có.
- Nhận bản nháp từ nhóm chuyên môn, giữ nguyên ý nghĩa và dữ kiện.
- Báo rõ khi module dịch đang giới hạn hoặc thiếu engine; không tuyên bố đã dịch bằng engine không tồn tại.

## 4. Chu trình phối hợp chuẩn

1. Mộc phân loại yêu cầu và xác định có cần nhiều AI hay không.
2. Mộc tạo kế hoạch gồm mục tiêu, nhóm tham gia, module/phương thức được phép, thứ tự và dữ liệu đầu vào.
3. AI Điều phối kiểm tra toàn bộ kế hoạch trước khi chạy; nếu một bước sai quyền, từ chối toàn bộ kế hoạch trước khi thực thi.
4. AI Điều phối gửi cùng mục tiêu và phần ngữ cảnh phù hợp đến từng nhóm.
5. Các nhóm xử lý tuần tự; kết quả bước trước được đưa vào collaboration context của bước sau.
6. Nếu một bước lỗi, quy trình dừng và trả trạng thái partial cùng kết quả đã có; không giả vờ hoàn tất.
7. Mộc nhận kết quả, yêu cầu Kiểm định rà soát khi cần, xử lý bất đồng và tổng hợp.
8. Mộc trả lời người dùng. AI Điều phối không tự gửi câu trả lời cuối thay Mộc.

## 5. Hợp đồng dữ liệu giữa các AI

Mỗi kết quả phối hợp nên có:
- `agentId`, `moduleId`, `methodName`
- `status`: completed / unavailable / failed / partial
- `result`: nội dung thực tế trả về
- `evidence`: nguồn hoặc ID bản ghi nếu module hỗ trợ
- `knownLimits`: giới hạn và phần chưa xác minh
- `needs`: yêu cầu tiếp theo nếu cần nhóm khác hỗ trợ

Không được tự tạo trường evidence hoặc nguồn giả. Nếu module hiện tại chưa hỗ trợ trường nào, ghi rõ là chưa có thay vì dựng dữ liệu.

## 6. API và ranh giới runtime

- `MocAI.aiCoordinator`: danh tính và API của broker do Mộc sở hữu.
- `MocAI.coordinateSpecialists(plan)`: Mộc khởi chạy kế hoạch phối hợp tuần tự.
- `MocAI.relaySpecialistMessage(message)`: Mộc chuyển thông điệp tới một nhóm.
- `MocAI.getSpecialistInbox(agentId)`: Mộc xem thông điệp đã chuyển tới nhóm.
- `MocAI.dataExtraction`: API do Mộc công khai để xem dataset, trích xuất danh mục, lấy chi tiết theo ID và kiểm tra bản ghi.
- `MocAI.delegateToAI(...)`: Mộc gọi trực tiếp một module khi không cần phối hợp nhiều nhóm.

Đây là cơ chế điều phối ứng dụng trong cùng JavaScript runtime. Nó cung cấp luồng thông điệp và ngữ cảnh cho các module hiện có; không tự tạo ra tám mô hình ngôn ngữ độc lập, không khiến các AI tự trò chuyện nền và không thay thế việc triển khai model/capability còn thiếu.
