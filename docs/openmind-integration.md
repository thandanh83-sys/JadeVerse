# Tích hợp OpenMind vào Mộc

**Nguồn đã đối chiếu:** [thandanh83-sys/OpenMind](https://github.com/thandanh83-sys/OpenMind)  
**Commit nguồn:** `35c85d2f2cdd1280a471e1e8b97f92568ee66521`  
**Đích sở hữu runtime:** JadeVerse / Ngọc Thanh — Mộc  
**Nguyên tắc:** một AI duy nhất là Mộc; OM-0 là runtime mô hình bản địa, các registry và công cụ khác chỉ là capability.

## 1. Ánh xạ mã nguồn OM-0

| OpenMind (nguồn) | JadeVerse / Mộc (đích) | Trạng thái |
|---|---|---|
| `library/foundation_models/om0_model.py` | `moc/native/om0/model/om0_model.py` | Đã chuyển đổi; model class và định danh thuộc Mộc |
| `library/foundation_models/om0_training.py` | `moc/native/om0/model/om0_training.py` | Đã tích hợp; bổ sung kiểm soát output path và corpus |
| `library/foundation_models/om0_worker.py` | `moc/native/om0/model/om0_worker.py` | Đã tích hợp; JSON-lines qua stdin/stdout, worker isolated |
| `library/foundation_models/om0_preflight.py` | `moc/native/om0/model/om0_preflight.py` | Đã tích hợp và điều chỉnh repo root |
| `library/foundation_models/openmind_lm.py` | `moc/native/om0/model/moc_native_lm.py` | Đổi CLI/model identity sang Mộc |
| `library/foundation_models/teacher_data_pipeline.py` | `moc/native/om0/model/teacher_data_pipeline.py` | Đã tích hợp; mẫu teacher vẫn phải được người duyệt |
| OpenMind OM-0 test suite | `tests/om0/` | Đã chuyển các kiểm tra tương thích; bổ sung kiểm thử giao thức worker và đường dẫn an toàn |

Mộc runtime không bị ghi đè bằng các file nguồn cũ. Bản ở JadeVerse có thêm guard cho output path, tránh ghi đè corpus/manifest/checkpoint, giới hạn đối số CLI, cô lập import worker và kiểm tra dữ liệu teacher.

## 2. Ranh giới runtime

- Mộc là chủ thể duy nhất nhận yêu cầu, lập kế hoạch, gọi capability, kiểm định và trả lời.
- OM-0 là model/runtime local duy nhất được phép kết nối qua `MocAI.attachLocalModelRuntime()` và `MocAI.invokeLocalModel()`.
- Tám nhóm chuyên môn là các nhóm module dưới quyền Mộc; không phải tám LLM độc lập.
- AI Điều phối là broker do Mộc sở hữu, không phải root thứ hai. Master Trường làm audit/quản trị dưới Mộc.
- GitHub Pages không khởi chạy Python/Node native host. PWA tiếp tục dùng Native JavaScript Core và RAG; OM-0 chỉ chạy khi native host/CLI được cấu hình.

## 3. Xử lý Capability Fusion Lab

Trong OpenMind commit nguồn, `experiments/` gồm 15 mục thuộc Capability Fusion Lab. Đây là công cụ nghiên cứu ở mức metadata: phân tích ma trận và sinh candidate dựa trên component, agent/bot, platform và proxy registry. Analyzer đọc `CATALOG/discovered-components.json`; các module còn phụ thuộc các catalog và thư viện riêng của OpenMind.

Không chuyển nguyên lab thành runtime của Mộc vì:
1. Các đường dẫn `CATALOG/` và `library/` của lab không phải dependency đã được triển khai trong JadeVerse.
2. Candidate generator sinh giả thuyết kết hợp agent/bot/platform/proxy, không phải bằng chứng rằng các cấu phần đó hoạt động.
3. Cơ chế agent/bot/model riêng sẽ mâu thuẫn với kiến trúc một AI duy nhất do Mộc điều phối.

Phần chức năng có thể dùng an toàn đã được thay bằng các điểm kiểm định bản địa của Mộc: `MocCapabilityRegistry.validate()`, `MocAI.validate()`, `MocAI.getEcosystemStatus()`, `MocAI.getEcosystemAuditLog()` cùng bộ kiểm thử `tests/moc-ai-ecosystem.test.mjs`. Không tạo AI con, bot chạy nền, model ensemble hoặc quyền thực thi mới.

**Trạng thái thư mục:** JadeVerse không có thư mục runtime `experiments/`. Thư mục nguồn `OpenMind/experiments/` được giữ trong repository OpenMind như hồ sơ nghiên cứu/provenance; không được import hoặc chạy trong Mộc. Việc giữ bản nguồn không làm nó trở thành một hệ AI tách biệt trong sản phẩm Ngọc Thanh.

## 4. Dữ liệu huấn luyện và checkpoint

- OpenMind `training-data/om0/` đang mang trạng thái `NOT APPROVED FOR TRAINING`: provenance, quyền sử dụng và privacy review chưa được phê duyệt.
- Không sao chép corpus đó thành dữ liệu đã được cấp phép, không đổi cờ `training_allowed` và không bắt đầu training.
- Checkpoint được yêu cầu tại `artifacts/moc-native-model.pt`; hiện không có checkpoint đã huấn luyện và đánh giá độc lập được xác minh trong repository.
- Vì model khởi tạo từ trọng số ngẫu nhiên, việc mã runtime và test tồn tại không chứng minh chất lượng trợ lý tổng quát.
- Audio, image và video vẫn ngoài phạm vi runtime hiện tại; không nhập các VLM hoặc adapter modality thử nghiệm.

## 5. Kiểm tra

```bash
node --experimental-default-type=module --test tests/om0/assistant.test.mjs
python -m compileall -q moc/native/om0/model
python -m unittest discover -s tests/om0 -p 'test_*.py'
node --experimental-default-type=module --test tests/moc-ai-ecosystem.test.mjs
```

Các lệnh trên kiểm tra mã và hợp đồng trong repository. Nghiệm thu suy luận thực tế còn cần checkpoint hợp lệ, dependency PyTorch và chạy native host trên máy đích.


## Current canonical-runtime override

The historical integration above records source provenance and code transfer; it does not mean OM-0 is active in the current Mộc brain. The canonical architecture is now deterministic and zero-model-weight. OM-0 remains isolated research/compatibility code, is not loaded by the canonical request path, and must not be represented as an active production inference runtime. See [MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md](MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md).
