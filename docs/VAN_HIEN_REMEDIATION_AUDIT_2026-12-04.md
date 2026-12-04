# Văn Hiến — kiểm toán lỗi và kế hoạch khắc phục

Ngày rà soát: 2026-12-04  
Nhánh: `main`  
Phạm vi: luồng hỏi đáp, định tuyến ý định, tra cứu tác giả/tác phẩm, dữ liệu, runtime cục bộ và CI.

## 1. Kết luận

Đã tìm thấy và sửa một nhóm lỗi trực tiếp gây trả lời sai, đặc biệt là câu hỏi dạng “Nguyễn Du có những tác phẩm gì?”. Tuy nhiên, **không thể xác nhận toàn bộ Văn Hiến đã hết lỗi**: độ phủ dữ liệu tác giả/tác phẩm còn thiếu, runtime OM-0 chưa có checkpoint đã huấn luyện và runtime cục bộ chưa được nối với giao diện PWA.

## 2. Lỗi đã xác nhận và thay đổi đã thực hiện

| Lỗi | Nguyên nhân trong mã | Khắc phục |
|---|---|---|
| Câu hỏi dài bị hiểu thành yêu cầu phân tích | `SmartInputParser` tự nâng mọi câu từ 5 từ hoặc có dấu hỏi thành `analyze` | Bỏ suy luận ý định theo độ dài; câu chưa rõ giữ ở `search` |
| Không chạy chức năng liệt kê tác phẩm theo tác giả | `KnowledgeAgent.listAuthorWorks()` đã tồn tại nhưng parser và `MasterAI.handleFactoid()` không định tuyến đầy đủ đến nó | Thêm intent `list-author-works`, bóc tách tên tác giả và gọi KnowledgeAgent |
| Quan hệ tác giả–tác phẩm dễ hụt khi khác dấu/chuẩn hóa | Graph so sánh tên bằng `toLowerCase()` và không có API truy vấn ngược rõ ràng | Chuẩn hóa qua `normalizeRouteText()`; thêm `DataHub.getWorksByAuthor()` |
| Hồ sơ tác giả có liệt kê tác phẩm nhưng kết quả chỉ đọc danh mục tác phẩm | `listAuthorWorks()` chỉ dựa vào graph của các bản ghi tác phẩm | Hợp nhất tác phẩm liên kết với danh sách tác phẩm có cấu trúc trong hồ sơ; giữ phân biệt nguồn |
| Tìm kiếm mờ có thể chọn tác phẩm không liên quan | `LiteratureAgent.getWorkInfo()` nhận kết quả đầu tiên mà không kiểm tra điểm | Chỉ chấp nhận kết quả có điểm tối thiểu 800 |
| Không tìm thấy dữ liệu thì đề xuất ngẫu nhiên tác phẩm khác | Nhánh fallback của `MasterAI` lấy một tác phẩm ngẫu nhiên | Thay bằng câu trả lời từ chối đoán khi không đủ bằng chứng |
| Tìm kiếm tổng quát vẫn có thể trả kết quả yếu | Fallback của `MasterAI` nhận mọi kết quả tìm kiếm có điểm dương | Yêu cầu điểm tối thiểu 500 trước khi hiển thị kết quả |
| Không có kiểm thử hồi quy cho truy vấn tác giả → tác phẩm | Chưa có test tích hợp luồng parser/DataHub/KnowledgeAgent | Thêm `tests/author-work-routing.test.mjs` và đưa vào CI |
| Workflow chuẩn hóa dữ liệu không hợp lệ | `.github/workflows/normalize-data.yml` chứa mã Python thay vì YAML | Khôi phục workflow YAML; chỉ chạy khi người dùng chủ động dispatch |

## 3. Dữ liệu đã kiểm tra

Tại thời điểm rà soát, hai index chứa:

- 108 bản ghi tác phẩm.
- 80 hồ sơ tác giả.
- 59 tên tác giả xuất hiện trong trường `author` của danh mục tác phẩm.
- 22 hồ sơ tác giả chưa có bản ghi tác phẩm liên kết trong danh mục cấu trúc.
- Có nhãn tác giả tập thể “Dân gian”, không phải hồ sơ tác giả cá nhân.

Hồ sơ Nguyễn Du nêu rõ năm đầu mục sáng tác: *Thanh Hiên thi tập*, *Nam trung tạp ngâm*, *Bắc hành tạp lục*, *Đoạn trường tân thanh* (Truyện Kiều) và *Văn chiêu hồn*. Danh mục tác phẩm chỉ có bản ghi riêng cho Truyện Kiều. Đã đưa năm mục vào trường `works` của hồ sơ, gắn trạng thái `catalogued` hoặc `profile-only` để không đánh đồng tên được nêu trong tiểu sử với bản ghi tác phẩm đầy đủ.

**Phần còn thiếu:** cần biên soạn và xác minh dữ liệu tác phẩm riêng cho các mục `profile-only`, đồng thời rà soát 22 hồ sơ tác giả chưa có quan hệ tác phẩm. Không tự tạo nội dung tác phẩm hoặc gán tác giả nếu nguồn không đủ căn cứ.

Công cụ `tools/validate_data.py` đã được bổ sung cảnh báo về độ phủ quan hệ tác giả → tác phẩm. Cảnh báo không tự động biến thành lỗi chặn deploy vì một số tác giả có thể chưa được nhập tác phẩm.

Lần chạy CI sau khi bổ sung kiểm tra quan hệ ghi nhận **104 cảnh báo dữ liệu tổng cộng**. Các cảnh báo hiện có bao gồm thiếu metadata như `cam_xuc`/`tags`, tệp chi tiết mồ côi không có trong index và độ phủ quan hệ tác giả–tác phẩm. CI vẫn qua vì chưa phát hiện lỗi cấu trúc chặn deploy; điều đó không có nghĩa dữ liệu đã đầy đủ.

## 4. Thành phần OpenMind có thể tái sử dụng

Đã kiểm tra các phần mã thuộc OpenMind:

- `library/agent_systems/local_assistant_loop/`: vòng hội thoại local-first, nhận model/memory từ host, kiểm tra scope và giới hạn đầu vào/đầu ra.
- `library/memory_systems/unified_memory/`: bộ nhớ dạng fact ledger có scope, provenance, retract và supersede; truy xuất hiện tại là lọc trường, không phải semantic/vector search.
- `library/agent_systems/local_knowledge_agent/`: truy xuất tri thức xác định và prototype extractive QA; kiểm tra hash nguồn, căn chỉnh câu trích dẫn, giới hạn corpus và từ chối khi độ phủ từ khóa không đủ.
- `library/governance/`: scope routing, safety invariants và audit log cho capability có tác động.

Các nguyên tắc hữu ích đã được áp dụng vào sửa lỗi tra cứu và cơ chế từ chối đoán. Không sao chép nguyên khối LocalKnowledgeAgent vì nó phụ thuộc vào nhiều module khác; không tạo thêm một mô hình sinh hoặc một “bộ não” thứ hai. Những phần chỉ là registry, prompt catalog hay mã thử nghiệm không được tính là năng lực đang chạy.

## 5. Các vấn đề lớn chưa thể coi là đã giải quyết

### 5.1. OM-0 chưa phải mô hình đã huấn luyện

Tài liệu chính sách trong OpenMind xác nhận mã mô hình có thể khởi tạo trọng số ngẫu nhiên và chưa có checkpoint tổng quát đã huấn luyện, đánh giá. Có mã kiến trúc, trainer và worker không đồng nghĩa đã có một mô hình đủ năng lực để trả lời tốt. Không được nạp checkpoint bên thứ ba rồi đổi nhãn thành OM-0.

### 5.2. Runtime cục bộ chưa nối với luồng PWA

`js/ai/master.js` vẫn điều phối `SmartInputParser`, `AgentMap` và các agent xác định. `runtime/assistant.mjs` là đường chạy riêng. PWA chạy trên GitHub Pages không thể tự khởi chạy tiến trình Node/Python cục bộ. Vì vậy, hiện chưa có bằng chứng giao diện hỏi đáp trên Pages đang dùng OM-0.

Muốn dùng một mô hình local thực sự, cần một host cục bộ đáng tin cậy chạy runtime và một cơ chế giao tiếp local được giới hạn quyền; không thể giải quyết bằng cách import file runtime vào mã trình duyệt.

### 5.3. Dữ liệu tác giả chưa đủ độ phủ

22 hồ sơ chưa có bản ghi tác phẩm cấu trúc; danh mục cũng còn nhãn tác giả tập thể. Cần bổ sung dữ liệu có nguồn, kiểm tra tên chuẩn/biệt danh và tạo kiểm thử quan hệ hai chiều.

### 5.4. Hai bộ định tuyến ý định cùng tồn tại

`js/ai/input-ai.js` có bộ phân loại riêng, trong khi `MasterAI` đang dùng `SmartInputParser`. Cần quyết định một đường định tuyến chuẩn và kiểm thử các intent khác trước khi hợp nhất; không xóa một router chỉ dựa trên tên hoặc tài liệu mô tả.

### 5.5. Rà soát an toàn HTML đầu ra

`OutputAI` có nhánh đưa nội dung được nhận diện là HTML vào `innerHTML`. Cần rà soát toàn bộ nguồn tạo HTML và mọi trường dữ liệu động, rồi áp dụng allowlist/sanitizer hoặc render bằng DOM/text node. Chưa coi vấn đề này là đã khắc phục trong đợt sửa hiện tại.

## 6. Kiểm thử

Bộ kiểm thử mới bao phủ:

1. Câu “Nguyễn Du có những tác phẩm gì?” được phân loại thành `list-author-works`.
2. Tên tác giả được tách thành truy vấn cốt lõi.
3. Câu dài không rõ ý định không tự chuyển thành phân tích văn học.
4. DataHub tìm tác phẩm theo tác giả bằng chuẩn hóa tiếng Việt.
5. KnowledgeAgent hợp nhất hồ sơ và danh mục, không nhân đôi bí danh.
6. Tác giả không có trong dữ liệu phải được báo không tìm thấy, không trả tác phẩm ngẫu nhiên.

CI cần chạy lại sau mỗi thay đổi. Một test pass chỉ xác nhận hành vi được kiểm thử, không chứng minh chất lượng mô hình hoặc toàn bộ ứng dụng đã hoàn thiện.


## 7. Ma trận kiểm thử câu hỏi bổ sung

Đã thêm `tests/system-question-matrix.test.mjs` và gắn vào workflow `validate-runtime.yml`.

Phạm vi kiểm thử:

- 10 cách diễn đạt câu hỏi liệt kê tác phẩm của tác giả, gồm câu hỏi trực tiếp, yêu cầu liệt kê, yêu cầu kể tên và cách nói tự nhiên.
- 8 lớp truy vấn: tìm tác giả, tìm tác giả tác phẩm, tóm tắt, phân tích, so sánh, gợi ý, tìm kiếm đơn và câu hỏi dài chưa rõ intent.
- Đầu vào rỗng và chỉ có khoảng trắng.
- DataHub nhận tên có dấu, ID, truy vấn ngược từ tác phẩm; từ chối tên gần giống nhưng không khớp.
- KnowledgeAgent hợp nhất hồ sơ và danh mục, loại trùng bí danh, tách rõ tác phẩm có bản ghi riêng và tên chỉ có trong hồ sơ.
- Tác giả không tồn tại phải trả lời không tìm thấy, không được lấy tác phẩm của người khác.
- MasterAI.dispatch phải định tuyến câu hỏi tác giả → tác phẩm tới KnowledgeAgent, không gọi nhầm LiteratureAgent.

### Lỗi thực tế phát hiện trong lần chạy đầu

1. `handleFactoid()` đọc nhầm biến `parsed` không tồn tại trong scope; sửa thành `parsedInput`.
2. Parser giữ lại từ đệm trong “Cho tôi biết tác phẩm của Nguyễn Du” và “Tác giả của Chí Phèo”.
3. Parser giữ cụm “kể tên” và “so sánh” trong core keyword.
4. Parser xóa cụm “bài thơ” khỏi truy vấn gợi ý, làm mất ràng buộc thể loại.
5. Câu mở đầu “Xin cho biết” chưa được chuẩn hóa.
6. Kiểm thử dispatcher cần cô lập MemoryEngine vì môi trường CI Node không có `localStorage`; đây là điều chỉnh harness, không thay đổi hành vi lưu trữ trên trình duyệt.

Các lỗi parser và routing nói trên đã được sửa; bộ kiểm thử mới chạy thành công.

### Kết quả CI tại commit `a738940a232de5a91ee98f73ced0d6c0bf53a6c0`

- Runtime checks: **success**.
- Data validation: **success**.
- GitHub Pages deployment: **success**.

Đường dẫn kiểm tra:
- https://github.com/thandanh83-sys/van_hien/actions/runs/47329971589
- https://github.com/thandanh83-sys/van_hien/actions/runs/47329971519
- https://github.com/thandanh83-sys/van_hien/actions/runs/47329971517

Lưu ý: đây là kiểm thử logic parser, DataHub, KnowledgeAgent và đường dispatch có fixture/mock có kiểm soát. Chưa phải kiểm thử end-to-end trên trình duyệt thật, chưa đánh giá chất lượng mô hình sinh, và không chứng minh dữ liệu toàn bộ thư viện văn học đã đúng/đủ.
