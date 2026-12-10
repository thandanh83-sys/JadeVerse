# Đối chiếu và tiếp nhận repository ThuNghiem

- Ngày đối chiếu: 2026-12-11
- Nguồn: https://github.com/thandanh83-sys/ThuNghiem
- Commit nguồn: `cc106de8d3e5679214cad570b507f825b549a920`
- Đích: https://github.com/thandanh83-sys/van_hien
- Nhánh đích: `main`

## Kết luận

`ThuNghiem` là snapshot/thử nghiệm của cùng hệ thống Văn Đạo, không phải một mô-đun độc lập cần nhập nguyên repository. Cây nguồn có 426 mục (398 file được Git theo dõi); cây Văn Hiến tại thời điểm đối chiếu có 560 mục (468 file). Sau khi ánh xạ `experiments/om0/` sang `moc/native/om0/`, phần lõi OM-0 đã hiện diện trong Văn Hiến. Không sao chép đè toàn bộ dự án và không tạo bản sao thứ hai của dữ liệu.

## Thành phần đã đối chiếu

| Thành phần nguồn | Trạng thái trong Văn Hiến | Kết luận |
|---|---|---|
| `experiments/om0/model/om0_model.py` | `moc/native/om0/model/om0_model.py` cùng blob SHA | Đã có nguyên trạng |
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
- Không chép dữ liệu tác phẩm nguồn vào thư mục mới: nhiều hồ sơ đã được Văn Hiến tổ chức lại dưới `data/tac-pham/` và `data/tac-pham/cho-xac-minh/`; cần giữ cấu trúc và trạng thái xác minh của đích.
- Không nhập `package.json`, `server.js` hoặc `metadata.json` của snapshot nguồn vào website Vanilla JS hiện tại khi chưa có nhu cầu kiến trúc đã xác minh.
- Không nhập toàn bộ workflow nguồn vì workflow đích đã dùng đường dẫn `moc/native/om0/` và còn có các bước kiểm thử/benchmark bổ sung.

## Trạng thái tiếp nhận

**Không cần nhập thêm mã OM-0 từ ThuNghiem ở lượt đối chiếu này.** Phần có giá trị đã có trong Văn Hiến, và bản đích đã tiến thêm ở điểm tích hợp assistant với MocAI. Việc cần tiếp tục là chạy lại CI trên `main`, xử lý các workflow còn pending/skipped, rồi kiểm chứng runtime native bằng checkpoint hợp lệ. Không được tuyên bố mô hình sẵn sàng khi chưa có checkpoint được huấn luyện và đánh giá độc lập.
