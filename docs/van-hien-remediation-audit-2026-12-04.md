# Nhật ký rà soát và khắc phục Văn Hiến

> Cập nhật trực tiếp trên `main` ngày 04/12/2026. Các số liệu trong các đoạn lịch sử bên dưới có thể phản ánh snapshot của commit cũ; dùng mục “Snapshot hiện tại” này làm số liệu mới nhất.

## Snapshot hiện tại — 04/12/2026

- Danh mục: 82 tác giả, 94 tác phẩm, 24 mục từ điển thể loại, 18 quyển lý thuyết; tổng 218 bản ghi.
- 82 hồ sơ tác giả chi tiết và 94 hồ sơ tác phẩm chi tiết đã được rà soát về ID, filename và cấu trúc index/detail.
- Nguồn: 4/82 tác giả và 10/94 tác phẩm có `sourceReferences` trong index. Phần lớn dữ kiện chưa được xác minh độc lập.
- 75 danh ngôn có trạng thái: 70 cần nguồn, 4 trùng nguyên văn trong nội dung lý thuyết nội bộ, 1 bản dịch/diễn ý.
- 20 hồ sơ ngoài danh mục: 18 cần nguồn, 1 bản ghi trùng và 1 điển tích đã phân loại lại.
- Các khoảng trống metadata chính: 60 tác giả chưa có era, 9 thiếu style; 4 tác phẩm chưa có era, 16 thiếu cam_xuc.
- Công cụ enrich/fill được chuyển sang chế độ chỉ đọc; scripts tách dữ liệu giữ lại Master và từ chối ID trùng/lỗi.
- Chi tiết và giới hạn nguồn: xem [data-audit-2026-12-04.md](data-audit-2026-12-04.md).

### Xác minh có nguồn
- Chiếu Dời Đô: Viện Nghiên cứu Hán Nôm xác nhận văn bản gắn với sự kiện dời đô năm 1010 và Lý Thái Tổ; bài nghiên cứu cũng đối chiếu các dị bản. https://hannom.vass.gov.vn/nghien-cuu-van-ban/ve-bai-thien-do-chieu-trong-dai-viet-su-ky-toan-thu-va-cac-tai-lieu-lien-quan-tap-chi-han-nom-so-4-101-2010-tr-21-29-506648
- Mặt Đường Khát Vọng: VietnamPlus xác nhận trường ca gồm 9 chương, hoàn thành tháng 12/1971 và xuất bản tháng 01/1974. https://www.vietnamplus.vn/doc-truong-ca-mat-duong-khat-vong-cua-nha-tho-nguyen-khoa-diem/690328.vnp
- Nam Quốc Sơn Hà: giữ Khuyết danh; lưu Lý Thường Kiệt như truyền thống quy thuộc có tranh luận, không khẳng định chắc chắn. https://hannom.vass.gov.vn/web/tchn/DATA1/0201v.htm

## Nguyên tắc kiểm toán được áp dụng

1. Chỉ sửa thuộc tính khi có nguồn hoặc lỗi cấu trúc/ngữ nghĩa rõ; không tự điền trường thiếu bằng heuristic.
2. Phân biệt `needs-source`, `duplicate-record` và `reclassified-as-dictionary-entry`; mỗi loại phải có lý do và trạng thái hoạt động phù hợp.
3. Đồng bộ metadata và nguồn giữa index/detail; offline data-version dùng đúng Git blob SHA-1.
4. Các công cụ tự động chỉ báo cáo thiếu sót. Không sinh nội dung mẫu, không suy đoán quốc tịch/thời đại/phong cách, không tự commit file dữ liệu.
5. CI xanh chỉ xác nhận các hợp đồng kỹ thuật được kiểm thử, không có nghĩa mọi nhận định văn học đã được chứng minh.

---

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
| Không có kiểm thử hồi quy cho truy vấn tác giả → tác phẩm | Chưa có test tích hợp luồng parser/DataHub/KnowledgeAgent | Kiểm tra quan hệ tác giả–tác phẩm trong `tests/data-hub-rag-search.test.mjs` và định tuyến qua `tests/master-agent-dispatch.test.mjs` |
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

Tại thời điểm kiểm toán cũ, luồng hỏi đáp còn gắn với các tên Master/Agent tương thích. Kiến trúc hiện hành dùng `js/ai/moc-master.js` và capability registry của Mộc. Tại thời điểm kiểm toán, `experiments/om0/assistant.mjs` là đường chạy riêng. PWA chạy trên GitHub Pages không thể tự khởi chạy tiến trình Node/Python cục bộ. Vì vậy, hiện chưa có bằng chứng giao diện hỏi đáp trên Pages đang dùng OM-0.

**Cập nhật 2026-12-10:** mã OM-0 đã được chuyển khỏi `experiments/om0/` vào `moc/native/om0/` và được xác định là native runtime của Mộc. Việc tích hợp mã nguồn không tạo ra checkpoint đã huấn luyện; PWA trên GitHub Pages vẫn không thể tự khởi chạy worker Node.js/Python.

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

Phạm vi ma trận hiện được kiểm tra trong `tests/input-understanding-semantic-matrix.test.mjs` và `tests/master-agent-dispatch.test.mjs`, chạy qua workflow `.github/workflows/validate-runtime.yml`.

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


## 8. Đợt kiểm thử mở rộng và sửa lỗi tiếp theo

Đợt này mở rộng từ định tuyến câu hỏi sang các đường đi thực tế của giao diện, bộ nhớ, dữ liệu, tìm kiếm và ngoại tuyến.

### 8.1. Các lỗi bổ sung đã phát hiện và xử lý

- **HTML/XSS ở nhiều điểm hiển thị:** không chỉ câu trả lời của OutputAI, mà cả nội dung chi tiết bách khoa, câu hỏi chiêm nghiệm, lời bình do agent tạo, thẻ tác phẩm và thông báo lỗi tìm kiếm đều có đường đưa dữ liệu động vào HTML. Đã thêm `js/ai/html-sanitizer.js` với allowlist thẻ; loại bỏ phần tử thực thi và thuộc tính không được phép; chỉ giữ liên kết có giao thức an toàn. Những trường chỉ cần văn bản được escape hoặc đưa vào `textContent`.
- **Bộ lọc danh mục:** giá trị danh mục/thể loại được mã hóa trước khi đưa vào inline handler; nhãn hiển thị được escape.
- **Dữ liệu chi tiết ngoại tuyến:** fallback tạm thời không còn được cache như dữ liệu thật, vì vậy lần truy cập sau có thể thử tải lại.
- **Dữ liệu không đúng kiểu:** các truy vấn mood/tag/style/genre và bộ chọn trường của DataHub có guard cho dữ liệu null, chuỗi thay vì mảng, hoặc selector không hợp lệ.
- **Bộ nhớ:** xử lý JSON hỏng, lịch sử cũ có bản ghi null, storage bị chặn/hết quota; giới hạn kích thước và số lượng dữ liệu được lưu. Lỗi bộ nhớ không còn làm hỏng lượt trả lời.
- **Yêu cầu rỗng và gửi liên tiếp:** dispatch rỗng trả thông báo riêng thay vì tìm kiếm rộng; phản hồi cũ bị bỏ qua khi người dùng đã gửi câu hỏi mới hơn.
- **Ngoại tuyến:** bộ tải phân biệt completed/partial/failed/cancelled, tính cả lỗi ghi Cache API và không đánh dấu phiên bản hoàn tất nếu có tệp lỗi. Timer retry được dọn trong `finally`.
- **Gợi ý liên quan:** bỏ cơ chế chọn tác phẩm ngẫu nhiên khi không có quan hệ dữ liệu đủ căn cứ.
- **Precache:** thêm sanitizer vào danh sách fallback của Service Worker; kiểm thử bảo đảm file này có trong cả fallback và manifest tĩnh.

### 8.2. Kiểm thử

Commit mã nguồn được kiểm tra: `894b866613e385c830832123bf221a0549987f46`.

- Local assistant runtime: 4/4.
- Author-to-work routing: 6/6.
- System question matrix: 7/7.
- Security/resilience suite: 14/14.
- Tổng: **31/31 test pass**.
- Validate Runtime: success.
- Validate Data: success.
- Deploy GitHub Pages: kiểm tra trạng thái theo workflow run của commit trên.

Workflow:
- Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47332971776
- Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47332971732
- Pages: https://github.com/thandanh83-sys/van_hien/actions/runs/47332971580

### 8.3. Giới hạn còn lại

- Test sanitizer chạy trong Node xác minh nhánh fallback escape; nhánh DOMParser allowlist trên trình duyệt chưa có browser E2E test chuyên biệt.
- Chưa có kiểm thử end-to-end toàn bộ thao tác trên iOS/Android, bàn phím, screen reader và nhiều trình duyệt.
- Kiểm thử logic không xác nhận độ đúng của toàn bộ dữ liệu văn học; những mục profile-only vẫn cần được bổ sung bản ghi có nguồn.
- OM-0 vẫn chưa có checkpoint đã huấn luyện và đánh giá độc lập. Các thay đổi này cải thiện ứng dụng dữ liệu/định tuyến/render, không biến model khởi tạo ngẫu nhiên thành mô hình AI có năng lực.


## 9. Kiểm toán hồi quy, điều hướng tác giả–tác phẩm và đồng bộ dữ liệu

### 9.1. Các hồi quy do đợt sửa trước gây ra và đã khắc phục

Kiểm tra lại luồng thực tế đã phát hiện ba lỗi do các thay đổi trước đó tạo ra:

1. Bộ đếm request toàn cục trong `MasterAI.processQuery` khiến truy vấn ở khung tìm kiếm này có thể hủy kết quả của khung tìm kiếm khác, để lại trạng thái loading. Đã chuyển sang theo dõi request riêng theo từng output container bằng `WeakMap`.
2. Phần hiển thị tác phẩm trên hồ sơ tác giả gọi `normalizeRouteText` nhưng thiếu import trong `render.js`, gây `ReferenceError` khi mở hồ sơ tác giả. Đã bổ sung import và kiểm thử bằng dữ liệu thật.
3. `ContentManager.load` chỉ trả lại nội dung văn bản, làm mất trường `works` trong JSON chi tiết tác giả. Đã giữ nguyên metadata chi tiết khi tải để phần điều hướng có thể đọc danh sách tác phẩm có cấu trúc.

Ngoài ra, GraphEngine lưu tác phẩm của tác giả trong `graph.works`, trong khi renderer chỉ đọc `graph.relatedWorks`. Đã sửa renderer để dùng đúng danh sách tác phẩm của tác giả; các tác phẩm có bản ghi riêng trở thành thẻ điều hướng, còn mục chỉ được nhắc trong tiểu sử hiển thị rõ là chưa có trang chi tiết.

### 9.2. Đồng bộ kho dữ liệu

Đã đối chiếu index, thư mục detail và quan hệ tác giả–tác phẩm:

- 80 hồ sơ tác giả và 80 file chi tiết.
- 114 tác phẩm và 114 file chi tiết.
- Không còn file tác giả/tác phẩm mồ côi trong phép đối chiếu index–detail.
- Không còn ID trong index bị thiếu file chi tiết.
- Đã đưa các file tác phẩm bị bỏ khỏi index trở lại danh mục: Chiếu Dời Đô, Cô Tô, Đăm Săn, Hoàng Hạc Lâu, Mặt Đường Khát Vọng; Tĩnh Dạ Tứ đã được phục hồi ở đợt trước.
- Đã cấu trúc danh sách tác phẩm trong hồ sơ Lý Bạch, Lý Công Uẩn, Nguyễn Tuân và Nguyễn Khoa Điềm để UI có thể phân biệt mục có trang riêng với mục chỉ được nhắc trong hồ sơ.
- Đã loại hai file chi tiết tác giả trùng ID mồ côi của Dante và Shakespeare vì nội dung đã có trong file canonical.
- Đã sửa quốc tịch bị ghi sai của Dante Alighieri và Nguyễn Khoa Điềm trong index/detail.
- Đồng bộ manifest: 80 tác giả, 114 tác phẩm, 18 lý thuyết, 19 thể loại; tổng 231 bản ghi.

Ba nhãn tác giả trong danh mục tác phẩm vẫn chưa có hồ sơ cá nhân: “Dân gian”, “Dân gian Ê-đê” là nhãn tập thể; “Thôi Hiệu” hiện chưa có hồ sơ tác giả riêng. Không tự tạo tiểu sử khi chưa có nguồn kiểm chứng.

### 9.3. Kiểm thử tích hợp

Commit mã và dữ liệu được kiểm thử: `488d00621a8e2f020d603dd2d448fd3b50061c6f`.

- Local assistant runtime: 4/4.
- Author-to-work routing: 6/6.
- Production author-work integration: 6/6.
- System question matrix: 7/7.
- Security/resilience: 15/15.
- Tổng: **38/38 test pass**.
- Validate Runtime: success.
- Validate Data: success.
- Deploy GitHub Pages: success.

Workflow:
- Runtime: https://github.com/thandanh83-sys/van_hien/actions/runs/47337806345
- Data: https://github.com/thandanh83-sys/van_hien/actions/runs/47337806449
- Pages: https://github.com/thandanh83-sys/van_hien/actions/runs/47337806301

### 9.4. Những phần chưa thể tuyên bố hoàn tất

- Validator vẫn ghi nhận 98 cảnh báo dữ liệu không chặn deploy, chủ yếu là trường metadata tùy chọn còn thiếu và một số quan hệ tác giả tập thể/chưa có hồ sơ. Không tự điền cảm xúc, thẻ hoặc tiểu sử khi thiếu căn cứ.
- Kiểm thử đã xác minh dữ liệu sản xuất, đồ thị quan hệ và HTML thẻ điều hướng; chưa có browser E2E để xác nhận thao tác cuộn thực tế trên mọi trình duyệt/thiết bị.
- README và một số chú thích cũ vẫn dùng tên Văn Đạo/Ngọc Thanh trong khi giao diện có nhãn Văn Hiến. Đây là điểm chưa đồng nhất tài liệu/nhận diện, chưa thay hàng loạt vì cần chốt tên sản phẩm chính thức.
- OM-0 vẫn chưa có checkpoint được huấn luyện và đánh giá độc lập; các sửa chữa này không chứng minh mô hình đã có năng lực sinh ngôn ngữ như một LLM đã huấn luyện.
