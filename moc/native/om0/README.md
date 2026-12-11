# Mộc Native Model Runtime

Đây là runtime mô hình bản địa của Mộc, được tích hợp từ mã Mộc native model trong repository [thandanh83-sys/Mộc](https://github.com/thandanh83-sys/Mộc).

## Kiến trúc

- **Mộc assistant:** `assistant.mjs` quản lý hội thoại, system prompt và bộ nhớ JSON cục bộ; mọi lượt sinh văn bản được chuyển qua `MocAI.attachLocalModelRuntime()` / `MocAI.invokeLocalModel()`.
- **Mộc native model:** `model/om0_model.py` định nghĩa tokenizer byte-level UTF-8 và decoder Transformer.
- **Training/checkpoint:** `model/om0_training.py` kiểm tra corpus, provenance, huấn luyện và nạp checkpoint.
- **Inference worker:** `model/om0_worker.py` nạp checkpoint trong tiến trình Python riêng; Node.js trao đổi JSON-lines qua stdin/stdout.
- **Preflight/teacher pipeline:** kiểm tra điều kiện máy và tạo dữ liệu teacher cục bộ có bước duyệt thủ công.

Runtime không mở HTTP inference server, không gọi API AI bên ngoài và không tự chọn model dự phòng.

## Chạy native runtime

Tại thư mục gốc repository:

```bash
python -m pip install -r moc/native/model/requirements.txt
python moc/native/model/model/moc-native_lm.py --help
node moc/native/model/assistant.mjs --help
```

Để chạy hội thoại, cần có checkpoint hợp lệ tại `artifacts/moc-native-model.pt` hoặc truyền đường dẫn bằng `--checkpoint`:

```bash
node moc/native/model/assistant.mjs --checkpoint artifacts/moc-native-model.pt
```

Mỗi dòng đầu vào là văn bản hoặc JSON có trường `text`; đầu ra là JSON-lines.

## Trạng thái mô hình

- Mộc native model là mô hình byte-level do dự án Mộc tự triển khai, khởi tạo từ trọng số ngẫu nhiên.
- **Chưa có checkpoint đã huấn luyện và đánh giá độc lập được commit trong Ngọc Thanh.** Vì vậy, việc chuyển mã runtime không có nghĩa Mộc đã có chất lượng của một LLM đã huấn luyện.
- Chỉ huấn luyện với corpus có quyền sử dụng, manifest hash/provenance và kiểm tra quyền riêng tư. Không dùng dữ liệu riêng tư hoặc dữ liệu chưa được cấp quyền.
- Checkpoint và dữ liệu huấn luyện không được commit vào Git.

## Ranh giới với website

GitHub Pages không thể tự khởi chạy tiến trình Node.js/Python trên thiết bị người dùng. Vì vậy:
- PWA tiếp tục dùng Native Mộc Core và RAG JavaScript.
- Mộc native model chạy trong native host/CLI cục bộ.
- Không được hiển thị trạng thái mô hình sẵn sàng nếu chưa tìm thấy checkpoint hợp lệ và worker khởi động thành công.

Có thể dùng bộ quản trị trước khi checkpoint tồn tại (ví dụ chạy preflight trước lần huấn luyện đầu tiên):

```js
import { createMocNativeCapabilitySuite } from "./moc/native/model/assistant.mjs";

const om0 = createMocNativeCapabilitySuite();
const readiness = await nativeModel.preflight({ dataPath: "./data/approved-corpus" });
console.log(readiness);
```

Sau khi có checkpoint hợp lệ, khởi tạo `createMocAssistant()` để gắn mô hình vào bộ điều phối Mộc.

## Năng lực Mộc native model do Mộc điều phối

Native runtime trả về một mặt quản trị thống nhất `runtime.nativeModel`; đây là API cục bộ dành cho ứng dụng/CLI, không phải quyền gọi công cụ tự do từ nội dung hội thoại.

| Năng lực | API |
|---|---|
| Kiểm tra phần cứng, PyTorch, dung lượng và manifest | `nativeModel.preflight()` |
| Kiểm tra checkpoint | `nativeModel.status()` |
| Huấn luyện / tiếp tục huấn luyện | `nativeModel.train(...)` |
| Đánh giá trên corpus held-out | `nativeModel.evaluate(...)` |
| Sinh mẫu teacher cục bộ (pending) | `nativeModel.generateTeacher(...)` |
| Duyệt / từ chối mẫu bởi người | `nativeModel.reviewTeacher(...)` |
| Kiểm toán số lượng và trạng thái mẫu | `nativeModel.summarizeTeacher(...)` |
| Suy luận và ký ức | `runtime.dispatch()`, `runtime.assistant`, `runtime.memory` |

Các thao tác huấn luyện, đánh giá và quản trị dữ liệu chỉ chạy khi ứng dụng native chủ động gọi API tương ứng. Không tự huấn luyện trong lúc trả lời người dùng. Dữ liệu teacher mới luôn ở trạng thái `pending`; chỉ mẫu được người duyệt với dấu thời gian và provenance hợp lệ mới đủ điều kiện tham gia huấn luyện. Đánh giá phải dùng corpus độc lập, khác fingerprint tập huấn luyện.

Các thao tác native dùng danh sách script cố định, đối số tách riêng (không shell), giới hạn thời gian, giới hạn đầu ra và hỗ trợ hủy. Không có API thực thi lệnh tùy ý, không mở HTTP inference server, không gọi AI bên ngoài.

## Kiểm thử

```bash
node --experimental-default-type=module --test tests/native-model/assistant.test.mjs
python -m compileall -q moc/native/model/model
python -m unittest discover -s tests/om0 -p 'test_*.py'
```

Các kiểm thử xác nhận contract của mã; không chứng minh chất lượng mô hình hoặc khả năng suy luận khi chưa có checkpoint.
