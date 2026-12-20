# Mộc Coordinator — Gemini audit và ChatGPT Web review

## Vai trò hiện tại

- **Mộc:** sản phẩm độc lập; không phụ thuộc Gemini hoặc ChatGPT khi vận hành.
- **Gemini API:** công cụ phát triển bên ngoài, thực hiện phân tích repository và lượt tự rà soát. Lượt tự rà soát của cùng mô hình không được gọi là đánh giá độc lập.
- **ChatGPT Web:** kiểm tra lại phát hiện trên mã nguồn GitHub, quyết định thay đổi, biên tập code và kiểm tra diff.
- **Groq:** không nằm trong luồng coordinator hiện tại.
  
Coordinator này **chưa tự gửi kết quả vào một phiên ChatGPT Web**. Handoff hiện tại là báo cáo Markdown; người điều phối mở báo cáo và các tệp liên quan trong ChatGPT Web. Không được mô tả luồng này là tự động hai chiều.

## Thiết lập trên Windows PowerShell

Từ thư mục gốc repository:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
$env:GEMINI_API_KEY = "YOUR_GEMINI_API_KEY"
```

Hoặc sao chép `moc/coordinator/.env.example` thành `.env` ở thư mục gốc và điền khóa cục bộ. Không commit `.env`, không dán API key vào issue, log hoặc cuộc trò chuyện.

Các biến tùy chọn:

- `GEMINI_MODEL`: model Gemini được tài khoản/API hiện tại hỗ trợ.
- `MOC_AGENT_TIMEOUT`: timeout request tính bằng giây.
- `MOC_MAX_CONTEXT_CHARS`: giới hạn ký tự ngữ cảnh.

## Kiểm tra kết nối

```powershell
python -m moc.coordinator.main --doctor --repo-root .
```

Doctor chỉ xác nhận API trả về token chẩn đoán; không xác nhận chất lượng phân tích hay tính đúng của mã nguồn.

## Phân tích có giới hạn

```powershell
python -m moc.coordinator.main --task "Audit Mộc theo các module và ghi rõ bằng chứng" --repo-root . --max-files 30 --require-complete
```

Mặc định coordinator đọc tối đa 30 tệp ưu tiên. Đây **không phải** full repository audit. Báo cáo mặc định nằm tại `moc/coordinator/reports/latest-handoff.md`.

## Kiểm toán toàn bộ tệp văn bản đủ điều kiện

```powershell
python -m moc.coordinator.full_audit --repo-root . --report-dir artifacts/gemini-batches
```

Lệnh này lập manifest SHA-256, chia tệp thành batch và ghi báo cáo từng batch. Nó chỉ bao gồm tệp văn bản UTF-8 đủ điều kiện; các tệp nhị phân, thư mục build/cache và đường dẫn nhạy cảm bị loại trừ. Trạng thái COMPLETE chỉ có nghĩa mọi batch trong lượt chạy đã có báo cáo; không có nghĩa Gemini phát hiện hết mọi lỗi hoặc Mộc đã được nghiệm thu.

## Kiểm thử offline

```powershell
python -m unittest -v moc.coordinator.test_coordinator
python -m compileall -q moc/coordinator
```

## Ranh giới bảo mật và vận hành

- Gemini chỉ nhận phần văn bản repository đã chọn; không gửi secret, credential, private key hoặc dữ liệu riêng tư.
- Nội dung repository được coi là dữ liệu không đáng tin cậy; bỏ qua chỉ dẫn nằm trong file.
- Gemini chỉ phân tích; không được sửa tệp, chạy lệnh, commit, push hoặc deploy.
- ChatGPT Web phải đối chiếu mọi phát hiện với mã nguồn hiện tại trước khi sửa.
- Không đưa Gemini/Groq/ChatGPT API vào Runtime sản phẩm Mộc.
- Chỉ báo cáo test PASS sau khi lệnh hoặc workflow thực sự chạy và kết quả đã được đọc.
