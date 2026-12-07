# OM-0 — prototype nghiên cứu bản địa

Thư mục này chứa prototype OM-0 chạy độc lập bằng Node.js và Python. Đây là khu vực thử nghiệm, **không phải runtime production của website Văn Hiến** và không được GitHub Pages khởi chạy.

## Thành phần

- `assistant.mjs`: CLI/điều phối tiến trình cục bộ, memory JSON và giao tiếp worker qua stdin/stdout.
- `model/`: mã mô hình, preflight, training, worker và pipeline dữ liệu thử nghiệm.
- `requirements.txt`: dependency dành riêng cho prototype OM-0.

## Ranh giới với website

- Website production dùng Native Mộc Core và RAG bằng JavaScript tại `js/runtime/`.
- Prototype OM-0 không được import vào luồng trình duyệt và không phải backend của GitHub Pages.
- Không có checkpoint đã huấn luyện/đánh giá được công nhận trong repository; mã nguồn không đồng nghĩa mô hình đã sẵn sàng.
- Không đưa trọng số, corpus riêng tư hoặc artifact huấn luyện vào Git.

## Kiểm tra cục bộ

Cài dependency khi cần phát triển prototype:

```bash
python -m pip install -r experiments/om0/requirements.txt
```

Kiểm tra CLI:

```bash
node experiments/om0/assistant.mjs --help
python experiments/om0/model/openmind_lm.py --help
```

Các workflow CI của repository kiểm tra cú pháp JavaScript, import, kiểm thử assistant, biên dịch Python, kiểm thử path-safety/teacher-data và CLI. Những kiểm tra này xác nhận contract của mã, không chứng minh chất lượng một checkpoint chưa được huấn luyện.
