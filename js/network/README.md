# Ngọc Thanh — Network Layer

Tài liệu này mô tả các module mạng hiện đang có trong `js/network/`. Phiên bản trong header từng file là nguồn chính xác cho phiên bản từng module; `NetworkLayer.version` là phiên bản facade.

## Cấu trúc

```text
js/network/
├── data-hub.js       # Truy xuất catalogue, chi tiết, metadata và knowledge graph
├── bus.js            # Giao tiếp giữa các tab cùng origin
├── dictionary-db.js  # IndexedDB chuyên biệt cho từ điển Hán Việt
├── index.js          # Facade xuất DataHub, VDBus và MocCapabilityRegistry
└── README.md
```

## 1. DataHub — nguồn truy xuất dữ liệu của ứng dụng

`data-hub.js` cung cấp API truy xuất trên catalogue đã được nạp và chỉ mục toàn cục trong `js/config.js`.

Các nhóm API chính:

- `getMetadata(id)`: lấy metadata của một thực thể theo ID.
- `getDetail(id, options)`: lấy nội dung chi tiết; hỗ trợ `AbortSignal`.
- `getEntity(id, fields)`: lấy thực thể với các trường được yêu cầu.
- `getStructuredGraph(id)` và `getGraph(id)`: lấy quan hệ tác giả–tác phẩm và metadata liên quan. Đồ thị tác giả tách riêng `works` (liên kết `authorId`), `attributedWorks` (quy thuộc truyền thống còn tranh luận), `unverifiedAttributions`, `collections` và `collectiveWorks`; đồ thị tác phẩm cũng trả tác giả quy thuộc, tác giả ứng viên, nhóm tác giả tập thể, chủ thể tuyển chọn và tác phẩm nguồn của đoạn trích.
- `getWorksByAuthor()`, `getWorksByGenre()`, `getWorksByMood()`, `getWorksByTag()`: truy vấn tác phẩm theo quan hệ hoặc metadata.
- `getAuthorsByNationality()` và `getAuthorsByStyle()`: truy vấn hồ sơ tác giả theo thuộc tính.

DataHub kiểm tra ID, nhóm và hình dạng bản ghi trước khi trả dữ liệu. `getWorksByAuthor()` chỉ trả các liên kết `authorId` đủ điều kiện theo chính sách quy thuộc; `authorId` không có `authorshipStatus: "verified"` được mô tả là liên kết theo catalog, không phải xác minh tác quyền độc lập. Quan hệ tranh luận, chờ xác minh, tuyển chọn và tập thể được cung cấp ở các nhóm riêng, không bị gộp thành tác phẩm đơn tác giả.

## 2. VDBus — giao tiếp giữa các tab

`bus.js` ưu tiên `BroadcastChannel`; khi không khả dụng, module có thể dùng sự kiện `storage` của localStorage.

Các chức năng:

- `publish(type, data, to)`: phát thông điệp.
- `subscribe(type, handler)`: đăng ký nhận thông điệp; handler nhận `(data, from, context)`. Hai tham số đầu giữ tương thích ngược; `context` bổ sung `requestId`, `isRequest` và `respond(data)`.
- `request(type, data, to, timeoutMs)`: gửi yêu cầu và nhận phản hồi hoặc `null` khi hết thời gian.
- `respond(requestId, data, to)`: trả lời một yêu cầu.
- `notifyDataUpdate(id)`: thông báo dữ liệu thay đổi.
- `ping()`: kiểm tra khả năng phản hồi của một tab khác.
- `destroy()`: đóng adapter, xóa handler và kết thúc các yêu cầu đang chờ bằng kết quả `null`.

Bus chỉ phục vụ giao tiếp giữa các ngữ cảnh cùng origin; không phải dịch vụ đồng bộ dữ liệu từ máy chủ.

## 3. DictionaryDB — từ điển Hán Việt trong IndexedDB

`dictionary-db.js` quản lý cơ sở dữ liệu:

- Database: `vandao_dictionary_db`.
- Object store: `han_viet`.
- Index: `normalized`.

API công khai:

- `init()`: mở hoặc dùng lại kết nối IndexedDB.
- `importData(dataObject)`: kiểm tra dữ liệu đầu vào rồi nhập trong một giao dịch ghi.
- `getExact(normalizedKeyword)`: tra cứu chính xác.
- `searchPartial(queryNormalized, limit)`: tìm gần đúng với giới hạn kết quả.
- `count()`: đếm số mục.
- `clear()`: xóa dữ liệu từ điển.

Các thao tác bất đồng bộ sẽ reject khi giao dịch thất bại; đầu vào tìm kiếm rỗng trả về kết quả rỗng thay vì mở cơ sở dữ liệu không cần thiết.

Dữ liệu Hán Việt được tải bởi luồng offline trong `js/offline.js` từ `data/van/tu-dien/han-viet.json`, sau đó nhập vào IndexedDB. Từ điển biểu tượng và điển tích được nạp riêng vào RAM bởi `lazyLoadDictionary()` trong `js/config.js`.

## 4. Facade — NetworkLayer

`index.js` xuất:

- `DataHub`
- `VDBus`
- `MocCapabilityRegistry`
- `NetworkLayer` và `bootstrapNetwork()`

`NetworkLayer.bootstrap()` ghi nhận trạng thái tổng quan; `NetworkLayer.debug()` trả về số lượng dữ liệu, agent và trạng thái bus. `DictionaryDB` là module chuyên biệt, được import trực tiếp từ `js/network/dictionary-db.js`.

## 5. Điều kiện và giới hạn

- DataHub cần catalogue và global index được nạp trước khi truy vấn.
- DictionaryDB cần trình duyệt hỗ trợ IndexedDB.
- VDBus cần BroadcastChannel hoặc localStorage cùng khả năng nhận sự kiện storage.
- Các API mạng trong lớp này không tự biến dữ liệu cục bộ thành dữ liệu đã kiểm chứng. Trạng thái nguồn và quy thuộc phải được giữ nguyên từ bản ghi.
- Khi thêm hoặc đổi module, cập nhật facade, kiểm thử tương ứng và workflow kiểm tra import trước khi coi thay đổi là hoàn tất.


## 6. Trích xuất dữ liệu có kiểm soát

DataHub exposes an allowlisted, read-only extraction interface used by AI Trích xuất dữ liệu:

- `getExtractionDatasetSummary()`: dataset availability, loaded state, record counts and sample fields.
- `extractRecords(dataset, options)`: filter by ID, keyword, exact field values, project requested fields and paginate (maximum 500 records per call).
- `extractRecordById(dataset, id, options)`: return one catalogue record by its existing ID.
- `extractDetailById(id, fields, options)`: read a metadata/detail record by ID and report fields not present.
- `validateExtractedRecords(records)`: detect non-object records, missing IDs and duplicate IDs.

Supported datasets are explicitly allowlisted from loaded APP_DATA: works, authors, theory, quotes, genres, genre categories/names, dictionary symbols/điển tích, commentary, fortune settings/advice and contemplative prompts. Returned values are cloned; this interface never writes to APP_DATA and does not fabricate missing values. AI Trích xuất data access remains subject to Mộc's module allowlist and Master Trích xuất.
