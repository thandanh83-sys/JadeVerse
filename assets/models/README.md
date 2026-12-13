# Mộc Core — Runtime nội bộ

Website Ngọc Thanh hiện dùng Native JavaScript Mộc Core. Thư mục này không chứa và không cần lưu trọng số mô hình.

Không thêm mô hình GGUF, bộ tải Wllama hoặc URL tải mô hình vào runtime production. Các năng lực xử lý ngôn ngữ được triển khai trong mã nguồn nội bộ tại js/runtime/moc-core.js cùng các module NLP, DataHub và năng lực nội bộ do Mộc điều phối.
