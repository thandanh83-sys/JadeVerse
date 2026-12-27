# Đối chiếu và tiếp nhận repository ThuNghiem

- Ngày đối chiếu: 2026-12-11
- Nguồn: https://github.com/thandanh83-sys/ThuNghiem
- Commit nguồn: `cc106de8d3e5679214cad570b507f825b549a920`
- Đích: https://github.com/thandanh83-sys/van_hien
- Nhánh đích: `main`

## Kết luận

`ThuNghiem` là snapshot/thử nghiệm của cùng hệ thống Văn Đạo, không phải một mô-đun độc lập cần nhập nguyên repository. Cây nguồn có 426 mục (398 file được Git theo dõi); cây Văn Hiến tại thời điểm đối chiếu có 560 mục (468 file). Sau khi ánh xạ `moc/native/om0/` sang `moc/native/om0/`, phần lõi OM-0 đã hiện diện trong Văn Hiến. Không sao chép đè toàn bộ dự án và không tạo bản sao thứ hai của dữ liệu.

## Thành phần đã đối chiếu

| Thành phần nguồn | Trạng thái trong Văn Hiến | Kết luận |
|---|---|---|
| `om0_model.py` | `moc/native/om0/model/om0_model.py` cùng blob SHA | Đã có nguyên trạng |
| `om0_preflight.py` | Cùng đường dẫn tương ứng dưới `moc/native/om0/model/`, cùng blob SHA | Đã có |
| `om0_training.py` | Cùng blob SHA | Đã có |
| `om0_worker.py` | Cùng blob SHA | Đã có |
| `om0_server.py` | Cùng blob SHA | Đã có |
| `openmind_lm.py` | Cùng blob SHA | Đã có |
| `teacher_prompts.jsonl` | Cùng blob SHA | Đã có |
| `teacher_data_pipeline.py` | Đã có; khác một đường dẫn gốc repo để phù hợp vị trí mới | Bản Văn Hiến đã điều chỉnh đúng cấu trúc |
| `requirements.txt` | Đã có; đường dẫn cài đặt được sửa theo `moc/native/om0/` | Không cần chép |
| `assistant.mjs` | Bản Văn Hiến dài hơn và tích hợp `MocAI.attachLocalModelRuntime()` / `MocAI.invokeLocalModel()` | Giữ bản Văn Hiến; bản nguồn cũ chưa có gateway tích hợp |
| `tests/om0/*` | Đã có trong Văn Hiến; test assistant đã kiểm tra gateway Mộc | Giữ bộ test đích |
| `README.md` OM-0 | Đã có tài liệu đích chi tiết hơn | Không thay thế |

## Kết quả và ý nghĩa thử nghiệm

1. **Mô hình:** OM-0 là decoder Transformer byte-level với tokenizer UTF-8, mã huấn luyện và worker suy luận riêng.
2. **Tách tiến trình:** Node.js assistant giao tiếp Python worker qua stdin/stdout; prototype không phải tiến trình của GitHub Pages.
3. **Bộ nhớ:** JSON memory cục bộ có giới hạn, phạm vi hội thoại/người dùng, tìm kiếm và hàng đợi ghi để tránh ghi đè khi có thao tác đồng thời.
4. **Dữ liệu teacher:** pipeline yêu cầu trạng thái duyệt và thông tin provenance; dữ liệu pending/rejected không được đưa vào tập huấn luyện.
5. **An toàn đường dẫn:** preflight và training/evaluation kiểm tra đường dẫn đầu ra để tránh ghi đè corpus, manifest, prompt hoặc checkpoint.
6. **Giới hạn bằng chứng:** các kiểm tra cú pháp, unit test, preflight và browser E2E chỉ xác nhận hợp đồng mã và luồng ứng dụng; không chứng minh chất lượng mô hình đã huấn luyện.

## Kết quả CI của repository nguồn

Tại commit nguồn nêu trên:

- Validate Data: **success**.
- Deploy to GitHub Pages: **success**.
- Browser E2E — Mộc and public UI: **success**.
- Validate Văn Hiến native runtime: **failure** ở bước **Run all JavaScript regression tests**. Các bước biên dịch Python, kiểm thử path-safety/teacher-data và CLI bị skipped sau lỗi này.

Không có đủ bằng chứng trong kết quả đã truy xuất để kết luận nguyên nhân cụ thể của lỗi regression. Vì vậy không ghi nhận runtime nguồn là đã vượt qua CI toàn bộ.

## Các phần không sao chép

- Không chép `assistant.mjs` nguồn vì bản đích đã có adapter Mộc và điều phối qua gateway thống nhất.
- Không chép lại các model/training files trùng blob.
- Không chép dữ liệu tác phẩm nguồn vào thư mục mới: nhiều hồ sơ đã được Văn Hiến tổ chức lại dưới `data/van/tac-pham/danh-gia/` và `data/van/tac-pham/danh-gia/cho-xac-minh/`; cần giữ cấu trúc và trạng thái xác minh của đích.
- Không nhập `package.json`, `server.js` hoặc `metadata.json` của snapshot nguồn vào website Vanilla JS hiện tại khi chưa có nhu cầu kiến trúc đã xác minh.
- Không nhập toàn bộ workflow nguồn vì workflow đích đã dùng đường dẫn `moc/native/om0/` và còn có các bước kiểm thử/benchmark bổ sung.

## Trạng thái tiếp nhận

**Không cần nhập thêm mã OM-0 từ ThuNghiem ở lượt đối chiếu này.** Phần có giá trị đã có trong Văn Hiến, và bản đích đã tiến thêm ở điểm tích hợp assistant với MocAI. Việc cần tiếp tục là chạy lại CI trên `main`, xử lý các workflow còn pending/skipped, rồi kiểm chứng runtime native bằng checkpoint hợp lệ. Không được tuyên bố mô hình sẵn sàng khi chưa có checkpoint được huấn luyện và đánh giá độc lập.

 
## Kiểm tra toàn bộ nội dung repository (2026-12-11)

Lượt rà soát này không giới hạn ở README, tài liệu hoặc checkpoint. Đã đối chiếu inventory đầy đủ 398 tệp nguồn với 400 tệp đích theo đường dẫn và SHA-256, sau đó đọc nội dung các nhóm AI/runtime và các tệp có khác biệt.

- 395 đường dẫn tồn tại ở cả hai repository.
- 378 tệp có nội dung byte-for-byte giống nhau.
- 17 tệp cùng đường dẫn nhưng khác nội dung; gồm workflow, hai manifest, các capability/phần điều phối Mộc, DataHub/RAG và bộ kiểm thử. Các phiên bản ở Văn Hiến nhìn chung mở rộng hơn; không tìm thấy hàm/capability riêng của nguồn bị mất hoàn toàn ở bản đích trong nhóm mã đã kiểm tra.
- 3 tệp chỉ có ở nguồn: package.json, server.js, metadata.json. Chúng lần lượt khai báo Express, máy chủ tĩnh và metadata trống; không phù hợp để nhập vào kiến trúc hiện tại.
- 5 tệp chỉ có ở đích: các kiểm thử tải lớn/ma trận hỏi đáp và báo cáo QA; đây là phần mở rộng của Văn Hiến.
- Toàn bộ hồ sơ dữ liệu tác giả, tác phẩm, thể loại, từ điển, lý thuyết, danh ngôn, lời bình, prompts và các tệp dữ liệu chi tiết trùng nội dung ở hai bản; khác biệt dữ liệu nằm ở data-version.json và system-map.json. Không có corpus tác giả/tác phẩm mới để nhập từ snapshot này.

### Giá trị riêng phát hiện và đã tiếp nhận

Bản ThuNghiem có một bước trong pipeline phân tích tác phẩm mà bản Văn Hiến tại thời điểm kiểm tra chưa còn: lấy tối đa 3 tác phẩm khác có cùng nhãn cam_xuc qua DataHub.getWorksByMood, loại chính tác phẩm đang phân tích, rồi đưa liên kết này vào báo cáo và metadata. Đây là liên kết dựa trên nhãn có sẵn trong dữ liệu, không phải suy luận cảm xúc tự do.

Đã chuyển riêng hành vi này vào js/ai/moc-master.js theo kiến trúc hiện tại, có xử lý lỗi an toàn và chỉ dùng DataHub hiện có; đồng thời bổ sung kiểm thử hợp đồng trong tests/moc-orchestrator-contract.test.mjs. Không sao chép nguyên hàm điều phối cũ hoặc các capability đã được Văn Hiến mở rộng.

### Giới hạn kết luận

Đối chiếu hash xác nhận mức độ giống nhau của tệp, không tự chứng minh chất lượng đầu ra AI. Các nhận định về việc bản đích mở rộng hơn dựa trên so sánh nội dung các tệp thay đổi; cần CI sau commit để xác nhận tính tương thích của phần vừa tiếp nhận.

 
### Bổ sung lớp mạng lưới quan hệ

Đối chiếu sâu pipeline cho thấy nguồn còn gọi KnowledgeCapability.findRelated như một lớp quan hệ nhiều tiêu chí (tác giả chỉ khi quy thuộc được xác minh, thể loại, nhãn cảm xúc, thời kỳ), đồng thời chỉ hiển thị fallback khi có metadata liên quan. Văn Hiến đã có capability này nhưng pipeline chưa gọi. Đã khôi phục theo hướng an toàn: truy vấn cùng lượt với phân tích/biểu tượng; ưu tiên danh sách cùng nhãn cảm xúc đã xác thực trong DataHub; nếu không có thì mới dùng mạng lưới liên quan đã có metadata. Các bản ghi liên quan được đưa vào meta và nguồn quan hệ được ghi trong capabilityInsights. Kiểm thử hợp đồng được mở rộng để giữ cả hai đường.


## Cập nhật nhận diện hiện tại — 2026-12-11

Repository đích hiện là [JadeVerse](https://github.com/thandanh83-sys/JadeVerse); tên hệ thống là **Ngọc Thanh**, AI là **Mộc**. Các tên OpenMind/OM-0 trong phần trên chỉ mô tả nguồn và trạng thái tại thời điểm tích hợp, được giữ nguyên để bảo toàn lịch sử kiểm toán. Trong mã đang chạy, tên hiển thị và model ID đã chuyển sang Mộc / `moc-native-model`; CLI hiện ở `moc/native/om0/model/moc_native_lm.py`. Không có checkpoint đã huấn luyện được xác nhận, nên không coi runtime là mô hình sẵn sàng suy luận.


## Current Mộc runtime status

This report is a historical source-repository comparison. The presence and successful transfer of OM-0 files do not make them part of the canonical Mộc brain. The current canonical runtime is deterministic and zero-model-weight; OM-0 remains isolated research/compatibility material and is not invoked by the canonical request path. See [MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md](MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md).
