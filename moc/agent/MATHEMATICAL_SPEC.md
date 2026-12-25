# Mộc Store v1.2-FINAL-MASTER

**Trạng thái đặc tả:** FROZEN  
**Runtime mục tiêu:** Python 3.12 Standard Library + SQLite/FTS5  
**Ràng buộc:** Offline 100%; 0 LLM; 0 GPU; 0 trọng số học.  
**Phạm vi:** truy xuất, kiểm chứng và xếp hạng bằng chứng văn bản; không sinh văn bản và không chấm chất lượng văn học.

> Đây là đặc tả triển khai đã được hiệu chỉnh để không mâu thuẫn với schema và runtime JadeVerse đang tồn tại. Dữ liệu văn học tiếp tục nằm trong bảng knowledge hiện hữu; không tạo thêm bảng corpus records trùng lặp.

## 1. Nguyên tắc không được thay đổi

1. Cùng corpus, query, cấu hình và thời điểm tham chiếu thì kết quả phải tất định.
2. FTS5 chỉ tạo tập ứng viên. Mọi điểm lexical do Python tính bằng một scorer duy nhất.
3. N, df và avgdl lấy trên toàn corpus, không lấy trên tập ứng viên.
4. Mọi cạnh đồ thị dùng trong truy xuất phải có verified=1.
5. source_quality, Q_verify và completeness là ba tín hiệu khác nhau.
6. Q_verify chỉ nhân một lần trong S_final; không đưa vào M(d).
7. S_exact là exact-anchor nằm ngoài tích Q_verify × C.
8. S_lev là tín hiệu bằng chứng, có bitmask riêng và được tính trong S_non_exact.
9. Delta_fb không nằm trong R², E_rel hoặc S_non_exact.
10. Văn bản nguồn, provenance, ID và bài thơ khuyết phải được giữ nguyên.
11. internal_files là kho kiểm kê mã nguồn tách biệt; không được dùng làm bằng chứng văn học.
12. Migration v1.2 cập nhật schema tại chỗ, không nhân đôi corpus.

## 2. Kiến trúc mô-đun

| Tệp | Trách nhiệm |
|---|---|
| moc/agent/store.py | Công thức, hằng số, BM25-MML, quality, flags, hash, SimHash, time decay, energy, S_ret, S_final, feedback, EvidencePack |
| moc/agent/language.py | Unicode NFD, ASCII-fold, stopwords VI/EN, tokenization, EN→VI expansion, bigrams |
| moc/agent/retrieval.py | SQLite schema phụ trợ, FTS5 candidates, corpus stats, exact/Lev candidates, typed graph, BFS, pipeline |
| moc/agent/local_agent.py | Migration knowledge, SQLite UDFs/triggers, ingest, memory, feedback audit, gọi pipeline |
| moc/agent/ranking.py | Facade tương thích cho các API ranking |
| moc/agent/reasoning.py | Trace giải thích các bước, evidence IDs, đường đi và breakdown |
| tests/test_moc_retrieval.py | Golden/regression tests về công thức và retrieval |
| tests/test_moc_local_agent.py | Kiểm thử agent, ingestion, feedback, bảo mật và tích hợp |

store.py là mô-đun công thức chuẩn. Retrieval và LocalStore sử dụng các hàm tại đây, không duy trì bản sao scorer riêng.

## 3. Chuẩn hóa và truy vấn

### 3.1 Normalize

1. Thay đ → d, Đ → D.
2. Unicode NFD.
3. Bỏ ký tự Unicode category Mn.
4. Lowercase.
5. Thay mọi ký tự ngoài [a-z0-9 whitespace] bằng dấu cách.
6. Strip khoảng trắng đầu/cuối.

Ví dụ: Đại Việt → dai viet; nhan-trân! → nhan tran; !!! → chuỗi rỗng.

### 3.2 Tokenize

T(s) là tập token trong normalize(s), giữ token có độ dài từ 2 và không thuộc stopwords Việt–Anh. Token một ký tự bị loại. Query rỗng sau normalize trả danh sách rỗng ngay; query có q_norm nhưng Q rỗng chỉ chạy exact path.

### 3.3 Mở rộng Anh–Việt một chiều

expand_en_vi chỉ thực hiện EN→VI:

| English token | Vietnamese expansion |
|---|---|
| author | tac, gia |
| poem | tho |
| incomplete | khuyet, cau |
| complete | day, du |
| genre | the, loai |
| edition | phien, ban |
| status | trang, thai |

Query author poem mở rộng thành author tac gia poem tho. Query tác giả được chuẩn hóa thành tac gia và không mở rộng ngược về English.

Q_bigram là các cặp token liên tiếp của query gốc trước khi mở rộng. Bigrams chỉ dùng tạo FTS5 phrase candidates; không cộng thêm vào BM25.

## 4. BM25-MML — saturation độc lập từng trường

### 4.1 IDF

IDF(t) = ln(1 + (N - df(t) + 0.5)/(df(t) + 0.5)).

- N: số bản ghi corpus được tính vào retrieval, bỏ metadata-only poetry_collection.
- df(t): số bản ghi corpus có token t xuất hiện trong ít nhất một trường title, author, body.
- N, df, avgdl_title, avgdl_author, avgdl_body được tính trên toàn corpus.
- Quốc Âm Thi Tập có N=254 khi chỉ xét 254 bản ghi bài thơ, không tính node metadata của tập.

### 4.2 Michaelis–Menten theo trường

Với f thuộc {title, author, body}:

Km_f(d) = k1 × (1 - b + b × dl_f(d)/max(avgdl_f,1.0))

TFsat_f(t,d) = (k1+1) × tf_f(t,d)/(Km_f(d)+tf_f(t,d))

tf_f được đếm riêng ở mỗi trường. dl_f là số token của trường đó. Không gộp TF thô của cả ba trường trước khi bão hòa.

### 4.3 Điểm BM25

S_BM25(q,d) = tổng trên t thuộc Q của IDF(t) × (3×TFsat_title + 2×TFsat_author + TFsat_body).

Hằng số: BM25_K1=1.5, BM25_B=.75, W_FIELD_TITLE=3, W_FIELD_AUTHOR=2, W_FIELD_BODY=1.

**Quy tắc candidate/scoring:**
- FTS5 thực hiện OR search trên query terms và phrase query trên Q_bigram.
- FTS5 chỉ lọc C0; không dùng điểm bm25() của FTS5.
- Python tính N/df/avgdl trên corpus trước khi lọc điểm theo candidate IDs.
- FTS5 và fallback gọi cùng bm25_mml_scores().
- Q rỗng thì S_BM25=0; exact path vẫn hoạt động.

## 5. Exact, Jaccard và Levenshtein

### 5.1 Exact

S_exact(q,d):
- 0 nếu q_norm rỗng.
- 5 nếu q_norm bằng id_norm hoặc title_norm.
- 2 nếu q_norm không rỗng và là substring của title_norm.
- 0 trong các trường hợp còn lại.

id_norm là normalize(id), không phải ID raw. Query rỗng không được substring-match mọi title.

### 5.2 Jaccard

J(q,d) = |Q ∩ D_meta| / max(|Q ∪ D_meta|,1).

D_meta = T(title || author || aliases). Không dùng body. Jaccard được ghi trong ranking breakdown và dùng để đánh giá lexical overlap/điều kiện shared_terms; đặc tả không quy định trọng số cộng trực tiếp Jaccard vào S_final, vì vậy không tự thêm hạng điểm này.

### 5.3 Levenshtein fallback

Sim_lev(a,b) = 1 - d_lev(a,b)/max(|a|,|b|,1).

Tập metadata X(d) gồm ID, title, author và từng alias riêng lẻ sau normalize; bỏ chuỗi rỗng. Alias dạng chuỗi phân tách bằng | được split trước khi so.

sim*(q,d) là similarity lớn nhất giữa q_norm và từng phần tử không rỗng trong X(d).

S_lev(q,d) = 2 × sim* nếu sim* ≥ .80; nếu không thì 0.

Điều kiện chạy: S_exact=0, S_BM25<EPS, Q khác rỗng. Khi FTS5 không tạo candidate (C0 rỗng), B11 yêu cầu quét toàn corpus để tìm Levenshtein candidates. Lev-only là bằng chứng hợp lệ (bit 6).

## 6. Đồ thị typed và BFS

### 6.1 Node/edge types

Node types: record, author, genre, edition, status.

Edge types: author_of, written_by, in_genre, has_edition, variant_of, next_poem, prev_poem, has_status, shared_terms.

Trọng số mặc định:

| Edge | Weight |
|---|---:|
| author_of, written_by | 1.0 |
| variant_of | 0.9 |
| has_edition | 0.8 |
| in_genre | 0.7 |
| has_status | 0.6 |
| next_poem, prev_poem | 0.4 |
| shared_terms | Jaccard(title+aliases) |

Chỉ duyệt cạnh verified=1. Cạnh tác giả phải dựa metadata ID hoặc khai báo works[] rõ ràng, có trạng thái verified. ID mơ hồ không được liên kết.

### 6.2 Shared terms

Tập token dùng để so hai bản ghi là title + aliases, tuyệt đối không gồm author hoặc body.

Điều kiện: J(Tu,Tv) ≥ .12 và |Tu ∩ Tv| ≥ 2. Cạnh ghi chú rõ đây chỉ là lexical overlap, không phải khẳng định quan hệ văn học.

### 6.3 BFS và path scoring

Với đường đi p có L cạnh:

path_score(p) = gamma^(L-1) × product(weight(e)), gamma=.7.

path_id(p) = tuple(e.id for e in p), giữ nguyên traversal order.

S_graph(v) là tổng điểm của tối đa ba đường tốt nhất, sort theo (-path_score,path_id).

- Mỗi seed có một visited set riêng, được cập nhật khi một node được phát hiện.
- Seed không được đưa trở lại danh sách reached records: S_graph(seed)=0.
- Mặc định H=2. Nếu query match quan he, relationship, path, hoặc số seed từ 2 trở lên, H=3.
- Direct exact identity (S_exact=5 trên ID/title) không fan-out sang graph neighbors; đây là chế độ tra cứu định danh, không phải truy vấn quan hệ.
- MAX_GRAPH_SEEDS=5, MAX_RELATED_RECORDS=6, GRAPH_TOP_K_PATHS=3, GRAPH_SHORTEST_MAX_HOPS=3.
- Traversal phải đi qua mọi node type hợp lệ. Chỉ lọc src_type=record sẽ làm đứt đường hai hop qua node author.
- Khi không có đường verified: thông báo chính xác “chưa tìm thấy quan hệ được kiểm chứng”.

## 7. Score0, thời gian, năng lượng và ranking

### 7.1 Score0 và seeds

Trên tập C1 trước BFS:

score0(d) = norm_C1(S_exact) + norm_C1(S_BM25) + norm_C1(S_lev).

Chọn tối đa 5 seeds bằng (-Q10(score0,6), id). Không dùng tập C sau BFS để chuẩn hóa score0.

### 7.2 Time decay

Delta_t = max(0,(now-updated_at)/86400) nếu updated_at hợp lệ; ngược lại Delta_t=0.

D_time = 2^(-Delta_t/30).

Timestamp tương lai cho D_time=1.0; invalid hoặc None cũng cho 1.0. Time decay chỉ áp dụng metadata freshness/memory, không thay đổi văn bản canonical.

### 7.3 Energy

M(d) = source_quality(d) × D_time(d).

R(q,d) = norm_C(S_BM25(q,d) + .5×S_graph(q,d)).

E_rel(q,d) = M(d) × R(q,d)^2.

Q_verify không nằm trong M; nó chỉ được nhân đúng một lần ở final rank. Đây là sửa lỗi double-count B3.

### 7.4 Non-exact và điểm chẩn đoán

S_non_exact = norm_C(S_BM25) + 2×norm_C(S_graph) + .5×norm_C(E_rel) + norm_C(S_lev).

S_ret = S_exact + S_non_exact.

S_ret là điểm chẩn đoán, không dùng thay cho S_final.

### 7.5 Verification/completeness

Q_verify: verified 1.0, unverified .6, disputed .3 (disputed được ưu tiên nếu nhiều trường mâu thuẫn).

C: complete 1.0, incomplete .3, unknown .1.

Source quality:
- canonical 1.0
- verified_secondary .85
- manuscript .6
- uncertain .4
- mặc định .7

Giá trị numeric explicit trong metadata nếu hợp lệ trong (0,1] được giữ; nếu không, ánh xạ quality level; thiếu metadata dùng .7.

### 7.6 Feedback và final score

raw_fb = clamp(sum(good)-sum(bad), -20, 20), aggregate across turns.

Delta_fb = 3 × tanh(raw_fb/5).

raw_final = S_exact + S_non_exact × Q_verify × C + Delta_fb.

S_final = 0 nếu không có evidence; nếu có evidence thì max(0,raw_final).

Feedback có UNIQUE(turn_id,record_id) ở bảng target. Audit log giữ lịch sử vote. Vote mới cùng turn/record thay target hiệu lực nhưng không xóa dòng audit. Rollback xóa audit theo thời gian rồi tái dựng target hiệu lực từ audit còn lại. Không cập nhật văn bản hoặc metadata văn học từ feedback.

## 8. Bitmask hai lớp

| Bit | Mask | Tên | Lớp |
|---:|---:|---|---|
| 0 | 1 | FLAG_VERIFIED | static |
| 1 | 2 | FLAG_COMPLETE | static |
| 2 | 4 | FLAG_INCOMPLETE | static |
| 3 | 8 | FLAG_EXACT_HIT | dynamic |
| 4 | 16 | FLAG_BM25_HIT | dynamic |
| 5 | 32 | FLAG_GRAPH_HIT | dynamic |
| 6 | 64 | FLAG_LEV_FALLBACK | dynamic |
| 7 | 128 | FLAG_HAS_FEEDBACK | static |

MASK_EVIDENCE=120=8+16+32+64.

has_evidence iff (flags_dynamic & 120) != 0. Feedback không phải evidence; chỉ vote không thể tạo S_final khác 0. FLAG_COMPLETE và FLAG_INCOMPLETE loại trừ nhau.

## 9. Lượng tử hóa, sort và EvidencePack

Q10(x,k):
- NaN/Inf → 0.0.
- Còn lại round(x×10^k)/10^k theo round-half-even.
- k=6 nội bộ; k=2 hiển thị.

Sort: (-Q10(S_final,6), id).

Softmax top-K, K≤8: p_i=exp(s_i-s_max)/sum(exp(s_j-s_max)); budget_i=max(1,floor(800*p_i)). Empty top trả []; không chia 0. Do floor và min 1, tổng budget không nhất thiết đúng 800.

## 10. Schema SQLite đã triển khai

JadeVerse đã có bảng knowledge, turns, feedback, feedback_targets, preferences, security_events, internal_files. v1.2 mở rộng knowledge tại chỗ, không tạo bảng records trùng nội dung.

Metadata columns được migration thêm:
id_norm, title_norm, aliases, genre, edition, status, completeness, source_quality, updated_at, sha256, simhash64, flags_static, has_feedback.

Các index: status, completeness, updated_at, id_norm, title_norm.

Graph tables:
- graph_nodes(node_id,node_type,display_name).
- graph_edges(edge_id,src_type,src_id,dst_type,dst_id,rel_type,weight,evidence_note,verified).
- edge_id được gán ổn định theo thứ tự key đã sort khi rebuild; path ID giữ traversal order.
- relations cũ được giữ làm compatibility table; adjacency v1.2 dùng graph_edges.

FTS5 và triggers:
- knowledge_fts là internal-content FTS5 để tương thích dữ liệu cũ.
- Ba trigger trg_knowledge_fts_insert, trg_knowledge_fts_delete, trg_knowledge_fts_update đồng bộ insert/delete/update.
- Metadata có ba trigger trg_knowledge_insert, trg_knowledge_meta, trg_knowledge_flags.
- Trigger gọi SQLite UDF được đăng ký trên mỗi kết nối LocalStore: moc_norm, moc_sha256, moc_simhash64, moc_status, moc_completeness, moc_quality, moc_aliases, moc_genre, moc_edition, moc_updated_at, moc_flags_static.

**Portability:** SQLite trigger không gọi trực tiếp placeholder Python như :norm_fn(...). Triển khai đăng ký UDF rồi dùng tên SQL moc_*; kết nối ứng dụng cần đăng ký UDF trước khi trigger được kích hoạt.

Corpus stats:
corpus_stats(key,value) cache N, avgdl_title, avgdl_author, avgdl_body, df:<term>. Cache được rebuild từ corpus, không tính từ candidate subset. Nếu thiếu hoặc N lệch, retrieval rebuild trước scoring.

Feedback:
feedback giữ audit log legacy; feedback_targets giữ một target có hiệu lực cho mỗi (turn_id,record_id). Cách này bảo toàn API/feedback history hiện có mà vẫn thực thi uniqueness ở tầng target.

## 11. Pipeline 11 bước

1. Normalize query; q_norm rỗng thì trả rỗng.
2. Tokenize, EN→VI expansion, bigrams.
3. Tạo C0 từ FTS5 OR + phrase, cộng exact ID/title path. Nếu C0 rỗng và Q khác rỗng, B11 mở rộng scan toàn corpus.
4. Tính exact, BM25-MML bằng corpus stats, Jaccard và Lev đủ điều kiện trên C1.
5. Min-max exact/BM25/Lev trên C1; tính score0 và chọn top5 seeds, tie theo ID.
6. Detect H=2/3; BFS verified-only, visited per seed; tính path score và top3 sum.
7. Tạo C=C1 ∪ reach; seed có graph score 0; chuẩn hóa BM25, graph, Lev, combined resonance.
8. Tính M, R, E_rel, S_non_exact, S_ret.
9. Tính dynamic flags và evidence gate; tính feedback, Q, C và final clamp.
10. Sort (-Q10(S_final,6), id); lấy top8 và related tối đa 6. Nếu không có score dương, trả empty.
11. Stable softmax ngân sách EvidencePack top8, B=800.

## 12. Xử lý biên bắt buộc

| Tình huống | Hành vi |
|---|---|
| q_norm rỗng | Trả rỗng |
| Q rỗng, q_norm nonempty | Chỉ exact path; bỏ BM25, graph, Lev |
| C0 rỗng, Q nonempty | Full-corpus Lev fallback |
| P(v) rỗng | S_graph=0 + thông điệp no verified relationship |
| v là seed | S_graph=0 |
| no evidence | S_final=0, bỏ qua cả positive feedback |
| top empty/all final zero | Trả empty |
| updated_at invalid/None | D_time=1 |
| updated_at tương lai | clamp delta days về 0, D_time=1 |
| Q10 NaN/Inf | 0 |
| raw_final âm | clamp final về 0 |
| tie score | sort ID tăng dần |

## 13. Các lỗi đã đóng và điểm cần phân biệt

B1–B11:
- B1 mask evidence sửa 56→120 để bit Levenshtein được tính là evidence.
- B2 BFS visited per seed nên seed không có path quay lại chính nó.
- B3 bỏ Q_verify khỏi M, chỉ nhân Q ở final.
- B4 q_norm rỗng không exact-match.
- B5 clamp delta time âm.
- B6 bỏ candidate Levenshtein rỗng.
- B7 trigger flags cập nhật status/completeness/feedback.
- B8 timestamp invalid/None fallback D_time=1.
- B9 Q10 guard NaN/Inf.
- B10 score0 min-max trên C1 trước BFS.
- B11 full-corpus Lev fallback khi C0 rỗng và Q có token.

G1–G23:
- G1 corpus-wide N/df/avgdl.
- G2 id_norm normalized.
- G3 alias Levenshtein từng alias đơn.
- G4 feedback sum across turns, clamp [-20,20].
- G5 related output cap 6.
- G6 path mode H=3 theo query phrase hoặc ≥2 seeds.
- G7 path score tie-break bằng path ID.
- G8 SimHash weight raw tf.
- G9 KL vocabulary là union Q và T(d); helper nhận phân phối xác suất đã chuẩn hóa.
- G10 title-only Jaccard .5 chỉ là candidate diagnostic, không tự tạo verified variant edge.
- G11 Q empty bỏ BM25/graph/Lev.
- G12 score0 scale [0,1].
- G13 escape delimiter | thành \|.
- G14 Bloom p_FP=.01; helper sizing, không hot path.
- G15 trigger metadata/index invalidation.
- G16 norm BM25 và norm combined resonance độc lập.
- G17 S_ret diagnostic; S_final ranking.
- G18 empty token set trả rỗng.
- G19 path_id giữ traversal order.
- G20 Q empty nhưng exact>0 vẫn exact lookup.
- G21 EN→VI only.
- G22 softmax empty trả [].
- G23 final-score tie-break ID.

### Hiệu chỉnh ví dụ/mô tả để đúng toán

1. nhan-tran normalize thành nhan tran; nếu ID/title là nhan tran, đây là exact=5, không phải Lev-only. Case Lev-only thích hợp là nhan-traan, cho similarity 0.9 và S_lev=1.8 với title/id nhan tran.
2. 3*tanh(-1/5) xấp xỉ -0.5921; không phải -0.5925.
3. Nếu good=bad=0 thì Delta_fb=0; ví dụ có Delta_fb=+.5 phải được xem là input minh họa độc lập, không suy ra từ 0 good/0 bad.
4. Với query không rỗng, Levenshtein similarity với chuỗi rỗng là 0; B6 vẫn là defensive để loại candidate rỗng.
5. BFS phải cho phép đi qua author/genre/edition/status nodes. Chỉ đọc edge có src_type=record không thể đi từ record→author→record.
6. SQL trigger dùng SQLite UDF đã đăng ký; không dùng placeholder Python như SQL function.
7. shared_terms là lexical overlap tính được, không phải facts về quan hệ văn học.
8. variant_title_jaccard, Bloom sizing và KL là helper/diagnostic; không tự thêm vào điểm final hoặc hot path.
9. Q_bigram lọc phrase candidates trong FTS5, không được tính thành term bổ sung trong công thức BM25-MML.

## 14. Helper Tin học/Thông tin

- information_content_bits: IDF quy đổi sang bit; tương đương IDF/ln(2).
- information_content_hartleys: quy đổi sang hartley (base-10).
- sha256_record: SHA-256 trên ID/title/author/body với delimiter escape.
- simhash64, simhash_similarity: SimHash 64-bit deterministic, weight token frequency; signed int64 representation khi lưu SQLite.
- decimal_to_binary, binary_to_decimal, twos_complement_encode, twos_complement_decode.
- kl_divergence: tính D_KL trên vocabulary được truyền vào; caller phải cung cấp P/Q đã chuẩn hóa. Helper không được dùng để tự suy phân phối hay chèn điểm vào ranking.
- bloom_parameters: trả m,k theo n và p_FP; không được dùng thay SQLite FTS5.
- variant_title_jaccard: title-only Jaccard; chỉ là diagnostic/candidate, không tạo edge verified tự động.

## 15. Hằng số khóa cứng (46)

| # | Constant | Value | # | Constant | Value |
|---:|---|---:|---:|---|---:|
| 1 | BM25_K1 | 1.5 | 24 | FEEDBACK_RAW_CLAMP | 20 |
| 2 | BM25_B | .75 | 25 | MAX_PRIMARY_RECORDS | 8 |
| 3 | W_FIELD_TITLE | 3.0 | 26 | MAX_GRAPH_SEEDS | 5 |
| 4 | W_FIELD_AUTHOR | 2.0 | 27 | MAX_RELATED_RECORDS | 6 |
| 5 | W_FIELD_BODY | 1.0 | 28 | GRAPH_MAX_HOPS | 2 |
| 6 | EXACT_ID_TITLE | 5.0 | 29 | GRAPH_SHORTEST_MAX_HOPS | 3 |
| 7 | PARTIAL_TITLE | 2.0 | 30 | GRAPH_TOP_K_PATHS | 3 |
| 8 | LEV_THRESHOLD | .80 | 31 | GRAPH_GAMMA | .7 |
| 9 | LEV_BONUS_SCALE | 2.0 | 32 | JACCARD_MIN | .12 |
| 10 | W_LEV | 1.0 | 33 | SHARED_INTER_MIN | 2 |
| 11 | W_EXACT | 1.0 | 34 | B_TOTAL_DEFAULT | 800 |
| 12 | W_BM25 | 1.0 | 35 | EPS | 1e-9 |
| 13 | W_GRAPH | 2.0 | 36 | TIME_HALF_LIFE_DAYS | 30.0 |
| 14 | W_ENERGY | .5 | 37 | SQ_CANONICAL | 1.0 |
| 15 | ALPHA_RESONANCE | .5 | 38 | SQ_VERIFIED_SECONDARY | .85 |
| 16 | Q_VERIFIED | 1.0 | 39 | SQ_MANUSCRIPT | .6 |
| 17 | Q_UNVERIFIED | .6 | 40 | SQ_UNCERTAIN | .4 |
| 18 | Q_DISPUTED | .3 | 41 | SQ_DEFAULT | .7 |
| 19 | C_COMPLETE | 1.0 | 42 | QUANT_K_INTERNAL | 6 |
| 20 | C_INCOMPLETE | .3 | 43 | QUANT_K_DISPLAY | 2 |
| 21 | C_UNKNOWN | .1 | 44 | MASK_EVIDENCE | 120 |
| 22 | FEEDBACK_CAP | 3.0 | 45 | MASK_EXACT_BM25_GRAPH | 56 |
| 23 | FEEDBACK_TAU | 5.0 | 46 | MASK_LEV_ONLY | 64 |

## 16. Golden/regression coverage

tests/test_moc_retrieval.py kiểm tra:
- FTS5 và fallback cùng scorer.
- MML saturation độc lập title/author/body.
- exact/partial, query rỗng, Q rỗng.
- EN→VI một chiều, Levenshtein fallback, B11.
- Jaccard metadata-only.
- typed graph, verified-only edges, H-hop decay, top3 sum, seed score=0, path-mode.
- min-max, Softmax, half-life, Q_verify/C.
- B3 energy không double-count Q_verify, source quality five-level.
- bitmask LEV evidence, Q10, SHA-256, SimHash, score0 tie-break, tanh feedback.
- feedback uniqueness/rollback, không biến đổi corpus.
- corpus lớn 10.000 records.

tests/test_moc_local_agent.py bao phủ agent-level flow, ingest, comparison, audit, quarantine và local SQLite migration. CI phải chạy cả hai tập test, smoke ingest toàn bộ dữ liệu repository và isolated internal file index.

**Không tuyên bố nghiệm thu cuối chỉ dựa trên tài liệu.** Acceptance status chỉ được đánh dấu sau khi workflow cho commit tương ứng hoàn tất thành công.

---

**Frozen rule:** thay đổi công thức/hằng số sau v1.2 phải mở phiên bản v1.3 và có change log + golden tests mới. Sửa lỗi triển khai không thay đổi công thức v1.2 có thể được ghi nhận trong patch commit tương thích.
