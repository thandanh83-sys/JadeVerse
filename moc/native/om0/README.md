# Mộc Native OM-0 Runtime

Đây là runtime mô hình bản địa của Mộc, được tích hợp từ mã OM-0 trong repository [thandanh83-sys/OpenMind](https://github.com/thandanh83-sys/OpenMind).

## Kiến trúc

- **Mộc assistant:** `assistant.mjs` quản lý hội thoại, system prompt và bộ nhớ JSON cục bộ; mọi lượt sinh văn bản được chuyển qua `MocAI.attachLocalModelRuntime()` / `MocAI.invokeLocalModel()`.
- **OM-0 model:** `model/om0_model.py` định nghĩa tokenizer byte-level UTF-8 và decoder Transformer.
- **Training/checkpoint:** `model/om0_training.py` kiểm tra corpus, provenance, huấn luyện và nạp checkpoint.
- **Inference worker:** `model/om0_worker.py` nạp checkpoint trong tiến trình Python riêng; Node.js trao đổi JSON-lines qua stdin/stdout.
- **Preflight/teacher pipeline:** kiểm tra điều kiện máy và tạo dữ liệu teacher cục bộ có bước duyệt thủ công.

Runtime không mở HTTP inference server, không gọi API AI bên ngoài và không tự chọn model dự phòng.

## Chạy native runtime

Tại thư mục gốc repository:

```bash
python -m pip install -r moc/native/om0/requirements.txt
python moc/native/om0/model/openmind_lm.py --help
node moc/native/om0/assistant.mjs --help
```

Để chạy hội thoại, cần có checkpoint hợp lệ tại `artifacts/openmind-om0.pt` hoặc truyền đường dẫn bằng `--checkpoint`:

```bash
node moc/native/om0/assistant.mjs --checkpoint artifacts/openmind-om0.pt
```

Mỗi dòng đầu vào là văn bản hoặc JSON có trường `text`; đầu ra là JSON-lines.

## Trạng thái mô hình

- OM-0 là mô hình byte-level do dự án OpenMind tự triển khai, khởi tạo từ trọng số ngẫu nhiên.
- **Chưa có checkpoint đã huấn luyện và đánh giá độc lập được commit trong Văn Hiến.** Vì vậy, việc chuyển mã runtime không có nghĩa Mộc đã có chất lượng của một LLM đã huấn luyện.
- Chỉ huấn luyện với corpus có quyền sử dụng, manifest hash/provenance và kiểm tra quyền riêng tư. Không dùng dữ liệu riêng tư hoặc dữ liệu chưa được cấp quyền.
- Checkpoint và dữ liệu huấn luyện không được commit vào Git.

## Ranh giới với website

GitHub Pages không thể tự khởi chạy tiến trình Node.js/Python trên thiết bị người dùng. Vì vậy:
- PWA tiếp tục dùng Native Mộc Core và RAG JavaScript.
- OM-0 chạy trong native host/CLI cục bộ.
- Không được hiển thị trạng thái mô hình sẵn sàng nếu chưa tìm thấy checkpoint hợp lệ và worker khởi động thành công.

## Kiểm thử

```bash
node --experimental-default-type=module --test tests/om0/assistant.test.mjs
python -m compileall -q moc/native/om0/model
python -m unittest discover -s tests/om0 -p 'test_*.py'
```

Các kiểm thử xác nhận contract của mã; không chứng minh chất lượng mô hình hoặc khả năng suy luận khi chưa có checkpoint.
