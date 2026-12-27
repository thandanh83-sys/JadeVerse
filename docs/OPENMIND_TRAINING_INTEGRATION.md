# Huấn luyện mô hình Mộc bản địa

## Mục tiêu

Mộc chỉ huấn luyện và vận hành mô hình do chính dự án phát triển. Pipeline chuẩn không dùng checkpoint của mô hình bên ngoài, không gọi API suy luận/huấn luyện từ xa và không chọn framework bên ngoài làm backend thực thi.

PyTorch là thư viện tính toán/autograd, không phải model provider. Các dự án và framework bên ngoài được giữ trong khu vực nghiên cứu để đọc tài liệu, so sánh phương pháp và kiểm tra ý tưởng; chúng không phải dependency bắt buộc của runtime hoặc pipeline chuẩn.

## Pipeline chuẩn duy nhất

```text
Corpus local có quyền sử dụng
        |
Kiểm tra license / provenance / privacy
        |
Mộc native corpus reader
        |
Mộc tokenizer + model architecture
        |
Mộc pretraining / checkpoint resume
        |
Evaluation độc lập + safety review
        |
Checkpoint Mộc có SHA-256
        |
Native local worker (stdio)
        |
Mộc Core
```

Registry: `library/foundation_models/training-backends.json`.

Chỉ hai backend first-party được phép chọn:
- `moc-native-corpus`: đọc corpus local và kiểm tra provenance.
- `om0-native`: huấn luyện kiến trúc Mộc Mộc Native Model từ khởi tạo ngẫu nhiên.

Các framework và công cụ bên ngoài có trạng thái `reference-only`. `training_backend_adapter.py validate` từ chối chúng khi được chọn vào pipeline chuẩn. Danh mục tham khảo không có nghĩa chúng đã được tích hợp hoặc được phép sử dụng để tạo checkpoint Mộc.

## Quy tắc dữ liệu

Mỗi corpus phải có:
- Nguồn cụ thể, chủ sở hữu và license/điều khoản áp dụng.
- Bằng chứng quyền sử dụng cho mục đích huấn luyện dự kiến.
- Quy trình thu thập, lọc, khử trùng lặp và xử lý dữ liệu cá nhân.
- Manifest, checksum, ngôn ngữ, ngày tạo và phiên bản.
- Train/validation/test split độc lập, không rò rỉ dữ liệu đánh giá.

Không dùng dữ liệu riêng tư, dữ liệu lấy từ người dùng, dữ liệu có bản quyền hoặc dataset chỉ truy cập công khai nếu chưa xác minh quyền xử lý và huấn luyện. Không đưa corpus hoặc checkpoint lớn vào Git. Bộ dữ liệu mẫu hiện tại tại `training-data/om0/` đang ở trạng thái pending-review và bị khóa khỏi huấn luyện.

## Kiểm tra registry

```bash
python library/foundation_models/training_backend_adapter.py status --repo-root .
python -m unittest library/foundation_models/tests/test_training_backend_adapter.py -v
```

Validation chỉ kiểm tra contract và provenance; không tự tải dữ liệu, cài dependency hay khởi chạy training.

## Trạng thái hiện tại

- Mộc Native Model có kiến trúc byte-level, tokenizer, trainer, checkpoint lifecycle và local worker.
- Mộc Native Model khởi tạo ngẫu nhiên; chưa có checkpoint đã huấn luyện và đánh giá để phát hành.
- Sparse-MoE là hướng nghiên cứu bản địa trong `library/foundation_models/om0_hybrid_model.py`; chưa phải runtime mặc định.
- Chưa có corpus pretraining được chứng minh đầy đủ quyền sử dụng và chất lượng.
- Chưa có benchmark đủ căn cứ để tuyên bố năng lực production.

## Nghiệm thu trước phát hành

Một lần huấn luyện chỉ được công nhận khi có mã nguồn và commit, model config, tokenizer ID, dataset manifest, license/provenance review, seed, hardware, optimizer/schedule, token count, training logs, validation metrics, checkpoint SHA-256, safety evaluation và hướng dẫn tái lập.

Các điều kiện nghiệm thu ở trên là tiêu chuẩn áp dụng cho pipeline huấn luyện Mộc.


## Architecture status — canonical runtime boundary

This training document describes an isolated research/training pipeline only. It does not authorize model weights or OM-0 inference in Mộc's canonical cognitive runtime. The current canonical design is deterministic and zero-model-weight; see [MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md](MOC-UNIFIED-COGNITIVE-ARCHITECTURE.md). OM-0 training, checkpoints and inference remain outside the normal Local Agent request path. Do not interpret a training script, random initialization or native worker as a production reasoning capability.
