# Mộc Chatboard — Bản ghi nền tảng và trạng thái dự án

> Phiên bản tài liệu: 1.0  
> Ngày lập: 2026-12-18  
> Repository: `thandanh83-sys/JadeVerse`  
> Branch lưu tài liệu: `docs/moc-chatboard-2026-12-18`

## 1. Mục đích

Tài liệu này là nguồn ngữ cảnh bền vững để tiếp tục xây dựng Mộc qua nhiều phiên trò chuyện và nhiều lần chạy Gemini/Groq. Mọi tác vụ phát triển, kiểm toán hoặc thay đổi JadeVerse phải đọc tài liệu này trước khi gọi mô hình bên ngoài.

Tài liệu là **bản ghi quyết định và checkpoint**, không phải bản sao nguyên văn toàn bộ lịch sử tài khoản ChatGPT. Nó được tổng hợp từ các đoạn SRT và thông tin dự án đã có trong phiên làm việc ngày 2026-12-18. Những đoạn hội thoại không được cung cấp nguyên văn không được giả định là đã lưu.

## 2. Mục tiêu hiện tại

Xây dựng lại môi trường Mộc theo hướng tối giản, có thể kiểm chứng từng bước:

1. Tạo môi trường mới, độc lập với hệ thống cũ.
2. Kết nối Gemini API và kiểm tra phản hồi thực tế.
3. Kết nối Groq API và kiểm tra phản hồi thực tế.
4. Xây Mộc Coordinator để phân công, đối chiếu, tổng hợp và quản lý trạng thái.
5. Lưu nhật ký, checkpoint, lỗi, lần thử và kết quả.
6. Đọc repository JadeVerse an toàn, ưu tiên chỉ đọc khi kiểm toán.
7. Xuất báo cáo có đường dẫn file, bằng chứng, mức độ chắc chắn và giới hạn.
8. Chỉ thay đổi mã nguồn khi có yêu cầu rõ ràng; làm theo từng file, kiểm thử, dùng branch riêng và Pull Request.

Không sử dụng OpenAI API trong thiết kế hiện tại. ChatGPT Free được sử dụng qua giao diện web để con người đưa báo cáo vào, yêu cầu đánh giá và nhận hướng dẫn sửa đổi. ChatGPT Free không phải endpoint API để Gemini/Groq gọi hoặc để Mộc điều khiển trực tiếp.

## 3. Kiến trúc và ranh giới trách nhiệm

### 3.1 Mộc bên ngoài — công cụ phát triển

- **Mộc Coordinator:** chủ trì nhiệm vụ, quản lý trạng thái, điều phối hai API, ghi nhật ký và tổng hợp.
- **Gemini API:** phân tích độc lập theo nhiệm vụ được giao.
- **Groq API:** phản biện, kiểm tra chéo và tìm điểm thiếu nhất quán.
- **ChatGPT Free web:** đánh giá kết quả qua thao tác của người dùng; không được coi là API tự động.
- **GitHub:** lưu trữ, versioning, branch và Pull Request.

Gemini và Groq là các dịch vụ hỗ trợ phát triển/kiểm toán. Chúng không tự trở thành chủ thể điều phối của JadeVerse.

### 3.2 Kiến trúc JadeVerse phải được bảo toàn

Theo README và tài liệu kiến trúc hiện có:

- Mộc là AI trưởng và bộ điều phối duy nhất.
- Tám nhóm chuyên môn nằm dưới quyền Mộc.
- AI Điều phối là broker do Mộc sở hữu, không phải AI trưởng thứ hai.
- Native Mộc Core của website GitHub Pages dùng JavaScript nội bộ, DataHub và RAG.
- Website không gọi API suy luận AI từ xa.
- Runtime native cục bộ của Mộc không đồng nghĩa runtime của GitHub Pages.
- Không tự ý thay thế Native Mộc Core bằng Gemini/Groq hoặc thêm remote inference vào website.

Tài liệu nền tảng cần đối chiếu:
- `README.md`
- `docs/moc-ai-ecosystem.md`
- `docs/ai-collaboration-protocol.md`
- `docs/ai-routing-architecture.md`
- `moc/native/om0/README.md`

Nếu các tài liệu trên thay đổi, phải đọc phiên bản hiện tại trong branch đang làm việc trước khi đề xuất thay đổi kiến trúc.

## 4. Quy tắc bắt buộc trước mỗi tác vụ gọi API

Mỗi **tác vụ** sử dụng Gemini hoặc Groq phải thực hiện preflight theo thứ tự:

1. Xác định repository root và branch/commit đang dùng.
2. Đọc toàn bộ file `docs/moc/CHATBOARD.md`.
3. Tạo mã nhiệm vụ duy nhất và ghi mục tiêu, phạm vi, chế độ quyền (read-only hoặc write-authorized).
4. Đọc danh mục skill mà Mộc thực sự có quyền truy cập.
5. Chọn và nạp **tất cả skill phù hợp với loại nhiệm vụ hiện tại**; ghi rõ skill nào đã nạp và vì sao.
6. Đọc các tài liệu kiến trúc hoặc file nguồn liên quan trực tiếp.
7. Kiểm tra API key tồn tại mà không in giá trị key; kiểm tra model và endpoint được cấu hình.
8. Gửi yêu cầu cho API kèm mục tiêu, giới hạn, phiên bản chatboard/checkpoint và bằng chứng cần trả về.
9. Kiểm tra phản hồi, lưu trạng thái thành công/thất bại/partial và ghi log đã loại bỏ bí mật.
10. Cập nhật checkpoint sau khi tác vụ kết thúc.

Nếu chatboard, skill bắt buộc, cấu hình hoặc dữ liệu nguồn không đọc được, tác vụ phải dừng trước khi gọi API và ghi rõ lỗi. Không được âm thầm chạy với ngữ cảnh rỗng hoặc dùng một checkpoint cũ mà không báo.

Với retry của cùng một tác vụ, dùng cùng task ID và cùng snapshot chatboard/skill đã ghi nhận; nếu nội dung chatboard thay đổi, tạo snapshot/hash mới và ghi rõ.

## 5. Quy tắc sử dụng skill

“Dùng tất cả skill” được hiểu là **dùng tất cả skill có liên quan và có thể truy cập được cho nhiệm vụ**, không phải nạp mọi skill bất kể lĩnh vực. Nạp tất cả skill không liên quan có thể làm tăng chi phí, gây nhiễu chỉ dẫn và tạo xung đột.

Mộc chỉ được dùng skill mà:
- Có định nghĩa và nội dung thực tế trong thư mục skill được cấu hình hoặc nguồn tích hợp được phép.
- Đã đọc nội dung skill trước khi áp dụng.
- Có phạm vi phù hợp với nhiệm vụ.
- Không vượt quyền của API hoặc công cụ đang chạy.

Skill nội bộ của ChatGPT hoặc plugin chỉ khả dụng trong môi trường ChatGPT không tự động trở thành skill của Mộc/Gemini/Groq. Muốn Gemini/Groq sử dụng một quy trình, phải đóng gói hướng dẫn đó thành tài liệu/skill mà Mộc có thể đọc và gửi trong context. Không tuyên bố đã dùng skill nếu chưa thực sự nạp nó.

Mỗi báo cáo phải có mục `Skills loaded`: tên skill, phiên bản/hash nếu có, mục đích sử dụng và trạng thái nạp.

## 6. Bằng chứng, kiểm định và xử lý lỗi

- Tách biệt dữ kiện nguồn, suy luận, giả thuyết và điều chưa xác minh.
- Mọi phát hiện về mã nguồn phải ghi đường dẫn, symbol/đoạn liên quan và cách tái hiện hoặc lệnh kiểm thử.
- Không tuyên bố “đã kiểm tra toàn bộ” nếu chỉ quét một phần.
- Không tuyên bố “không còn lỗi” chỉ vì một lần chạy thành công.
- Khi Gemini và Groq bất đồng, giữ cả hai lập luận; Mộc phải yêu cầu bằng chứng hoặc đánh dấu chưa kết luận.
- Khi một bước thất bại, lưu kết quả đã có với trạng thái `partial`, ghi lỗi và dừng chuỗi phụ thuộc.
- Không tự bịa tên model, phiên bản, kết quả test, file, commit hoặc trạng thái CI.
- Không sửa dữ liệu gốc trong tác vụ chỉ đọc.

Không hệ thống nào có thể bảo đảm tuyệt đối không phát sinh lỗi. Mục tiêu là phát hiện sớm, khoanh vùng, tái hiện và phục hồi có kiểm soát.

## 7. Bảo mật

- API key chỉ lưu trong biến môi trường hoặc file cấu hình bí mật nằm ngoài Git.
- Bắt buộc ignore `.env`, token, credential, log nhạy cảm và file bí mật.
- Không ghi API key, cookie, access token hoặc dữ liệu đăng nhập vào chatboard, prompt, log, report hay commit.
- Log chỉ ghi tên provider, model, task ID, thời điểm, thời lượng nếu đo được, trạng thái và mã lỗi đã làm sạch.
- Không dùng cookie đăng nhập ChatGPT hoặc endpoint nội bộ để giả lập ChatGPT Free thành API.
- Không gửi dữ liệu riêng tư/nhạy cảm lên Gemini hoặc Groq nếu chưa có căn cứ quyền sử dụng và cấu hình phù hợp.

## 8. Quy tắc GitHub và thay đổi JadeVerse

- Không xóa, reset, force-push hoặc ghi đè hàng loạt.
- Không sửa trực tiếp `main` trong quy trình phát triển thông thường.
- Tạo branch riêng cho từng nhóm thay đổi.
- Đọc file hiện tại trước khi sửa; cập nhật theo SHA/version hiện tại.
- Sửa từng nhóm nhỏ, chạy test/validator liên quan, ghi kết quả.
- Tạo Pull Request để người dùng xem xét; không tự merge.
- Giữ nguyên triết lý, kiến trúc và quy tắc dữ liệu hiện có trừ khi người dùng phê duyệt thay đổi kiến trúc rõ ràng.

## 9. Nhật ký và checkpoint cần duy trì

Mỗi lần chạy cần lưu tối thiểu:

- `task_id`, thời điểm và mục tiêu.
- Repository, branch và commit.
- Chatboard path, hash và thời điểm đọc.
- Skill đã nạp và trạng thái nạp.
- Provider, model và trạng thái kết nối (không có bí mật).
- File đã đọc, file đã sửa và file chưa kiểm tra.
- Lệnh kiểm thử đã chạy cùng kết quả thực tế.
- Phát hiện, bằng chứng, mức độ tin cậy và giới hạn.
- Lỗi, retry, bước tiếp theo và người cần quyết định.

Các file trạng thái khuyến nghị trong workspace Mộc:
- `PROJECT-STATE.md`: trạng thái hiện tại và bước kế tiếp.
- `RUN-LOG.jsonl`: sự kiện theo từng lần chạy.
- `reports/<task_id>/`: báo cáo theo nhiệm vụ.
- `skill-index.json`: danh mục skill có thể nạp và nguồn của chúng.

Không lưu API key trong các file trên.

## 10. Trạng thái dự án tại thời điểm lập chatboard

| Hạng mục | Trạng thái đã biết |
|---|---|
| Repository JadeVerse | `thandanh83-sys/JadeVerse` |
| Branch lưu chatboard | `docs/moc-chatboard-2026-12-18` |
| README và hai tài liệu kiến trúc | Đã đọc để xác nhận ranh giới kiến trúc |
| Chatboard trong repository | Đang được tạo trên branch riêng |
| Tạo API key Gemini mới | Chưa xác nhận |
| Tạo API key Groq mới | Chưa xác nhận |
| Dựng lại môi trường Mộc | Chưa thực hiện trong checkpoint này |
| Mã preflight bắt buộc đọc chatboard | Chưa triển khai trong mã Mộc |
| Loader nạp skill liên quan | Chưa triển khai |
| Kiểm toán JadeVerse từ môi trường Mộc mới | Chưa thực hiện |
| Sửa mã nguồn hoặc merge `main` | Chưa thực hiện |

Không được chuyển trạng thái “chưa xác nhận/chưa thực hiện” thành “hoàn thành” nếu chưa có log hoặc kết quả kiểm chứng.

## 11. Việc tiếp theo

1. Hoàn tất lưu chatboard trên branch riêng và xác minh URL.
2. Giữ nguyên hệ thống cũ làm bản dự phòng; không xóa trước khi môi trường mới hoạt động.
3. Tạo API key mới riêng cho Gemini và Groq; lưu cục bộ, không gửi vào chat.
4. Tạo Mộc Core tối giản với preflight bắt buộc đọc chatboard và skill loader.
5. Kiểm thử từng provider riêng, sau đó kiểm thử phối hợp và nhật ký.
6. Chỉ khi các bước trên đạt mới kết nối repository và chạy audit read-only.
7. Sau mỗi giai đoạn, cập nhật file này hoặc checkpoint liên quan bằng một thay đổi có kiểm chứng.

---

## 12. Lệnh điều hành chuẩn cho mọi AI tham gia

Bạn đang hỗ trợ phát triển Mộc và JadeVerse. Trước khi làm bất kỳ tác vụ nào, hãy đọc `docs/moc/CHATBOARD.md`, các tài liệu kiến trúc được nêu ở trên và tất cả skill phù hợp mà bạn thực sự có quyền truy cập. Tuân thủ ranh giới kiến trúc, bảo mật, quyền ghi và quy trình kiểm thử. Không đoán trạng thái. Báo cáo bằng chứng, file, lệnh đã chạy, kết quả, giới hạn và bước tiếp theo. Nếu thiếu chatboard, skill hoặc nguồn cần thiết, dừng tác vụ phụ thuộc và báo chính xác phần còn thiếu.
