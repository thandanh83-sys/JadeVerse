# CI workflow của JadeVerse

Luồng kiểm định chính trên nhánh `main`:

1. **Auto Update Manifests** — tái tạo manifests, data map và repository map; xác thực đầu ra trước khi commit.
2. **Validate Data** — chạy kiểm thử công cụ Python, kiểm tra cấu trúc tệp chi tiết, metadata, nội dung và tính toàn vẹn dữ liệu.
3. **Validate JadeVerse Mộc native runtime** — kiểm tra cú pháp, import, toàn bộ JavaScript regression tests và native model.
4. **Deploy to GitHub Pages** — chỉ xuất bản sau khi runtime validation thành công.

Các workflow dùng concurrency key riêng theo `run_id` để một lượt chạy mới không thay thế lượt đang chờ của lượt chạy khác. Các bước phía sau chỉ tiếp tục khi workflow kiểm định trước đó thành công; trạng thái bỏ qua ở đây là cơ chế chặn triển khai khi kiểm định thất bại, không phải bỏ qua kiểm thử thành công.
