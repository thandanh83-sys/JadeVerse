"""Upper-secondary curriculum map (grades 10–12) for Mộc.

Original high-level topic maps based on the Vietnamese national curriculum.
Not a full daily lesson plan, not a textbook reproduction, and not a diagnostic.
"""
from __future__ import annotations

from copy import deepcopy
from typing import Any


GRADES = (
    {"grade": 10, "label": "Lớp 10", "focus": "Chuyển tiếp sang giai đoạn định hướng nghề nghiệp; xây nền tảng và khảo sát lĩnh vực."},
    {"grade": 11, "label": "Lớp 11", "focus": "Mở rộng kiến thức chuyên môn, phân tích và vận dụng qua các môn đã chọn."},
    {"grade": 12, "label": "Lớp 12", "focus": "Tổng hợp, nghiên cứu, vận dụng và chuẩn bị lộ trình sau THPT."},
)
GRADE_IDS = (10, 11, 12)


SUBJECTS = (
    {"id": "literature", "name": "Ngữ văn", "status": "required", "strands": ["đọc hiểu văn học và văn bản thông tin", "tiếng Việt và phong cách ngôn ngữ", "viết nghị luận, thuyết minh và sáng tạo", "nói, nghe và phản biện"]},
    {"id": "mathematics", "name": "Toán", "status": "required", "strands": ["đại số và giải tích", "hình học và đo lường", "thống kê và xác suất", "mô hình hóa và ứng dụng"]},
    {"id": "foreign_language_1", "name": "Ngoại ngữ 1", "status": "required", "strands": ["nghe", "nói", "đọc", "viết", "kiến thức ngôn ngữ và giao tiếp"]},
    {"id": "history", "name": "Lịch sử", "status": "required", "strands": ["nhận thức và tư duy lịch sử", "tiến trình lịch sử thế giới", "tiến trình lịch sử Việt Nam", "sử liệu và giải thích lịch sử"]},
    {"id": "physical_education", "name": "Giáo dục thể chất", "status": "required", "strands": ["kiến thức sức khỏe và vận động", "thể thao lựa chọn", "luật và tinh thần thể thao", "an toàn và hồi phục"]},
    {"id": "national_defense", "name": "Giáo dục quốc phòng và an ninh", "status": "required", "strands": ["trách nhiệm công dân", "truyền thống và tổ chức quốc phòng-an ninh ở mức khái quát", "phòng thủ dân sự và nhận biết tình huống khẩn cấp", "kỷ luật và an toàn"], "safety_note": "Chỉ dạy kiến thức công dân, lịch sử và an toàn dân sự ở mức khái quát; không có hướng dẫn vũ khí, chiến thuật, tác chiến hoặc thao tác nguy hiểm."},
    {"id": "experiential_career", "name": "Hoạt động trải nghiệm, hướng nghiệp", "status": "required", "strands": ["phát triển bản thân", "quan hệ xã hội và cộng đồng", "môi trường và phát triển bền vững", "tìm hiểu nghề và lựa chọn học tập"]},
    {"id": "local_education", "name": "Nội dung giáo dục của địa phương", "status": "required", "strands": ["lịch sử và văn hóa địa phương", "địa lí, môi trường và tài nguyên", "kinh tế, xã hội và phát triển", "di sản và cộng đồng"], "locality_rule": "Chỉ dùng nội dung đã được cơ quan giáo dục/địa phương phê duyệt hoặc công bố; không tự suy đoán số liệu, ranh giới hay lịch sử địa phương."},
    {"id": "geography", "name": "Địa lí", "status": "selected", "strands": ["địa lí tự nhiên đại cương và khu vực", "địa lí dân cư và xã hội", "địa lí kinh tế và phát triển", "địa lí Việt Nam, bản đồ và dữ liệu không gian"]},
    {"id": "economics_law", "name": "Giáo dục kinh tế và pháp luật", "status": "selected", "strands": ["kinh tế học cơ bản và hoạt động kinh tế", "thị trường và vai trò nhà nước", "pháp luật, quyền và nghĩa vụ công dân", "tiêu dùng và tài chính cá nhân"]},
    {"id": "physics", "name": "Vật lí", "status": "selected", "strands": ["cơ học và năng lượng", "nhiệt học và chất khí", "điện, từ và mạch điện", "dao động, sóng, quang học và vật lí hiện đại theo lớp"]},
    {"id": "chemistry", "name": "Hóa học", "status": "selected", "strands": ["cấu tạo chất và liên kết hóa học", "phản ứng, tốc độ và cân bằng", "hóa học vô cơ và hữu cơ", "hóa học môi trường và ứng dụng"]},
    {"id": "biology", "name": "Sinh học", "status": "selected", "strands": ["sinh học tế bào và phân tử", "di truyền và tiến hóa", "cơ thể sinh vật và sinh thái", "đa dạng sinh học và ứng dụng sinh học"]},
    {"id": "technology", "name": "Công nghệ", "status": "selected", "strands": ["thiết kế và đổi mới công nghệ", "cơ khí, điện và hệ thống kỹ thuật", "nông nghiệp hoặc lĩnh vực theo chương trình", "đánh giá công nghệ và hướng nghiệp"]},
    {"id": "informatics", "name": "Tin học", "status": "selected", "strands": ["học vấn số và dữ liệu", "khoa học máy tính và thuật toán", "lập trình và sản phẩm số", "đạo đức và an toàn số"]},
    {"id": "music", "name": "Âm nhạc", "status": "selected", "strands": ["thực hành và biểu diễn", "nghe, phân tích và cảm thụ", "sáng tạo/ứng dụng âm nhạc", "di sản và nghề nghiệp âm nhạc"]},
    {"id": "fine_arts", "name": "Mĩ thuật", "status": "selected", "strands": ["ngôn ngữ tạo hình và cảm thụ", "thiết kế và truyền thông thị giác", "thực hành sáng tạo", "di sản và nghề nghiệp sáng tạo"]},
    {"id": "ethnic_language_elective", "name": "Tiếng dân tộc thiểu số", "status": "optional", "strands": ["nghe, nói, đọc, viết theo chương trình ngôn ngữ được phê duyệt"], "delivery_rule": "Môn tự chọn; chương trình và học liệu phụ thuộc ngôn ngữ và điều kiện tổ chức tại cơ sở giáo dục."},
    {"id": "foreign_language_2", "name": "Ngoại ngữ 2", "status": "optional", "strands": ["nghe", "nói", "đọc", "viết"], "delivery_rule": "Môn tự chọn, có thể tổ chức từ lớp 6 và kết thúc ở lớp bất kì theo nhu cầu và khả năng đáp ứng của cơ sở giáo dục."},
)

REQUIRED_SUBJECT_IDS = (
    "literature", "mathematics", "foreign_language_1", "history",
    "physical_education", "national_defense", "experiential_career",
    "local_education",
)
SELECTABLE_SUBJECT_IDS = (
    "geography", "economics_law", "physics", "chemistry", "biology",
    "technology", "informatics", "music", "fine_arts",
)
OPTIONAL_SUBJECT_IDS = ("ethnic_language_elective", "foreign_language_2")
SPECIAL_STUDY_SUBJECT_IDS = (
    "literature", "mathematics", "history", "geography", "economics_law",
    "physics", "chemistry", "biology", "technology", "informatics",
    "music", "fine_arts",
)

ANNUAL_PERIODS = {
    "literature": 105, "mathematics": 105, "foreign_language_1": 105,
    "history": 52, "physical_education": 70, "national_defense": 35,
    "experiential_career": 105, "local_education": 35,
    "each_selected_subject": 70, "three_special_study_clusters": 105,
    "optional_ethnic_language": 105, "optional_foreign_language_2": 105,
    "mandatory_plus_four_selected_plus_special_study_total": 997,
}
SPECIAL_STUDY_RULES = {
    "clusters_per_grade": 3,
    "periods_per_cluster_per_year": 35,
    "periods_per_special_topic": [10, 15],
    "subjects_must_be_distinct": True,
    "eligible_subject_ids": list(SPECIAL_STUDY_SUBJECT_IDS),
    "note": "Mỗi lớp 10, 11, 12 chọn 3 cụm chuyên đề của 3 môn học phù hợp; nội dung cụ thể phụ thuộc chương trình môn và kế hoạch nhà trường.",
}

# Each entry contains a progression map for grades 10, 11 and 12.
# A row is {title, topics, outcomes, task}; tasks are open-ended and require human review.
SYLLABI = {
    "literature": [
        {"title": "Đọc hiểu và viết nghị luận", "topics": ["đọc truyện, thơ, kịch, kí và văn bản nghị luận/thông tin", "điểm nhìn, hình tượng, chủ đề, cảm hứng và đặc trưng thể loại", "tiếng Việt: giao tiếp, phong cách, liên kết và lựa chọn ngôn ngữ", "viết nghị luận, thuyết minh và báo cáo có căn cứ"], "outcomes": ["phân tích văn bản bằng chi tiết và thuật ngữ phù hợp", "viết bài có luận điểm, lập luận và dẫn chứng"], "task": "Phân tích một chi tiết nghệ thuật và giải thích vai trò của nó trong chủ đề văn bản."},
        {"title": "Phong cách và lịch sử văn học", "topics": ["so sánh văn bản theo thể loại, phong cách và bối cảnh", "ngôn ngữ nghệ thuật, giọng điệu, kết cấu và liên văn bản", "lịch sử văn học và khái niệm lí luận văn học thiết thực", "nghị luận văn học/xã hội, nghiên cứu nhỏ và thuyết trình"], "outcomes": ["so sánh văn bản với tiêu chí rõ", "viết bài dài có trích dẫn và diễn giải"], "task": "So sánh hai văn bản theo một tiêu chí và dùng dẫn chứng cho từng nhận định."},
        {"title": "Năng lực đọc và viết học thuật", "topics": ["đọc chuyên sâu văn học Việt Nam và thế giới theo chương trình", "đánh giá quan điểm, luận cứ và độ tin cậy của văn bản", "viết nghị luận, báo cáo và hồ sơ nghiên cứu", "tổng hợp tiếng Việt, lịch sử văn học và lí luận"], "outcomes": ["tổng hợp bằng chứng từ nhiều văn bản", "nêu giới hạn cho nhận định"], "task": "Viết một kết luận có trích dẫn và nêu điều mà nguồn chưa đủ để khẳng định."},
    ],
    "mathematics": [
        {"title": "Hàm số, lượng giác và vectơ", "topics": ["mệnh đề, tập hợp và bất phương trình bậc nhất hai ẩn", "hàm số, đồ thị, hàm số bậc hai và phương trình bậc hai", "hệ thức lượng trong tam giác và vectơ", "tọa độ mặt phẳng, quy tắc đếm, xác suất và thống kê"], "outcomes": ["biểu diễn quan hệ bằng biểu thức/đồ thị", "giải bài toán đại số và hình học có lập luận"], "task": "Lập bảng giá trị và phác họa đồ thị một hàm số bậc hai."},
        {"title": "Dãy số, giới hạn và hình học không gian", "topics": ["dãy số, cấp số cộng, cấp số nhân", "hàm số lượng giác và phương trình lượng giác", "giới hạn, tính liên tục và đạo hàm theo chương trình", "đường thẳng/mặt phẳng trong không gian và xác suất"], "outcomes": ["mô hình hóa quy luật bằng dãy số", "diễn giải đạo hàm như tốc độ biến thiên", "lập luận hình học không gian"], "task": "Giải thích bằng lời ý nghĩa của công sai trong một cấp số cộng."},
        {"title": "Đạo hàm, tích phân và xác suất", "topics": ["ứng dụng đạo hàm khảo sát biến thiên và đồ thị", "nguyên hàm, tích phân và ứng dụng hình học", "vectơ và phương pháp tọa độ trong không gian", "xác suất có điều kiện và thống kê dữ liệu"], "outcomes": ["chọn công cụ giải toán phù hợp", "diễn giải ý nghĩa kết quả trong bối cảnh"], "task": "Nêu điều kiện và cách dùng tích phân xác định để tính diện tích."},
    ],
    "foreign_language_1": [
        {"title": "Giao tiếp học thuật cơ bản", "topics": ["chủ đề bản thân, học tập, cộng đồng, môi trường và nghề nghiệp", "nghe/nói về thông tin quen thuộc", "đọc văn bản thông tin và hướng dẫn", "viết đoạn/bài có mục đích; từ vựng và ngữ pháp"], "outcomes": ["giao tiếp bốn kĩ năng trong tình huống học tập", "tóm tắt và viết có cấu trúc"], "task": "Viết một đoạn nêu ý kiến, lí do và ví dụ về một vấn đề quen thuộc."},
        {"title": "Tranh luận và đọc mở rộng", "topics": ["chủ đề văn hóa, khoa học, đổi mới và xã hội", "nghe hiểu quan điểm và thông tin chi tiết", "đọc văn bản dài hơn, suy luận và nhận biết thái độ", "viết báo cáo, thư, bài nêu quan điểm và thuyết trình"], "outcomes": ["đánh giá thông tin nghe/đọc", "nêu quan điểm với lí do", "tự sửa lỗi ngôn ngữ"], "task": "Tóm tắt hai quan điểm khác nhau và nêu lí do cho lựa chọn của mình."},
        {"title": "Sử dụng ngoại ngữ độc lập", "topics": ["nghe hiểu thảo luận về chủ đề quen thuộc/học thuật phổ thông", "trình bày, bảo vệ quan điểm và phản hồi lịch sự", "đọc tổng hợp nhiều nguồn và phân biệt sự kiện/ý kiến", "viết bài có luận điểm, liên kết và trích dẫn phù hợp"], "outcomes": ["dùng chiến lược nghe/đọc/viết độc lập", "tổng hợp nguồn và tránh sao chép"], "task": "Diễn đạt lại một thông tin từ nguồn học tập và ghi rõ xuất xứ."},
    ],
    "history": [
        {"title": "Phương pháp lịch sử và văn minh thế giới", "topics": ["sử học, sử liệu, niên đại và thay đổi lịch sử", "các nền văn minh và nhà nước cổ đại/trung đại theo chủ đề", "lịch sử Đông Á, Đông Nam Á và Việt Nam thời kỳ sớm", "nguyên nhân, bối cảnh, kết quả và ý nghĩa sự kiện"], "outcomes": ["phân biệt tư liệu gốc và diễn giải", "xây dựng dòng thời gian có nguồn"], "task": "Đánh giá một tư liệu lịch sử dựa trên người tạo, thời điểm và mục đích."},
        {"title": "Lịch sử cận đại và Việt Nam thời cận đại", "topics": ["cách mạng tư sản, công nghiệp hóa và biến đổi xã hội", "chủ nghĩa thực dân, phong trào giải phóng dân tộc và quan hệ quốc tế", "Việt Nam từ thế kỉ XIX đến đầu thế kỉ XX theo chương trình", "so sánh sử liệu và giải thích lịch sử"], "outcomes": ["giải thích sự kiện trong bối cảnh", "so sánh cách diễn giải bằng sử liệu"], "task": "Đối chiếu hai cách diễn giải một sự kiện bằng nguồn lịch sử."},
        {"title": "Lịch sử hiện đại và Việt Nam hiện đại", "topics": ["thế giới từ đầu thế kỉ XX đến nay theo chủ đề", "Việt Nam thế kỉ XX và thời kỳ đổi mới theo chương trình", "trật tự thế giới, toàn cầu hóa và khu vực", "phân tích nguồn, nhân quả và nhiều góc nhìn"], "outcomes": ["tổng hợp tiến trình theo thời gian", "phân biệt sự kiện, diễn giải và đánh giá"], "task": "Viết nhận định lịch sử ngắn, kèm nguồn và bối cảnh."},
    ],
    "physical_education": [
        {"title": "Sức khỏe và lựa chọn hoạt động thể thao", "topics": ["kiến thức thể lực, vệ sinh, nghỉ ngơi và dinh dưỡng ở mức phổ thông", "lựa chọn câu lạc bộ/thể thao phù hợp", "luật cơ bản, hợp tác và tinh thần thể thao", "nhận biết dấu hiệu cần dừng và báo người phụ trách"], "outcomes": ["lựa chọn hoạt động phù hợp và an toàn", "giải thích vai trò của hồi phục"], "task": "Lập kế hoạch hoạt động thể chất cân bằng, phù hợp hướng dẫn của giáo viên."},
        {"title": "Kĩ năng thể thao và vận động", "topics": ["câu lạc bộ thể thao theo điều kiện nhà trường", "luật, chiến thuật đơn giản và fair-play", "theo dõi cảm nhận cơ thể và điều chỉnh phù hợp", "phòng tránh chấn thương và tôn trọng khác biệt"], "outcomes": ["vận dụng luật trong hoạt động", "tự đánh giá trải nghiệm, không so sánh cơ thể"], "task": "Giải thích vì sao kế hoạch vận động cần thời gian nghỉ và hồi phục."},
        {"title": "Thói quen vận động bền vững", "topics": ["duy trì thói quen vận động phù hợp lứa tuổi", "tổ chức hoạt động và phối hợp trong câu lạc bộ", "luật, an toàn và trách nhiệm", "kế hoạch chăm sóc sức khỏe cân bằng"], "outcomes": ["lập kế hoạch bền vững", "tuân thủ hướng dẫn và luật"], "task": "Đề xuất nguyên tắc tổ chức hoạt động thể thao an toàn cho một nhóm."},
    ],
    "national_defense": [
        {"title": "Công dân và nhận thức quốc phòng – an ninh", "topics": ["trách nhiệm công dân và truyền thống dựng nước/giữ nước", "khái niệm nền quốc phòng toàn dân và an ninh nhân dân", "kỉ luật, đoàn kết và tuân thủ pháp luật", "nhận biết thông tin chính thức về an toàn cộng đồng"], "outcomes": ["giải thích trách nhiệm công dân", "biết kiểm tra nguồn hướng dẫn chính thức"], "task": "Nêu cách xác định nguồn đáng tin khi có thông báo an toàn công cộng."},
        {"title": "An ninh cộng đồng và phòng thủ dân sự", "topics": ["vai trò cộng đồng và cơ quan chức năng", "nguyên tắc nhận biết thiên tai/sự cố và tìm trợ giúp", "bảo vệ thông tin cá nhân và ứng xử có kỉ luật", "kiến thức lịch sử và pháp luật ở mức tổng quan"], "outcomes": ["nhận diện kênh hỗ trợ phù hợp", "không tự xử lí tình huống vượt khả năng"], "task": "Phân tích vì sao cần làm theo hướng dẫn của cơ quan có thẩm quyền trong tình huống khẩn cấp."},
        {"title": "Trách nhiệm công dân và tổng kết", "topics": ["kiến thức nền tảng về quốc phòng, an ninh và pháp luật", "vai trò của cộng đồng trong bảo đảm an toàn xã hội", "phòng thủ dân sự theo khuyến cáo chính thức", "đánh giá nguồn thông tin và trách nhiệm công dân"], "outcomes": ["trình bày vai trò công dân có trách nhiệm", "nêu giới hạn năng lực và nguồn hỗ trợ"], "task": "Đánh giá một thông báo an toàn theo nguồn, thời điểm và cơ quan phát hành."},
    ],
    "experiential_career": [
        {"title": "Khám phá bản thân và nghề nghiệp", "topics": ["giá trị, sở thích, năng lực và cách học", "giao tiếp, hợp tác và quản lí thời gian", "nhóm nghề, lĩnh vực đào tạo và yêu cầu công việc", "dự án trải nghiệm và đặt mục tiêu"], "outcomes": ["lập hồ sơ khám phá bản thân không gắn nhãn cố định", "tìm nguồn nghề nghiệp đáng tin"], "task": "So sánh hai lĩnh vực học tập theo sở thích, yêu cầu và cơ hội trải nghiệm."},
        {"title": "Trải nghiệm nghề và quản lí lựa chọn", "topics": ["yêu cầu học tập, môi trường và nhiệm vụ nghề", "lập kế hoạch dự án, phân công và đánh giá", "quản lí áp lực và tài chính cá nhân cơ bản", "đối chiếu năng lực với yêu cầu học tập"], "outcomes": ["thử nghiệm lựa chọn bằng trải nghiệm an toàn", "đánh giá dự án theo tiêu chí"], "task": "Thiết kế một dự án trải nghiệm nhỏ với mục tiêu, tiêu chí và phân công."},
        {"title": "Lập kế hoạch sau THPT", "topics": ["lộ trình học tập, đào tạo nghề và giáo dục sau phổ thông", "điều kiện tuyển sinh từ thông báo chính thức đúng năm", "kế hoạch mục tiêu, tài chính, thời gian và phương án dự phòng", "tự học, tìm trợ giúp và tham gia cộng đồng"], "outcomes": ["lập kế hoạch chuyển tiếp có phương án dự phòng", "kiểm tra yêu cầu và thời hạn bằng nguồn chính thức"], "task": "Lập bảng so sánh các lựa chọn sau THPT dựa trên điều kiện chính thức và nguồn."},
    ],
    "local_education": [
        {"title": "Lịch sử, văn hóa và môi trường địa phương", "topics": ["tài liệu địa phương đã được phê duyệt", "di sản, địa danh, cộng đồng và bối cảnh phát triển", "địa hình, khí hậu, tài nguyên và môi trường theo nguồn", "ghi nguồn, thời điểm, phạm vi và giới hạn"], "outcomes": ["tạo hồ sơ địa phương có nguồn", "không suy đoán khi thiếu dữ liệu"], "task": "Lập hồ sơ một chủ đề địa phương và ghi nguồn cùng năm công bố."},
        {"title": "Kinh tế – xã hội và phát triển địa phương", "topics": ["dân cư, đô thị hóa, sinh kế và chuyển dịch kinh tế", "văn hóa, di sản và biến đổi xã hội", "môi trường, thiên tai và phát triển bền vững", "đọc bản đồ, số liệu và văn bản quy hoạch được công bố"], "outcomes": ["phân tích vấn đề từ nhiều nguồn", "nêu phạm vi và giới hạn dữ liệu"], "task": "Phân tích một vấn đề địa phương và nêu rõ điều dữ liệu chưa thể xác nhận."},
        {"title": "Nghiên cứu và đề xuất cho địa phương", "topics": ["câu hỏi, phạm vi, phương pháp và nguồn dữ liệu", "khảo sát/phỏng vấn có xin phép và bảo vệ riêng tư", "bằng chứng, đề xuất và thẩm quyền phù hợp", "trình bày kết quả và phần chưa xác minh"], "outcomes": ["hoàn thành báo cáo có trích dẫn", "tách dữ kiện, ý kiến và khuyến nghị"], "task": "Viết đề cương nghiên cứu nhỏ, nêu phương pháp và giới hạn dữ liệu."},
    ],
    "geography": [
        {"title": "Địa lí tự nhiên đại cương", "topics": ["bản đồ, hệ tọa độ, viễn thám và dữ liệu không gian", "Trái Đất, thạch quyển, khí quyển, thủy quyển và sinh quyển", "quy luật phân bố tự nhiên và tương tác hệ thống", "đọc bản đồ, biểu đồ và số liệu"], "outcomes": ["giải thích quan hệ tự nhiên", "đánh giá dữ liệu không gian"], "task": "Dùng bản đồ/chú giải giải thích một đặc điểm tự nhiên."},
        {"title": "Dân cư, kinh tế và các khu vực thế giới", "topics": ["dân cư, đô thị hóa và di cư", "cơ cấu kinh tế: nông nghiệp, công nghiệp và dịch vụ", "toàn cầu hóa, liên kết khu vực và chênh lệch phát triển", "địa lí khu vực qua bản đồ và số liệu"], "outcomes": ["phân tích nguyên nhân phân bố dân cư/kinh tế", "so sánh khu vực theo tiêu chí"], "task": "So sánh hai khu vực bằng một bộ tiêu chí và nguồn dữ liệu."},
        {"title": "Địa lí Việt Nam và phát triển bền vững", "topics": ["địa lí tự nhiên, dân cư và vùng kinh tế – xã hội Việt Nam", "cơ cấu ngành, lãnh thổ sản xuất và liên kết vùng", "biển đảo, tài nguyên, môi trường và khí hậu", "bản đồ và thông tin hành chính có thời điểm cập nhật"], "outcomes": ["phân tích vấn đề địa lí Việt Nam", "kiểm tra thời điểm và nguồn dữ liệu"], "task": "Đọc một biểu đồ kinh tế Việt Nam và nêu giới hạn của dữ liệu."},
    ],
    "economics_law": [
        {"title": "Kinh tế cơ bản và công dân", "topics": ["khan hiếm, lựa chọn và chi phí cơ hội", "thị trường, cung cầu, giá cả và chủ thể kinh tế", "pháp luật, quyền và nghĩa vụ công dân", "đạo đức kinh doanh và tiêu dùng"], "outcomes": ["giải thích lựa chọn kinh tế", "phân biệt đạo đức và quy định pháp luật"], "task": "Phân tích chi phí cơ hội của một lựa chọn tiêu dùng quen thuộc."},
        {"title": "Thị trường, tài chính và quyền công dân", "topics": ["cạnh tranh và vai trò điều tiết của nhà nước", "lạm phát, thất nghiệp, tăng trưởng và chính sách cơ bản", "thuế, ngân sách và trách nhiệm công dân", "quyền, nghĩa vụ và giải quyết tranh chấp qua kênh hợp pháp"], "outcomes": ["đọc thông tin kinh tế và nhận biết giới hạn dữ liệu", "phân tích tiêu dùng có trách nhiệm"], "task": "Giải thích khác biệt giữa giá một mặt hàng tăng và lạm phát chung."},
        {"title": "Kinh tế vĩ mô, hội nhập và pháp luật", "topics": ["tăng trưởng, phát triển và các chỉ báo kinh tế", "hội nhập, thương mại và các tổ chức kinh tế", "hệ thống pháp luật và quyền công dân theo chương trình", "tài chính cá nhân và đánh giá thông tin kinh tế"], "outcomes": ["giải thích vấn đề kinh tế bằng khái niệm phù hợp", "tra cứu văn bản pháp luật còn hiệu lực"], "task": "Kiểm tra số hiệu, hiệu lực và sửa đổi của một văn bản pháp luật liên quan."},
    ],
    "physics": [
        {"title": "Động học, động lực học và năng lượng", "topics": ["đo lường, sai số, đồ thị và thực nghiệm", "chuyển động, tốc độ, vận tốc và gia tốc", "lực, định luật Newton và cân bằng", "công, năng lượng, công suất và bảo toàn năng lượng"], "outcomes": ["mô hình hóa chuyển động", "dùng định luật và đơn vị đúng"], "task": "Giải thích một đồ thị chuyển động và nêu đơn vị đại lượng."},
        {"title": "Dao động, sóng, điện và từ", "topics": ["dao động điều hòa và năng lượng dao động", "sóng cơ, âm và đặc trưng truyền sóng", "điện trường, dòng điện và mạch điện", "từ trường và cảm ứng điện từ theo chương trình"], "outcomes": ["đọc đồ thị và đại lượng đặc trưng", "giải thích hiện tượng bằng mô hình"], "task": "Mô tả mối liên hệ giữa chu kì và tần số bằng công thức."},
        {"title": "Nhiệt học, quang học và vật lí hiện đại", "topics": ["nhiệt động lực học, chất khí và truyền nhiệt", "dòng điện xoay chiều theo chương trình", "sóng điện từ và quang học", "vật lí hiện đại ở mức khái niệm, ứng dụng và an toàn"], "outcomes": ["vận dụng định luật và mô hình", "đánh giá ứng dụng vật lí"], "task": "Nêu một ứng dụng vật lí và giải thích nguyên lí ở mức phổ thông."},
    ],
    "chemistry": [
        {"title": "Nguyên tử, bảng tuần hoàn và liên kết", "topics": ["thành phần nguyên tử, đồng vị và cấu hình electron cơ bản", "bảng tuần hoàn và quy luật biến đổi tính chất", "liên kết ion, cộng hóa trị và kim loại", "mol, phương trình và tính toán hóa học"], "outcomes": ["giải thích tính chất dựa trên cấu tạo", "viết và cân bằng phương trình đơn giản"], "task": "Giải thích vì sao phương trình hóa học phải cân bằng số nguyên tử."},
        {"title": "Nhiệt hóa học, tốc độ và hóa học vô cơ", "topics": ["năng lượng phản ứng và tốc độ phản ứng", "cân bằng hóa học và yếu tố ảnh hưởng", "một số nhóm chất vô cơ theo chương trình", "đại cương hóa hữu cơ và nhóm chức"], "outcomes": ["phân tích điều kiện ảnh hưởng phản ứng", "tính toán có đơn vị và giả thiết"], "task": "Giải thích tác dụng của chất xúc tác ở mức khái niệm."},
        {"title": "Hóa hữu cơ và ứng dụng", "topics": ["hydrocarbon và dẫn xuất theo chương trình", "alcohol, hợp chất carbonyl và carboxylic acid", "carbohydrate, protein, polymer và vật liệu", "hóa học môi trường, đời sống và công nghiệp"], "outcomes": ["liên hệ cấu trúc với tính chất", "đánh giá ứng dụng và an toàn theo nguồn chính thức"], "task": "Nêu mối liên hệ giữa cấu trúc polymer và tính chất vật liệu ở mức phổ thông."},
    ],
    "biology": [
        {"title": "Sinh học tế bào và phân tử", "topics": ["cấp độ tổ chức sống và thành phần hóa học", "tế bào, trao đổi chất và enzyme", "chuyển hóa năng lượng và phân bào", "thông tin di truyền và biểu hiện gene nhập môn"], "outcomes": ["giải thích cấu trúc – chức năng tế bào", "đọc sơ đồ quá trình sinh học"], "task": "Giải thích vai trò của màng sinh chất trong trao đổi chất."},
        {"title": "Di truyền, tiến hóa và sinh lí", "topics": ["gene, nhiễm sắc thể, quy luật di truyền và biến dị", "di truyền phân tử theo chương trình", "tiến hóa, chọn lọc tự nhiên và bằng chứng", "sinh lí thực vật/động vật và điều hòa hoạt động sống"], "outcomes": ["phân tích sơ đồ di truyền cơ bản", "giải thích thích nghi bằng bằng chứng"], "task": "Phân biệt gene và allele bằng lời của mình."},
        {"title": "Sinh thái, môi trường và ứng dụng", "topics": ["cá thể, quần thể, quần xã và hệ sinh thái", "dòng năng lượng và chu trình vật chất", "bảo tồn đa dạng sinh học và phát triển bền vững", "công nghệ sinh học ở mức khái niệm và ứng dụng"], "outcomes": ["phân tích quan hệ sinh thái", "đánh giá vấn đề môi trường bằng dữ liệu"], "task": "Phân tích hướng truyền năng lượng trong một chuỗi thức ăn."},
    ],
    "technology": [
        {"title": "Thiết kế kĩ thuật và công nghệ đời sống", "topics": ["nhận thức công nghệ và quy trình thiết kế", "bản vẽ, tiêu chí, vật liệu và đánh giá sản phẩm", "hệ thống kĩ thuật và tác động công nghệ", "dự án thiết kế mô hình phù hợp điều kiện trường"], "outcomes": ["xác định nhu cầu và tiêu chí", "so sánh phương án bằng căn cứ"], "task": "Xác định vấn đề, người dùng và tiêu chí cho một ý tưởng thiết kế."},
        {"title": "Hệ thống kĩ thuật và công nghệ theo lĩnh vực", "topics": ["nguyên lí hệ thống cơ khí/điện hoặc nông nghiệp theo chương trình", "điều khiển và tự động hóa ở mức khái quát", "vật liệu, năng lượng, quy trình và chất lượng", "đánh giá vòng đời và ảnh hưởng môi trường"], "outcomes": ["giải thích cấu trúc hệ thống", "đánh giá lựa chọn theo tiêu chí"], "task": "Mô tả đầu vào, quá trình và đầu ra của một hệ thống kỹ thuật quen thuộc."},
        {"title": "Đổi mới công nghệ và định hướng nghề", "topics": ["dự án thiết kế/cải tiến sản phẩm theo nhu cầu", "công nghệ mới và hiệu quả tài nguyên", "tiêu chuẩn, chất lượng và sở hữu trí tuệ", "lĩnh vực nghề nghiệp và con đường đào tạo"], "outcomes": ["thuyết minh phương án", "đánh giá tác động và giới hạn giải pháp"], "task": "Đánh giá một giải pháp theo công năng, an toàn, chi phí và môi trường."},
    ],
    "informatics": [
        {"title": "Dữ liệu, hệ thống số và thuật toán", "topics": ["máy tính, mạng, dữ liệu và quyền riêng tư", "biểu diễn, tổ chức, lưu trữ và xử lí dữ liệu", "thuật toán, cấu trúc điều khiển và phân rã bài toán", "đạo đức số, bản quyền và an toàn thông tin"], "outcomes": ["mô hình hóa bài toán", "đánh giá nguồn dữ liệu"], "task": "Mô tả một nhiệm vụ bằng đầu vào, các bước xử lí và đầu ra."},
        {"title": "Lập trình và cơ sở dữ liệu", "topics": ["lập trình theo ngôn ngữ/nền tảng được dạy", "hàm, mô-đun, kiểm thử và sửa lỗi", "cấu trúc dữ liệu và cơ sở dữ liệu phổ thông", "mạng, hệ thống và trách nhiệm sử dụng"], "outcomes": ["thiết kế và kiểm thử chương trình", "tổ chức dữ liệu có cấu trúc"], "task": "Thiết kế bộ ca kiểm thử gồm trường hợp thường và trường hợp biên."},
        {"title": "Dự án phần mềm và công dân số", "topics": ["phân tích yêu cầu và thiết kế sản phẩm số", "thuật toán, lập trình và quản lí phiên bản", "phân tích, trực quan hóa và diễn giải dữ liệu", "bản quyền, quyền riêng tư và tác động xã hội"], "outcomes": ["hoàn thành sản phẩm số có tài liệu", "nêu giới hạn và rủi ro dữ liệu"], "task": "Lập mô tả yêu cầu, tiêu chí nghiệm thu và giới hạn của một sản phẩm số."},
    ],
    "music": [
        {"title": "Thực hành, biểu diễn và cảm thụ", "topics": ["thanh nhạc/nhạc cụ theo điều kiện tổ chức", "nhịp, giai điệu, hòa âm và hình thức", "nghe phân tích trong bối cảnh văn hóa", "di sản âm nhạc và quyền tác giả"], "outcomes": ["nhận biết yếu tố biểu đạt", "nhận xét dựa trên đặc điểm nghe được"], "task": "Phân tích một yếu tố âm nhạc cụ thể trong tác phẩm được học."},
        {"title": "Phân tích và sáng tạo âm nhạc", "topics": ["cấu trúc, phong cách và bối cảnh tác phẩm", "thực hành/biểu diễn theo điều kiện lớp học", "sáng tạo ý tưởng âm nhạc phù hợp lứa tuổi", "âm nhạc truyền thống, hiện đại và giao lưu"], "outcomes": ["lập luận về đặc điểm tác phẩm", "tạo sản phẩm có chủ đích và ghi nguồn"], "task": "Giới thiệu một sản phẩm âm nhạc và giải thích ý tưởng sáng tạo."},
        {"title": "Dự án âm nhạc và nghề nghiệp", "topics": ["xây dựng sản phẩm/biểu diễn học đường", "âm nhạc trong truyền thông và đời sống", "di sản, công nghiệp âm nhạc và vai trò nghề", "đánh giá sản phẩm và bản quyền"], "outcomes": ["lập kế hoạch và giới thiệu sản phẩm", "đánh giá tôn trọng khác biệt thẩm mỹ"], "task": "Lập kế hoạch dự án âm nhạc với mục tiêu, tiến độ và tiêu chí."},
    ],
    "fine_arts": [
        {"title": "Ngôn ngữ tạo hình và cảm thụ", "topics": ["đường nét, hình, màu, chất liệu, không gian và bố cục", "đọc tác phẩm trong bối cảnh văn hóa", "thực hành tạo hình với phương tiện phù hợp", "bản quyền hình ảnh và văn hóa thị giác"], "outcomes": ["mô tả lựa chọn tạo hình", "tạo sản phẩm theo mục đích"], "task": "Giải thích cách bố cục làm rõ trọng tâm của một sản phẩm thị giác."},
        {"title": "Thiết kế và truyền thông thị giác", "topics": ["nguyên tắc thiết kế, màu, chữ và thứ bậc thị giác", "phân tích sản phẩm thiết kế", "dự án truyền thông/thiết kế theo đề bài", "nguồn ảnh, giấy phép và trách nhiệm truyền thông"], "outcomes": ["đánh giá thiết kế theo mục đích và người xem", "trình bày quy trình sáng tạo"], "task": "Phân tích cách một thiết kế sắp xếp thứ bậc thông tin."},
        {"title": "Dự án sáng tạo và định hướng nghệ thuật", "topics": ["phân tích tác phẩm theo hình thức, bối cảnh và thông điệp", "dự án cá nhân/nhóm và hồ sơ quá trình", "thiết kế ứng dụng, nghệ thuật số và di sản", "bản quyền, đạo đức hình ảnh và lĩnh vực nghề"], "outcomes": ["tạo hồ sơ sản phẩm có thuyết minh", "phản hồi dựa trên tiêu chí"], "task": "Tạo thuyết minh ngắn về sản phẩm, quá trình và nguồn tư liệu."},
    ],
}

SOURCE_ROWS = (
    {"title": "Chương trình giáo dục phổ thông tổng thể – Bộ GDĐT", "url": "https://moet.gov.vn/content/tintuc/Lists/News/Attachments/8421/chuong-trinh-tong-the-ctgdpt-2018.pdf", "use": "Cấu trúc THPT, môn bắt buộc/lựa chọn, chuyên đề và thời lượng."},
    {"title": "Thông tư 101/2026/TT-BGDĐT – Cổng Chính phủ", "url": "https://xaydungchinhsach.chinhphu.vn/thong-tu-so-101-2026-tt-bgddt-sua-doi-bo-sung-chuong-trinh-giao-duc-pho-thong-119261207131312543.htm", "use": "Quy định về Ngoại ngữ 2; đối chiếu ngày hiệu lực với bản ký ban hành."},
    {"title": "Thông tư 101/2026/TT-BGDĐT – bản PDF ký ban hành", "url": "https://xdcs.cdnchinhphu.vn/446259493575335936/2026/12/7/101-2026-tt-bgddt-signed-c8cf-975fb-1796623416386298361797.pdf", "use": "Văn bản ký ban hành; hiệu lực từ 15/01/2027."},
)

_SUBJECT_BY_ID = {item["id"]: item for item in SUBJECTS}


class UpperSecondaryCurriculumEngine:
    version = "moc.upper-secondary-curriculum.v1"

    def profile(self) -> dict[str, Any]:
        return {
            "version": self.version,
            "grade_count": 3,
            "grades": list(GRADE_IDS),
            "required_subject_count": len(REQUIRED_SUBJECT_IDS),
            "selectable_subject_count": len(SELECTABLE_SUBJECT_IDS),
            "selected_subjects_per_grade": 4,
            "optional_subject_count": len(OPTIONAL_SUBJECT_IDS),
            "unit_count": sum(len(rows) for rows in SYLLABI.values()),
            "units_by_grade": {grade: len(SYLLABI) for grade in GRADE_IDS},
            "annual_periods": deepcopy(ANNUAL_PERIODS),
            "special_study_rules": deepcopy(SPECIAL_STUDY_RULES),
            "modality": "text_only",
            "audio_perception": False,
            "physical_execution": False,
            "automatic_mastery": False,
            "automatic_grade_promotion": False,
            "diagnostic_use": False,
            "literary_evidence_lane": False,
            "defense_content_safety": "civic_and_civil_safety_awareness_only_no_weapons_or_tactical_instruction",
            "local_content_policy": "use_approved_official_local_sources_never_invent_local_facts",
            "copyright_policy": "original_summaries_and_examples_no_textbook_reproduction",
            "completeness_note": "Bản đồ mạch kiến thức cho tất cả môn bắt buộc và môn lựa chọn THPT; không phải toàn bộ từng tiết học, mọi bài tập, thí nghiệm hay mọi chuyên đề. Học sinh chọn 4 trong 9 môn lựa chọn và 3 cụm chuyên đề mỗi năm; lựa chọn thực tế phụ thuộc nguyện vọng và điều kiện nhà trường. Hai môn tự chọn chưa có giáo trình ngôn ngữ chi tiết vì phụ thuộc ngôn ngữ được tổ chức.",
            "sources": deepcopy(list(SOURCE_ROWS)),
        }

    def grades(self) -> list[dict[str, Any]]:
        return deepcopy(list(GRADES))

    def subjects(self, grade: int | None = None, status: str | None = None) -> list[dict[str, Any]]:
        if grade is not None and grade not in GRADE_IDS:
            raise ValueError("MOC_UPPER_SECONDARY_GRADE_UNKNOWN")
        if status is not None and status not in {"required", "selected", "optional"}:
            raise ValueError("MOC_UPPER_SECONDARY_STATUS_UNKNOWN")
        return deepcopy([item for item in SUBJECTS if status is None or item["status"] == status])

    def units(self, grade: int | None = None, subject: str | None = None) -> list[dict[str, Any]]:
        if grade is not None and grade not in GRADE_IDS:
            raise ValueError("MOC_UPPER_SECONDARY_GRADE_UNKNOWN")
        if subject and subject not in _SUBJECT_BY_ID:
            raise ValueError("MOC_UPPER_SECONDARY_SUBJECT_UNKNOWN")
        result = []
        for subject_id, grade_rows in SYLLABI.items():
            if subject and subject != subject_id:
                continue
            for index, row in enumerate(grade_rows):
                row_grade = GRADE_IDS[index]
                if grade is not None and grade != row_grade:
                    continue
                result.append({
                    "id": f"g{row_grade}-{subject_id}",
                    "grade": row_grade,
                    "subject": subject_id,
                    "subject_name": _SUBJECT_BY_ID[subject_id]["name"],
                    "subject_status": _SUBJECT_BY_ID[subject_id]["status"],
                    "title": row["title"],
                    "topics": list(row["topics"]),
                    "learning_outcomes": list(row["outcomes"]),
                    "task": row["task"],
                    "assessment_policy": "open_ended_human_review_required_no_automatic_scoring",
                })
        return deepcopy(result)

    def unit(self, unit_id: str) -> dict[str, Any]:
        key = str(unit_id or "").strip()
        for row in self.units():
            if row["id"] == key:
                return row
        raise ValueError("MOC_UPPER_SECONDARY_UNIT_UNKNOWN")

    def validate_study_plan(self, selected_subjects: list[str], special_study_subjects: list[str]) -> dict[str, Any]:
        selected = list(selected_subjects or [])
        topics = list(special_study_subjects or [])
        errors = []
        if len(selected) != 4 or len(set(selected)) != 4:
            errors.append("MOC_UPPER_SECONDARY_SELECT_EXACTLY_FOUR_DISTINCT_SUBJECTS")
        if any(subject not in SELECTABLE_SUBJECT_IDS for subject in selected):
            errors.append("MOC_UPPER_SECONDARY_SELECTED_SUBJECT_NOT_ALLOWED")
        if len(topics) != 3 or len(set(topics)) != 3:
            errors.append("MOC_UPPER_SECONDARY_SELECT_THREE_DISTINCT_SPECIAL_STUDY_SUBJECTS")
        if any(subject not in SPECIAL_STUDY_SUBJECT_IDS for subject in topics):
            errors.append("MOC_UPPER_SECONDARY_SPECIAL_STUDY_SUBJECT_NOT_ALLOWED")
        return {
            "valid": not errors,
            "errors": errors,
            "required_subjects": list(REQUIRED_SUBJECT_IDS),
            "selected_subjects": selected,
            "special_study_subjects": topics,
            "special_study_periods_per_year": 105,
            "manual_school_confirmation_required": True,
        }


if __name__ == "__main__":
    import argparse
    import json

    parser = argparse.ArgumentParser(description="Mộc — bản đồ chương trình THPT lớp 10–12")
    parser.add_argument("--profile", action="store_true")
    parser.add_argument("--grades", action="store_true")
    parser.add_argument("--subjects", action="store_true")
    parser.add_argument("--status", choices=("required", "selected", "optional"))
    parser.add_argument("--grade", type=int)
    parser.add_argument("--units", action="store_true")
    parser.add_argument("--subject")
    parser.add_argument("--unit")
    args = parser.parse_args()
    engine = UpperSecondaryCurriculumEngine()
    if args.profile:
        print(json.dumps(engine.profile(), ensure_ascii=False, indent=2))
    if args.grades:
        print(json.dumps(engine.grades(), ensure_ascii=False, indent=2))
    if args.subjects:
        print(json.dumps(engine.subjects(args.grade, args.status), ensure_ascii=False, indent=2))
    if args.units:
        print(json.dumps(engine.units(args.grade, args.subject), ensure_ascii=False, indent=2))
    if args.unit:
        print(json.dumps(engine.unit(args.unit), ensure_ascii=False, indent=2))
    if not any((args.profile, args.grades, args.subjects, args.units, args.unit)):
        parser.print_help()
