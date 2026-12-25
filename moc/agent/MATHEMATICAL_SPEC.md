# Mộc — đặc tả toán học triển khai (CPU, xác định, không LLM)

Phạm vi: `retrieval.py`, `ranking.py`, `language.py` và `LocalStore` trong `local_agent.py`.
Điểm số chỉ đo độ liên quan truy xuất, tuyệt đối không chấm chất lượng thơ.

## 1. Chuẩn hóa và ngôn ngữ
- Unicode NFD, đổi đ/Đ thành d/D, bỏ dấu Mn, lowercase, chỉ giữ `[a-z0-9\\s]`.
- Stopwords Việt–Anh; từ điển khái niệm `en ↔ vi` chỉ mở rộng query, không sửa nguồn.
- Levenshtein chuẩn hóa `1-distance/max(len(a),len(b))` chỉ chạy khi exact, slug-prefix, title phrase và BM25 đều rỗng; chỉ so ID/title/author/aliases; ngưỡng 0.80; không so body.

## 2. Biểu diễn và BM25
`tf(t,d)=3*tf_title + 2*tf_author + tf_body`; `dl(d)=sum_t tf(t,d)`.
Tập corpus loại `poetry_collection`, do đó N của bộ 254 bài vẫn là 254.
`IDF(t)=ln(1+(N-df(t)+0.5)/(df(t)+0.5))`.
`K(d)=k1*(1-b+b*dl(d)/max(avgdl,1))`.
`TFsat(t,d)=(k1+1)*tf(t,d)/(tf(t,d)+K(d))`.
`BM25(q,d)=sum_{t in unique(query)} IDF(t)*TFsat(t,d)`.
Hằng số: `k1=1.5`, `b=0.75`, `delta_bm25=0.0`. Đây là Okapi BM25; BM25+ lower-bound lift bị tắt.
FTS5 chỉ lọc ứng viên; mọi điểm đều tính bởi Python scorer duy nhất.

## 3. Graph
Chỉ duyệt cạnh `verified=1`. `path_score(p)=gamma^(L-1)*product(weight(e))`, `gamma=0.7`.
Nhiều đường tới một node dùng điểm lớn nhất để tránh cộng dồn số đường. Tie-break: hop tăng, graph score giảm, node ID tăng. Giới hạn 5 seeds, 6 related, 2 hops; shortest path tối đa 3 hops.
`shared_terms` chỉ biểu thị tương đồng từ vựng, không chứng minh ảnh hưởng, tác giả, niên đại hay thể loại.

## 4. Năng lượng và điểm cuối (giữ nguyên mẫu đã khóa)
`m(d)=1+0.5*S_graph+0.25*S_verify`.
`c(q,d)=1.0*S_exact+1.0*S_BM25`.
`E(q,d)=m(d)*c(q,d)^2`.
`Delta_fb=clip(0.5*(good-bad),-3,+3)`.
`S(q,d)=E+2.0*S_graph+0.25*S_verify+Delta_fb`.
Feedback nằm ngoài bình phương và chỉ tác động khi có bằng chứng truy xuất.
Unknown verification=0.0; incomplete=0.3; complete/verified=1.0.
Mẫu khóa: graph=0.70, verification=1, exact=0, BM25=3: m=1.60, E=14.40, S(no feedback)=16.05, S(feedback +0.5)=16.55.

## 5. Tiện ích ổn định
- Stable softmax trừ max chỉ phân bổ ngân sách EvidencePack; không sinh ngôn ngữ.
- RRF, Min–Max, Laplace, tanh và half-life là tiện ích tách biệt; không chèn vào điểm lõi.
- Half-life 30 ngày chỉ phù hợp memory/feedback mutable, không áp dụng cho văn bản canonical.
- Ánh xạ Hoá/Vật lí là tương đồng toán học, không phải mô phỏng thực nghiệm.

## 6. Bảo toàn dữ liệu
Không sửa văn bản gốc, không loại tác phẩm khuyết, không tạo quan hệ văn học từ Jaccard.
Feedback có bảng audit `feedback` và `feedback_targets` UNIQUE `(turn_id,record_id)`; vote lặp cùng lượt thay thế target cũ.