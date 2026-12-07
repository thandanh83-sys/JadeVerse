# Repository map — hướng dẫn vận hành

## Mục đích

Văn Hiến duy trì hai bản đồ riêng vì chúng mô tả hai lớp khác nhau:

- `docs/repository-file-map.json`: inventory toàn repository và đồ thị tham chiếu tĩnh giữa file/thư mục.
- `data/manifests/system-map.json`: đồ thị dữ liệu văn học, gồm các record, ID và quan hệ giữa record.

Không dùng bản đồ file để thay thế map dữ liệu, và không đưa tài liệu, test hay công cụ phát triển vào manifest cache của PWA chỉ vì chúng tồn tại trong Git.

## Nguồn tạo map

`tools/build_repository_map.py` lấy danh sách file được Git theo dõi qua `git ls-files`. Map ghi:

- File ID chuẩn dạng `file:./relative/path`.
- Directory ID chuẩn dạng `dir:./relative/path`.
- Nhóm chức năng, định dạng, kích thước byte và SHA-256.
- Tham chiếu từ file nguồn đến file/thư mục đích, kèm loại tham chiếu và specifier nguyên gốc.
- Những tham chiếu tĩnh chưa phân giải được.

File map tự liệt kê chính nó, nhưng bỏ kích thước và SHA-256 của chính map để tránh tự tham chiếu.

## Phạm vi kiểm tra tham chiếu

| Loại | Kiểm tra |
|---|---|
| JavaScript / MJS | Import tương đối |
| Python | Import first-party, module cùng thư mục, module OM-0 được test nạp qua model directory |
| Python path | Tên file literal được tham chiếu cùng thư mục khi file đích tồn tại |
| HTML / Web manifest | `src`, `href`, `poster`, `data-src` |
| CSS | `url(...)` và `@import` |
| Markdown | Link, đường dẫn file trong inline code và đường dẫn thư mục |
| JSON | Path literal có tiền tố thư mục/file nội bộ của repository |
| GitHub Actions / lệnh CLI | Path pattern theo workflow và file chạy bởi `python`, `python3`, `node` |

Tên thư mục cũ `runtime/` vẫn được nhận diện như một tiền tố cần kiểm tra. Nếu mã/config còn tham chiếu tới nó sau khi prototype OM-0 đã chuyển sang `experiments/om0/`, strict scan sẽ báo unresolved.

## Cách chạy

Tạo lại map:

```bash
python tools/build_repository_map.py
```

Kiểm tra map đã commit có khớp snapshot hiện tại:

```bash
python tools/build_repository_map.py --check
```

Kiểm tra và thất bại khi còn đường dẫn tĩnh chưa phân giải:

```bash
python tools/build_repository_map.py --strict
python tools/build_repository_map.py --check --strict
```

## CI và cập nhật đường dẫn

- Auto Update Manifests tái tạo các manifest dữ liệu và repository map khi repository có thay đổi, sau đó commit map đã cập nhật lên `main`.
- Validate Data chạy `build_data_map.py --check` và `build_repository_map.py --check --strict`.
- Validate Runtime kiểm tra JavaScript syntax/import, regression tests, Python compile, kiểm thử OM-0 và CLI.
- Khi đổi tên hoặc di chuyển file, phải sửa các import, đường dẫn dữ liệu, workflow, catalog, README và tài liệu có liên quan; không chỉ sửa file map.

## Giới hạn

Map chỉ bao gồm file Git đang theo dõi; không bao gồm `.git/`, file ignore, cache, model weights, checkpoint hoặc corpus local không được commit.

Static scan không chứng minh được các đường dẫn được tạo hoàn toàn bằng phép nối chuỗi, dữ liệu do người dùng nhập, đường dẫn lấy từ môi trường, hoặc tài nguyên được tạo sau khi chương trình chạy. Những đường dẫn đó cần test chức năng/runtime riêng. Kết quả `0 unresolved` chỉ có nghĩa mọi tham chiếu tĩnh trong phạm vi scanner hiện hành đã phân giải được, không phải bảo đảm tuyệt đối mọi đường dẫn động đều đúng.

## Quy ước cấu trúc

- JavaScript: kebab-case; giữ tên entry point/API hiện hành để tránh breaking changes.
- Python: snake_case.
- Tài liệu thông thường: kebab-case; giữ nguyên `REVIEW_CHECKPOINT.md` làm checkpoint điều phối.
- Data: giữ tên và ID đã được hệ thống dữ liệu sử dụng; không đổi tên hàng loạt.
- PWA special files: giữ `index.html`, `manifest.json`, `sw.js` và `.nojekyll` ở root.
- Website runtime: `js/runtime/`; OM-0 research prototype: `experiments/om0/`; kiểm thử tập trung: `tests/`.


## Dấu chân Mộc trên toàn repository

Bản đồ repository còn gắn `mocFootprint` cho **mọi file và thư mục được Git theo dõi**. Mỗi dấu chân khai báo:
- `owner`: chủ thể hệ thống sở hữu trách nhiệm tích hợp (hiện là `moc`).
- `role`: vai trò của file trong Ngọc Thanh (trí tuệ trung tâm, năng lực, engine, dữ liệu, giao diện, điều hướng, kiểm thử, tài liệu...).
- `relation`: cách file kết nối với Mộc.
- `runtime`: trạng thái tham gia (active, data, presentation, automation, development, documentation, experimental...).

Dấu chân là metadata kiến trúc và hợp đồng sở hữu, **không có nghĩa mọi file phải import hoặc thực thi Mộc**. Ảnh, font, CSS, HTML, JSON dữ liệu, workflow và tài liệu thuộc hệ thống theo những vai trò khác nhau. Không thêm import Mộc vào file tĩnh chỉ để tạo liên kết giả.

Quy ước trung tâm:
- `js/ai/moc-master.js`: một bộ điều phối duy nhất.
- `js/ai/capabilities/index.js`: registry canonical của năng lực.
- `js/ai/agents/`: bề mặt tương thích cũ, không phải các actor độc lập.
- `js/search.js`: thuật toán xếp hạng tìm kiếm duy nhất.
- `js/network/data-hub.js`: cung cấp metadata, nội dung và quan hệ; không tạo thuật toán xếp hạng thứ hai.
- `js/router.js`: adapter thực thi điều hướng được tiêm vào Mộc từ bootstrap, không import ngược Mộc.
- `experiments/om0/`: nghiên cứu mô hình tách biệt; không được coi là model runtime production.

