---
title: JadeVerse Mộc
emoji: 🌿
colorFrom: green
colorTo: gray
sdk: static
pinned: false
---

# JadeVerse Mộc — Local Agent Console

Giao diện hỏi đáp tĩnh của Mộc. Trang được phục vụ bởi Hugging Face Spaces, nhưng **Python Agent và dữ liệu vẫn chạy trên máy của bạn**.

## Kết nối local runtime

Từ bản checkout đáng tin cậy của repository chính [JadeVerse](https://github.com/thandanh83-sys/JadeVerse), chạy PowerShell:

```powershell
.\Start-Moc-Agent.ps1 -Serve -Supervise -AllowedOrigin "https://dhains-jadeverse-moc.hf.space"
```

Giữ cửa sổ terminal đang chạy. Mộc sẽ bind duy nhất vào `127.0.0.1:8765`, đồng bộ dữ liệu local và chỉ cấp session token cho origin Space được chỉ định.

Sau đó mở tab **Mộc Local Console** ở trang Space này và nhấn **Kết nối Mộc local**.

## Ranh giới bảo mật và dữ liệu

- Trình duyệt gọi trực tiếp `http://127.0.0.1:8765`; câu hỏi không được gửi lên backend Hugging Face.
- Session token chỉ nằm trong bộ nhớ của tab, không ghi vào localStorage/cookie và không hiển thị trong giao diện.
- CORS Origin allow-list phải khớp chính xác với URL Space ở trên.
- Không bind server vào `0.0.0.0`, không mở port forwarding và không chia sẻ session token.
- Space không host SQLite, kho văn học, model weights hay inference server.
- Không huấn luyện trọng số, không gọi API AI bên ngoài; Mộc giữ deterministic RAG + DataHub.

## Nguồn mã và dữ liệu kỹ thuật

- Canonical source: https://github.com/thandanh83-sys/JadeVerse
- Private source mirror: https://huggingface.co/dhains/JadeVerse-Moc
- Private diagnostics snapshot: https://huggingface.co/datasets/dhains/JadeVerse-Data

## Giới hạn đã biết

Giao diện này chỉ gửi truy vấn tới Local Agent. Nó không biến các cạnh Graph chưa xác minh thành tri thức, không thay thế review benchmark 1.000 case và không tuyên bố semantic entailment đã được chứng minh.
