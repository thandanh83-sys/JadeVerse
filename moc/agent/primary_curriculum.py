"""Vietnamese primary-school curriculum map for Mộc (grades 1–5).

This is an original, text-first curriculum outline aligned to the national
general-education subject structure. It is not a copy of commercial textbooks,
not a complete set of daily lessons, and not an education/health diagnostic.
Answers are checked deterministically and are not persisted.
"""
from __future__ import annotations

import re
import unicodedata
from copy import deepcopy
from typing import Any


GRADES: tuple[dict[str, Any], ...] = (
    {"grade": 1, "label": "Lớp 1", "focus": "Nền tảng đọc, viết, tính toán, nề nếp học tập và khám phá gần gũi."},
    {"grade": 2, "label": "Lớp 2", "focus": "Củng cố đọc hiểu, viết đoạn, tính toán và diễn đạt có trình tự."},
    {"grade": 3, "label": "Lớp 3", "focus": "Mở rộng kiến thức, bắt đầu học Tin học và Công nghệ, tăng khả năng tự học."},
    {"grade": 4, "label": "Lớp 4", "focus": "Học sâu hơn về khoa học, lịch sử, địa lí, phân số và diễn đạt có lập luận."},
    {"grade": 5, "label": "Lớp 5", "focus": "Tổng hợp kiến thức tiểu học, vận dụng và chuẩn bị chuyển tiếp lên THCS."},
)

SUBJECTS: tuple[dict[str, Any], ...] = (
    {"id": "vietnamese", "name": "Tiếng Việt", "grades": [1, 2, 3, 4, 5], "status": "required",
     "strands": ["đọc", "viết", "nói", "nghe", "kiến thức tiếng Việt và văn học"]},
    {"id": "mathematics", "name": "Toán", "grades": [1, 2, 3, 4, 5], "status": "required",
     "strands": ["số và phép tính", "hình học và đo lường", "thống kê và xác suất", "thực hành và trải nghiệm"]},
    {"id": "ethics", "name": "Đạo đức", "grades": [1, 2, 3, 4, 5], "status": "required",
     "strands": ["bản thân", "gia đình và nhà trường", "cộng đồng", "quê hương và đất nước", "môi trường"]},
    {"id": "foreign_language_1", "name": "Ngoại ngữ 1", "grades": [1, 2, 3, 4, 5], "status": "required_with_school_language_rule",
     "strands": ["nghe", "nói", "đọc", "viết", "từ vựng và ngữ pháp giao tiếp cơ bản"],
     "delivery_rule": "Theo Thông tư 101/2026/TT-BGDĐT: lớp chọn Tiếng Anh học bắt buộc từ lớp 1; lớp chọn ngoại ngữ khác học bắt buộc từ lớp 3, lớp 1–2 có thể học tự chọn nếu có nhu cầu và điều kiện."},
    {"id": "natural_social_science", "name": "Tự nhiên và Xã hội", "grades": [1, 2, 3], "status": "required",
     "strands": ["con người và sức khỏe", "gia đình và trường học", "cộng đồng địa phương", "thực vật và động vật", "môi trường tự nhiên"]},
    {"id": "history_geography", "name": "Lịch sử và Địa lí", "grades": [4, 5], "status": "required",
     "strands": ["lịch sử địa phương và dân tộc", "nhân vật và sự kiện lịch sử", "bản đồ và địa lí Việt Nam", "vùng miền và môi trường"]},
    {"id": "science", "name": "Khoa học", "grades": [4, 5], "status": "required",
     "strands": ["chất", "năng lượng", "thực vật và động vật", "con người và sức khỏe", "môi trường"]},
    {"id": "informatics_technology", "name": "Tin học và Công nghệ", "grades": [3, 4, 5], "status": "required",
     "strands": ["sử dụng thiết bị và phần mềm", "thông tin và dữ liệu", "tư duy thuật toán", "an toàn số", "thiết kế và sản phẩm công nghệ"]},
    {"id": "physical_education", "name": "Giáo dục thể chất", "grades": [1, 2, 3, 4, 5], "status": "required",
     "strands": ["vận động cơ bản", "trò chơi vận động", "kĩ năng phối hợp", "vệ sinh và an toàn"]},
    {"id": "arts", "name": "Nghệ thuật (Âm nhạc, Mĩ thuật)", "grades": [1, 2, 3, 4, 5], "status": "required",
     "strands": ["âm nhạc và nhịp điệu", "hát và nghe nhạc", "đường nét và hình", "màu sắc và bố cục", "sáng tạo và trình bày"]},
    {"id": "experiential", "name": "Hoạt động trải nghiệm", "grades": [1, 2, 3, 4, 5], "status": "required",
     "strands": ["phát triển bản thân", "quan hệ gia đình và nhà trường", "quan hệ cộng đồng", "môi trường và quê hương", "hướng nghiệp ban đầu"]},
    {"id": "ethnic_language_elective", "name": "Tiếng dân tộc thiểu số (tự chọn)", "grades": [1, 2, 3, 4, 5], "status": "elective",
     "strands": ["nghe nói đọc viết theo chương trình tiếng dân tộc được cơ sở giáo dục lựa chọn"],
     "delivery_rule": "Môn tự chọn; ngôn ngữ và học liệu phụ thuộc địa phương và điều kiện của cơ sở giáo dục."},
)


def _unit(
    unit_id: str, grade: int, subject: str, title: str,
    topics: tuple[str, ...], outcomes: tuple[str, ...],
    example: str, question: str, answers: tuple[str, ...], explanation: str,
) -> dict[str, Any]:
    return {
        "id": unit_id, "grade": grade, "subject": subject, "title": title,
        "topics": list(topics), "learning_outcomes": list(outcomes),
        "example": example, "check_question": question,
        "accepted_answers": list(answers), "explanation": explanation,
    }


UNITS: tuple[dict[str, Any], ...] = (
    # GRADE 1
    _unit("g1-vietnamese", 1, "vietnamese", "Chữ cái, tiếng, từ và câu đầu tiên",
          ("29 chữ cái tiếng Việt; nguyên âm và phụ âm", "âm đầu, vần, thanh điệu và cấu tạo tiếng",
           "đọc từ và câu ngắn; hiểu thông tin trực tiếp", "viết chữ, từ, câu; chính tả ban đầu",
           "nghe, nói, giới thiệu bản thân và kể việc quen thuộc", "làm quen truyện, thơ và sách"),
          ("nhận diện và viết chữ đã học", "đọc câu ngắn và nêu được ý chính đơn giản",
           "viết được từ/câu theo mẫu và nói rõ ý"),
          "Tiếng 'ba' gồm âm đầu b và phần vần a; câu 'Ba đi làm.' có ý trọn vẹn.",
          "Trong tiếng 'ba', chữ nào đứng đầu?", ("b",),
          "Chữ b là phụ âm đầu; a là phần vần."),
    _unit("g1-mathematics", 1, "mathematics", "Số, phép tính và hình dạng quanh em",
          ("đếm, đọc, viết, so sánh và sắp xếp số trong phạm vi đã học", "cộng và trừ qua đồ vật/tranh",
           "bài toán có lời văn một bước", "hình phẳng và khối quen thuộc", "độ dài, thời gian, tiền trong tình huống đơn giản",
           "quy luật lặp và thu thập thông tin trực quan"),
          ("dùng số để mô tả số lượng", "chọn phép tính phù hợp với tình huống", "nhận biết hình và đo lường đơn giản"),
          "Có 3 quả táo, thêm 2 quả thì có 5 quả.",
          "3 + 2 bằng bao nhiêu?", ("5", "năm"),
          "Cộng là gộp hai nhóm; 3 gộp với 2 được 5."),
    _unit("g1-ethics", 1, "ethics", "Em, gia đình, trường học và quy tắc đầu tiên",
          ("tự chăm sóc và giữ gìn đồ dùng", "yêu thương và lễ phép với người thân",
           "kính trọng thầy cô, thân thiện với bạn", "thực hiện nội quy lớp học",
           "trung thực, biết xin lỗi và cảm ơn", "nhận biết tình huống an toàn"),
          ("nêu được việc làm phù hợp trong gia đình/trường học", "biết nói lời lịch sự",
           "biết tìm người lớn đáng tin cậy khi cần hỗ trợ"),
          "Khi mượn đồ của bạn, em hỏi xin phép và trả lại đúng chỗ.",
          "Trước khi mượn đồ của bạn, em nên làm gì?", ("xin phép", "hỏi xin phép"),
          "Xin phép thể hiện sự tôn trọng quyền sử dụng đồ dùng của người khác."),
    _unit("g1-foreign", 1, "foreign_language_1", "Làm quen ngoại ngữ và giao tiếp rất đơn giản",
          ("âm và chữ cái của ngoại ngữ được nhà trường chọn", "chào hỏi và giới thiệu tên",
           "số đếm, màu sắc, đồ vật lớp học", "gia đình, bạn bè và chỉ dẫn lớp học",
           "nghe và nhắc lại từ/cụm ngắn; phản hồi bằng lời hoặc hình ảnh"),
          ("nhận biết và dùng một số từ/cụm quen thuộc", "hiểu chỉ dẫn lớp học ngắn khi có ngữ cảnh",
           "tham gia hội thoại mẫu đơn giản"),
          "Ví dụ tiếng Anh: 'Hello', 'My name is…', 'Thank you'.",
          "Trong tiếng Anh, lời chào 'Hello' dùng để làm gì?",
          ("chào hỏi", "lời chào"),
          "Đây là ví dụ tiếng Anh; ngoại ngữ thực tế phụ thuộc lựa chọn của trường."),
    _unit("g1-tnxh", 1, "natural_social_science", "Cơ thể, gia đình, trường học và thiên nhiên",
          ("các bộ phận cơ thể và giác quan", "ăn uống, vệ sinh và nghỉ ngơi",
           "thành viên gia đình và công việc quen thuộc", "trường học và cộng đồng xung quanh",
           "cây, con vật và nhu cầu sống", "thời tiết, ngày đêm và an toàn"),
          ("gọi tên được một số bộ phận và nhu cầu chăm sóc", "mô tả người/vật quen thuộc",
           "nhận biết một số việc làm an toàn"),
          "Cây cần nước, ánh sáng và không khí để phát triển.",
          "Cây cần yếu tố nào để phát triển?", ("nước", "ánh sáng", "không khí"),
          "Nhiều yếu tố phối hợp giúp cây sống; câu trả lời nêu một yếu tố đúng."),
    _unit("g1-pe", 1, "physical_education", "Tư thế, vận động cơ bản và chơi an toàn",
          ("đội hình và tư thế cơ bản", "đi, chạy, nhảy và giữ thăng bằng phù hợp",
           "phối hợp tay mắt trong trò chơi", "tuân thủ luật chơi và không gian an toàn",
           "vệ sinh cá nhân và uống nước phù hợp"),
          ("nhận biết cách chơi an toàn", "mô tả được một số vận động cơ bản",
           "biết dừng và báo người lớn khi có tình huống không an toàn"),
          "Trước trò chơi, cần nghe hướng dẫn và kiểm tra khu vực chơi.",
          "Khi chưa hiểu luật chơi, em nên làm gì?", ("hỏi người hướng dẫn", "hỏi lại"),
          "Hiểu luật và hướng dẫn giúp tham gia hoạt động an toàn."),
    _unit("g1-arts", 1, "arts", "Âm thanh, nhịp điệu, nét và màu",
          ("nghe và nhận biết âm thanh cao/thấp, to/nhỏ", "nhịp đều và mẫu lặp đơn giản",
           "đường nét, hình cơ bản và màu sắc", "vẽ/nặn/xé dán theo ý tưởng",
           "giới thiệu sản phẩm và tôn trọng sản phẩm của bạn"),
          ("nêu được một đặc điểm của âm thanh hoặc hình ảnh", "diễn đạt ý tưởng bằng lời và hình"),
          "Có thể dùng hình vuông làm thân nhà và hình tam giác làm mái trong một bức tranh.",
          "Hình nào có thể dùng làm mái nhà trong ví dụ trên?", ("tam giác", "hình tam giác"),
          "Hình tam giác là một lựa chọn tạo hình; nghệ thuật cho phép nhiều cách thể hiện."),
    _unit("g1-experience", 1, "experiential", "Làm quen bản thân, lớp học và gia đình",
          ("sở thích, điểm mạnh và đồ dùng cá nhân", "nề nếp học tập và sinh hoạt",
           "giao tiếp với thầy cô, bạn bè và gia đình", "giữ lớp học sạch đẹp",
           "tham gia hoạt động chung và biết nhờ giúp đỡ"),
          ("nêu được việc mình có thể tự làm", "tham gia quy tắc chung",
           "biết chia sẻ một trải nghiệm ngắn"),
          "Sau khi học xong, em xếp sách vở và đồ dùng đúng nơi quy định.",
          "Sau khi dùng xong đồ dùng lớp học, em nên làm gì?",
          ("cất đúng chỗ", "xếp đúng chỗ", "cất gọn"),
          "Cất đồ đúng nơi giúp giữ gìn tài sản chung."),

    # GRADE 2
    _unit("g2-vietnamese", 2, "vietnamese", "Đọc trôi chảy, hiểu đoạn và viết đoạn ngắn",
          ("củng cố âm/vần, chính tả và dấu câu", "đọc thành tiếng và đọc hiểu văn bản ngắn",
           "từ chỉ sự vật, hoạt động, đặc điểm trong ngữ cảnh", "câu kể, câu hỏi và câu đề nghị đơn giản",
           "viết đoạn ngắn theo trình tự", "nghe kể và thuật lại sự việc"),
          ("đọc đoạn ngắn và trả lời câu hỏi", "viết đoạn có câu mở đầu và ý liên kết",
           "nói/ nghe theo lượt và đúng chủ đề"),
          "Đoạn kể việc thường có trình tự: trước tiên, tiếp theo, cuối cùng.",
          "Từ nào chỉ trình tự ở bước đầu?", ("trước tiên", "đầu tiên"),
          "Từ chỉ trình tự giúp người đọc theo dõi diễn biến."),
    _unit("g2-mathematics", 2, "mathematics", "Mở rộng số, phép tính và đo lường",
          ("đọc, viết, so sánh số lớn hơn đã học và giá trị hàng", "cộng, trừ và làm quen nhân/chia qua nhóm bằng nhau",
           "giải bài toán một hoặc hai bước đơn giản", "đo độ dài, khối lượng, dung tích và thời gian",
           "nhận biết hình, đường gấp khúc và chu vi trực quan", "đọc bảng/biểu đồ tranh đơn giản"),
          ("chọn phép tính và trình bày cách làm", "dùng đơn vị đo phù hợp",
           "đọc dữ liệu đơn giản"),
          "4 nhóm, mỗi nhóm 2 chiếc bút, có tất cả 8 chiếc bút.",
          "4 nhóm, mỗi nhóm 2 chiếc, có tất cả bao nhiêu chiếc?",
          ("8", "tám"),
          "Có thể tính 2 + 2 + 2 + 2 hoặc 4 × 2."),
    _unit("g2-ethics", 2, "ethics", "Trách nhiệm, thật thà và quan tâm",
          ("chăm sóc bản thân và quản lí đồ dùng", "yêu thương và chia sẻ trong gia đình",
           "tôn trọng bạn, thầy cô và người lao động", "thực hiện nội quy và giữ lời hứa",
           "trung thực, bảo vệ của công và môi trường", "nhận biết hành vi an toàn"),
          ("giải thích được vì sao cần giữ lời hứa", "chọn cách ứng xử có trách nhiệm",
           "biết chia sẻ và hợp tác"),
          "Nhặt được đồ của người khác thì báo người có trách nhiệm để trả lại.",
          "Nhặt được đồ không phải của mình, em nên làm gì?",
          ("trả lại", "tìm người để trả lại", "báo người lớn để trả lại"),
          "Tôn trọng tài sản và trung thực là những hành vi có trách nhiệm."),
    _unit("g2-foreign", 2, "foreign_language_1", "Từ vựng quen thuộc và mẫu câu ngắn",
          ("chủ đề gia đình, trường học, cơ thể và đồ chơi", "màu sắc, số đếm, thức ăn và con vật",
           "lời chào, cảm ơn và yêu cầu lịch sự", "nghe hiểu từ/câu ngắn trong ngữ cảnh",
           "hỏi–đáp theo mẫu về tên, đồ vật và sở thích"),
          ("dùng từ và mẫu câu quen thuộc", "hiểu câu hỏi ngắn", "phản hồi đơn giản bằng lời hoặc văn bản"),
          "Ví dụ tiếng Anh: 'I like apples.' nghĩa là 'Tôi thích táo.'",
          "Câu 'I like apples' diễn đạt điều gì?",
          ("thích táo", "tôi thích táo"),
          "Đây là câu mẫu; thay từ theo vốn từ đã học."),
    _unit("g2-tnxh", 2, "natural_social_science", "Sức khỏe, cộng đồng và môi trường",
          ("cơ quan bên ngoài và chăm sóc cơ thể", "bữa ăn, vệ sinh, vận động và nghỉ ngơi",
           "quan hệ trong gia đình và trường học", "địa điểm và hoạt động ở cộng đồng",
           "đặc điểm và môi trường sống của cây/con vật", "nước, không khí, thời tiết và bảo vệ môi trường"),
          ("mô tả cách chăm sóc sức khỏe", "nhận ra mối liên hệ sinh vật–môi trường",
           "đề xuất việc làm giữ gìn môi trường"),
          "Rác được phân loại và bỏ đúng nơi giúp môi trường sạch hơn.",
          "Rác cần được bỏ ở đâu?", ("thùng rác", "đúng nơi quy định"),
          "Bỏ rác đúng nơi là một hành vi bảo vệ môi trường."),
    _unit("g2-pe", 2, "physical_education", "Phối hợp vận động và trò chơi theo luật",
          ("kết hợp đi/chạy/nhảy và giữ thăng bằng", "ném, bắt, chuyền đồ vật nhẹ phù hợp",
           "trò chơi vận động và tuân thủ hiệu lệnh", "nhận biết không gian cá nhân",
           "khởi động, nghỉ và vệ sinh phù hợp"),
          ("mô tả luật chơi và cách phối hợp", "nhận biết hành vi an toàn"),
          "Trong trò chơi chuyền bóng, cần quan sát bạn và chuyền trong phạm vi an toàn.",
          "Khi chuyền bóng cho bạn, cần làm gì?", ("quan sát bạn", "chuyền an toàn"),
          "Quan sát hướng và khoảng cách giúp hạn chế va chạm."),
    _unit("g2-arts", 2, "arts", "Mẫu nhịp, tranh theo chủ đề và cảm nhận nghệ thuật",
          ("nhịp đều, nhanh/chậm và âm sắc", "hát hoặc đọc nhịp theo hướng dẫn",
           "pha/chọn màu và tạo hình từ hình cơ bản", "tranh theo chủ đề gia đình, thiên nhiên, trường học",
           "nhận xét sản phẩm bằng lời tích cực"),
          ("nhận biết một mẫu nhịp hoặc màu", "tạo sản phẩm theo ý tưởng", "nói được điều mình muốn thể hiện"),
          "Một mẫu màu luân phiên đỏ–vàng có thể tiếp tục đỏ–vàng.",
          "Sau đỏ–vàng–đỏ, màu tiếp theo trong mẫu là gì?", ("vàng",),
          "Mẫu luân phiên hai màu lặp lại theo cùng thứ tự."),
    _unit("g2-experience", 2, "experiential", "Tự quản lí học tập và quan hệ bạn bè",
          ("chuẩn bị sách vở và góc học tập", "lập việc cần làm đơn giản",
           "lắng nghe, chia sẻ, chờ lượt và giải quyết bất đồng", "việc tốt với gia đình và cộng đồng",
           "giữ vệ sinh và chăm sóc môi trường"),
          ("lập danh sách việc nhỏ", "hợp tác và giao tiếp tôn trọng",
           "tự đánh giá việc đã hoàn thành"),
          "Danh sách chuẩn bị ngày mai có thể gồm sách, vở và bút theo thời khóa biểu.",
          "Công cụ nào giúp nhớ những việc cần làm?", ("danh sách", "bảng việc cần làm"),
          "Danh sách giúp sắp xếp và theo dõi nhiệm vụ."),

    # GRADE 3
    _unit("g3-vietnamese", 3, "vietnamese", "Đọc hiểu nhiều kiểu văn bản và viết bài ngắn",
          ("đọc truyện, thơ, văn bản thông tin và văn bản hướng dẫn", "xác định nhân vật, sự việc, ý chính và thông tin",
           "mở rộng từ vựng, từ đồng nghĩa/trái nghĩa theo ngữ cảnh", "câu và dấu câu; liên kết câu trong đoạn",
           "viết đoạn kể, tả hoặc giới thiệu theo yêu cầu", "trình bày ý kiến và nghe phản hồi"),
          ("tóm tắt nội dung bằng lời của mình", "viết đoạn có trình tự và chi tiết phù hợp",
           "phân biệt thông tin trong văn bản với suy nghĩ cá nhân"),
          "Khi tóm tắt truyện, nêu nhân vật, sự việc chính và kết thúc.",
          "Thông tin nào cần có trong một bản tóm tắt truyện?",
          ("nhân vật và sự việc chính", "nhân vật, sự việc chính và kết thúc"),
          "Tóm tắt giữ ý chính, không chép lại mọi chi tiết."),
    _unit("g3-mathematics", 3, "mathematics", "Bốn phép tính, bài toán và hình học",
          ("mở rộng số tự nhiên và cấu tạo số theo hàng", "cộng, trừ, nhân, chia và quan hệ giữa phép tính",
           "bảng nhân/chia và bài toán nhiều bước đơn giản", "làm quen phân số qua phần bằng nhau",
           "đo lường, chu vi và diện tích trực quan", "bảng số liệu và biểu đồ đơn giản"),
          ("lựa chọn phép tính phù hợp", "trình bày lời giải có bước", "đọc dữ liệu và đo lường"),
          "Một hình chữ nhật có chiều dài 5 đơn vị và chiều rộng 3 đơn vị có chu vi 16 đơn vị.",
          "Chu vi hình chữ nhật dài 5, rộng 3 là bao nhiêu?",
          ("16", "16 đơn vị"),
          "Chu vi = (5 + 3) × 2 = 16 đơn vị."),
    _unit("g3-ethics", 3, "ethics", "Tôn trọng, giữ lời và trách nhiệm cộng đồng",
          ("tự giác học tập và hoàn thành nhiệm vụ", "quan tâm, tôn trọng sự khác biệt",
           "giữ lời hứa và trung thực", "bảo vệ tài sản chung và môi trường",
           "biết ơn người lao động và người có công", "tham gia việc tốt ở trường và nơi ở"),
          ("phân tích lựa chọn ứng xử trong tình huống", "nêu lí do cho hành vi có trách nhiệm"),
          "Nếu không thể giữ lời hứa, cần báo sớm, nói thật và tìm cách khắc phục.",
          "Khi không thể thực hiện lời hứa, em nên làm gì?",
          ("báo và nói thật", "nói thật và tìm cách khắc phục"),
          "Trung thực và chịu trách nhiệm quan trọng hơn che giấu sai sót."),
    _unit("g3-foreign", 3, "foreign_language_1", "Bốn kĩ năng ngoại ngữ ở mức làm quen",
          ("nghe và nhận biết thông tin quen thuộc", "nói lời chào, giới thiệu và hỏi–đáp ngắn",
           "đọc từ/câu/đoạn rất ngắn có hỗ trợ", "viết từ và câu mẫu đơn giản",
           "chủ đề bản thân, gia đình, trường học, đồ ăn, hoạt động và môi trường"),
          ("hiểu và trao đổi thông tin quen thuộc", "đọc/viết câu ngắn theo mẫu"),
          "Ví dụ: 'Where do you live?' – 'I live in Da Nang.'",
          "Câu 'Where do you live?' hỏi về điều gì?",
          ("nơi ở", "bạn sống ở đâu"),
          "Câu hỏi dùng để hỏi nơi một người sinh sống."),
    _unit("g3-tnxh", 3, "natural_social_science", "Cơ thể, cộng đồng và các mối quan hệ tự nhiên",
          ("các cơ quan và chăm sóc sức khỏe", "an toàn ở nhà, trường và cộng đồng",
           "địa phương, nghề nghiệp và dịch vụ công cộng", "đặc điểm, nhu cầu và vòng đời sinh vật",
           "môi trường sống và bảo vệ đa dạng sinh vật", "Trái Đất, Mặt Trời, thời tiết và các mùa"),
          ("mô tả một mối quan hệ trong tự nhiên", "nêu cách chăm sóc sức khỏe và bảo vệ môi trường"),
          "Cây xanh cần ánh sáng, nước, không khí và chất dinh dưỡng phù hợp.",
          "Ánh sáng có vai trò gì đối với nhiều loài cây?",
          ("giúp cây quang hợp", "giúp cây phát triển"),
          "Ánh sáng cung cấp năng lượng cho quá trình quang hợp ở cây xanh."),
    _unit("g3-ict", 3, "informatics_technology", "Thiết bị số, thao tác cơ bản và an toàn",
          ("nhận biết máy tính và một số thiết bị vào/ra", "sử dụng bàn phím, chuột hoặc màn hình cảm ứng",
           "mở, lưu và tìm lại tệp theo hướng dẫn", "thông tin, dữ liệu và biểu diễn đơn giản",
           "trình tự thao tác và thuật toán không dùng mã", "quy tắc bảo mật và xin phép người lớn"),
          ("mô tả thao tác cơ bản trên thiết bị", "nhận biết thông tin cá nhân cần bảo vệ",
           "sắp xếp bước thực hiện công việc"),
          "Mật khẩu và thông tin cá nhân không nên chia sẻ công khai.",
          "Có nên đăng mật khẩu lên nơi công cộng không?",
          ("không", "không nên"),
          "Mật khẩu là thông tin bảo mật; cần giữ riêng và hỏi người lớn đáng tin cậy khi cần hỗ trợ."),
    _unit("g3-pe", 3, "physical_education", "Kĩ năng vận động, trò chơi và tinh thần đồng đội",
          ("phối hợp các động tác vận động cơ bản", "trò chơi vận động có quy tắc",
           "điều chỉnh hướng, tốc độ và khoảng cách an toàn", "hợp tác và tôn trọng bạn chơi",
           "vệ sinh, nghỉ ngơi và nhận biết dấu hiệu cần dừng hoạt động"),
          ("giải thích được một quy tắc trò chơi", "nhận biết cách tham gia an toàn và tôn trọng"),
          "Trong trò chơi nhóm, mọi người tuân thủ luật và không cố ý cản trở bạn.",
          "Khi bạn chưa sẵn sàng, có nên cố tình va vào bạn không?",
          ("không", "không nên"),
          "Tôn trọng không gian và sự an toàn của người cùng chơi."),
    _unit("g3-arts", 3, "arts", "Âm nhạc, hình ảnh và sáng tạo có chủ đề",
          ("nhận biết tiết tấu, giai điệu và nhạc cụ quen thuộc", "hát/nghe và thể hiện nhịp theo hướng dẫn",
           "đường nét, hình khối, màu nóng/lạnh ở mức làm quen", "bố cục và chất liệu tạo hình",
           "tưởng tượng, hoàn thiện và giới thiệu sản phẩm"),
          ("mô tả được yếu tố âm nhạc/hình ảnh", "tạo sản phẩm thể hiện chủ đề"),
          "Bố cục là cách sắp xếp hình ảnh và chi tiết trong một sản phẩm.",
          "Bố cục trong tranh nói về điều gì?",
          ("cách sắp xếp hình ảnh", "cách sắp xếp các chi tiết"),
          "Bố cục giúp người xem nhận biết trọng tâm và mối quan hệ giữa các phần."),
    _unit("g3-experience", 3, "experiential", "Tự học, hợp tác và tham gia cộng đồng",
          ("xác định nhiệm vụ và chuẩn bị đồ dùng", "lập kế hoạch ngắn và tự kiểm tra",
           "làm việc nhóm và giải quyết bất đồng", "tham gia hoạt động cộng đồng phù hợp",
           "bảo vệ môi trường và tìm hiểu nghề nghiệp"),
          ("lập được kế hoạch cho nhiệm vụ nhỏ", "hợp tác và phản hồi lịch sự"),
          "Một kế hoạch có mục tiêu, các bước, thời điểm và cách kiểm tra kết quả.",
          "Một kế hoạch tốt cần nêu điều gì?",
          ("mục tiêu và các bước", "mục tiêu, bước thực hiện và cách kiểm tra"),
          "Kế hoạch cần rõ việc cần làm và cách biết đã hoàn thành."),

    # GRADE 4
    _unit("g4-vietnamese", 4, "vietnamese", "Đọc sâu, hiểu chủ đề và viết bài có bố cục",
          ("đọc truyện, thơ, văn bản thông tin, miêu tả và hướng dẫn", "xác định chủ đề, ý chính, chi tiết và đặc điểm nhân vật",
           "nghĩa từ, thành ngữ quen thuộc và lựa chọn từ phù hợp", "cấu tạo câu, thành phần câu và liên kết đoạn",
           "viết bài kể chuyện, miêu tả, thư/đơn và văn bản giới thiệu", "thảo luận, trình bày và lắng nghe"),
          ("dùng chi tiết làm căn cứ khi trả lời", "viết bài có mở bài, thân bài và kết bài phù hợp",
           "phân biệt điều văn bản nêu với suy luận của người đọc"),
          "Khi nhận xét nhân vật, nêu hành động/lời nói trong truyện làm căn cứ.",
          "Muốn nhận xét nhân vật có căn cứ, cần dựa vào đâu?",
          ("hành động và lời nói", "chi tiết trong văn bản"),
          "Nhận xét cần có bằng chứng từ văn bản, không chỉ dựa vào cảm tính."),
    _unit("g4-mathematics", 4, "mathematics", "Số lớn, phép tính, phân số và đo lường",
          ("đọc, viết, so sánh và phân tích số tự nhiên nhiều chữ số", "thực hiện bốn phép tính và bài toán nhiều bước",
           "phân số, so sánh và phép tính theo nội dung đã học", "đại lượng và chuyển đổi đơn vị thông dụng",
           "góc, đường thẳng, hình phẳng và chu vi/diện tích", "đọc bảng, biểu đồ và giải quyết vấn đề thực tế"),
          ("giải thích cách tính và kiểm tra kết quả", "chọn đơn vị và công thức phù hợp",
           "dùng dữ liệu để trả lời câu hỏi"),
          "Phân số 1/2 biểu thị một trong hai phần bằng nhau của một đơn vị.",
          "Trong phân số 1/2, mẫu số 2 cho biết điều gì?",
          ("đơn vị được chia thành hai phần bằng nhau", "chia thành hai phần bằng nhau"),
          "Mẫu số cho biết số phần bằng nhau của đơn vị."),
    _unit("g4-ethics", 4, "ethics", "Biết ơn, công bằng và trách nhiệm với cộng đồng",
          ("biết ơn người lao động và người có công", "tôn trọng sự khác biệt và quyền của người khác",
           "trung thực, tự giác và giữ lời hứa", "bảo vệ của công và tài nguyên",
           "tham gia hoạt động cộng đồng", "giải quyết bất đồng bằng trao đổi tôn trọng"),
          ("đưa ra lựa chọn có lí do", "nêu được trách nhiệm cá nhân trong tập thể"),
          "Khi thấy tài sản chung bị hỏng, báo người có trách nhiệm thay vì che giấu.",
          "Vì sao cần bảo vệ tài sản chung?",
          ("vì mọi người cùng sử dụng", "vì đó là tài sản của tập thể"),
          "Tài sản chung phục vụ nhiều người và cần được mọi người gìn giữ."),
    _unit("g4-foreign", 4, "foreign_language_1", "Giao tiếp theo chủ đề và đọc viết đoạn ngắn",
          ("nghe lấy thông tin chính trong hội thoại quen thuộc", "nói về bản thân, gia đình, trường học và hoạt động",
           "đọc đoạn ngắn và tìm chi tiết", "viết câu/đoạn ngắn theo mẫu",
           "từ vựng theo chủ đề; cấu trúc câu hỏi, khẳng định và phủ định cơ bản"),
          ("trao đổi được thông tin quen thuộc", "đọc lấy ý chính và viết thông điệp ngắn"),
          "Ví dụ: 'I usually go to school in the morning.'",
          "Từ 'usually' diễn tả điều gì?",
          ("thường xuyên", "thường"),
          "Trạng từ tần suất cho biết hành động xảy ra thường xuyên đến mức nào."),
    _unit("g4-history-geography", 4, "history_geography", "Lịch sử địa phương, Việt Nam và bản đồ",
          ("khái niệm thời gian lịch sử, nguồn tư liệu và di tích", "một số giai đoạn, sự kiện và nhân vật tiêu biểu trong lịch sử Việt Nam",
           "địa phương và các vùng địa lí Việt Nam", "địa hình, khí hậu, sông ngòi và tài nguyên",
           "dân cư, hoạt động sản xuất và văn hóa vùng miền", "đọc lược đồ/bản đồ và chú giải"),
          ("sắp xếp sự kiện theo trình tự thời gian", "đọc thông tin địa lí cơ bản từ bản đồ",
           "tôn trọng sự đa dạng vùng miền"),
          "Chú giải bản đồ giải thích kí hiệu và màu sắc được dùng trên bản đồ.",
          "Chú giải bản đồ có tác dụng gì?",
          ("giải thích kí hiệu bản đồ", "giúp hiểu kí hiệu và màu sắc"),
          "Đọc chú giải trước khi diễn giải các kí hiệu trên bản đồ."),
    _unit("g4-science", 4, "science", "Vật chất, năng lượng và thế giới sống",
          ("đặc điểm và tính chất của một số vật liệu/chất", "nước, không khí và sự thay đổi có thể quan sát",
           "ánh sáng, âm thanh, nhiệt và sử dụng năng lượng an toàn", "nhu cầu sống của thực vật và động vật",
           "cơ quan cơ thể và chăm sóc sức khỏe", "quan sát, đặt câu hỏi và ghi kết quả"),
          ("nêu được câu hỏi khoa học đơn giản", "phân biệt quan sát với dự đoán",
           "giải thích hiện tượng quen thuộc bằng kiến thức đã học"),
          "Bóng xuất hiện khi ánh sáng bị vật cản chắn lại.",
          "Bóng thường xuất hiện khi điều gì xảy ra?",
          ("ánh sáng bị vật cản", "vật cản ánh sáng"),
          "Bóng hình thành do ánh sáng truyền tới bị vật chắn."),
    _unit("g4-ict", 4, "informatics_technology", "Dữ liệu, phần mềm và thiết kế công nghệ",
          ("quản lí tệp và thư mục theo hướng dẫn", "soạn thảo văn bản và trình bày thông tin",
           "tìm kiếm thông tin với nguồn được hướng dẫn", "tư duy thuật toán: trình tự, lặp và điều kiện ở mức làm quen",
           "an toàn, quyền riêng tư và ứng xử số", "quy trình thiết kế: xác định nhu cầu, đề xuất, tạo và thử sản phẩm"),
          ("tạo sản phẩm số đơn giản", "mô tả thuật toán bằng các bước", "biết kiểm tra độ tin cậy và an toàn của thông tin"),
          "Thuật toán là một dãy bước rõ ràng để giải quyết một nhiệm vụ.",
          "Thuật toán là gì?",
          ("dãy bước rõ ràng để giải quyết nhiệm vụ", "các bước giải quyết một vấn đề"),
          "Một thuật toán cần có bước rõ, có thứ tự và có thể thực hiện."),
    _unit("g4-pe", 4, "physical_education", "Phối hợp vận động, luật chơi và tinh thần thể thao",
          ("kết hợp vận động và điều chỉnh theo không gian", "trò chơi/hoạt động thể thao phù hợp lứa tuổi",
           "luật chơi, vai trò và hợp tác nhóm", "khởi động, hồi phục và nhận biết dấu hiệu cần dừng",
           "tôn trọng đối thủ và tinh thần fair-play"),
          ("giải thích quy tắc và cách chơi an toàn", "thể hiện tinh thần hợp tác và tôn trọng"),
          "Fair-play là chơi trung thực, tôn trọng luật và người cùng chơi.",
          "Fair-play yêu cầu người chơi làm gì?",
          ("chơi trung thực và tôn trọng luật", "tôn trọng luật và người chơi"),
          "Tinh thần thể thao coi trọng sự trung thực và an toàn hơn việc thắng bằng mọi giá."),
    _unit("g4-arts", 4, "arts", "Cảm thụ, biểu diễn và tạo hình có chủ đích",
          ("giai điệu, tiết tấu, hình thức và sắc thái âm nhạc", "thể hiện âm nhạc theo năng lực và hướng dẫn",
           "đường nét, hình khối, màu, chất liệu và bố cục", "quan sát và thể hiện cảnh vật/con người",
           "giới thiệu, nhận xét sản phẩm dựa trên yếu tố nghệ thuật"),
          ("nhận biết yếu tố tạo nên cảm xúc nghệ thuật", "giải thích lựa chọn màu, hình hoặc nhịp"),
          "Tương phản sáng–tối giúp làm nổi bật một phần của tranh.",
          "Tương phản sáng–tối có thể giúp điều gì trong tranh?",
          ("làm nổi bật chi tiết", "tạo điểm nhấn"),
          "Sự khác biệt về độ sáng tạo điểm nhấn thị giác."),
    _unit("g4-experience", 4, "experiential", "Dự án nhỏ, cộng đồng và định hướng sở thích",
          ("quản lí thời gian và nhiệm vụ học tập", "hợp tác trong dự án nhóm",
           "tham gia việc tốt và hoạt động cộng đồng", "bảo vệ môi trường và di sản địa phương",
           "tìm hiểu nghề nghiệp và sở thích cá nhân", "đánh giá quá trình và kết quả"),
          ("lập kế hoạch dự án nhỏ", "phân công và phối hợp", "rút kinh nghiệm sau hoạt động"),
          "Một dự án nhóm cần mục tiêu chung, phân công và thời hạn.",
          "Ba yếu tố nào giúp một dự án nhóm hoạt động tốt?",
          ("mục tiêu, phân công, thời hạn", "mục tiêu chung, phân công và thời hạn"),
          "Mục tiêu rõ, vai trò rõ và thời gian rõ giúp nhóm phối hợp."),

    # GRADE 5
    _unit("g5-vietnamese", 5, "vietnamese", "Đọc phân tích, viết bài hoàn chỉnh và thuyết trình",
          ("đọc văn bản văn học và thông tin; xác định chủ đề và thông điệp", "so sánh chi tiết, nhận xét nhân vật và suy luận có căn cứ",
           "mở rộng từ loại, câu ghép/liên kết và dấu câu theo chương trình", "viết bài kể, tả, giải thích/giới thiệu và thư",
           "lập dàn ý, phát triển đoạn và chỉnh sửa bản viết", "thuyết trình và trao đổi có lí lẽ"),
          ("phân biệt bằng chứng và ý kiến", "viết bài có bố cục và liên kết", "trình bày suy nghĩ rõ ràng"),
          "Một ý kiến thuyết phục cần lí do và chi tiết/bằng chứng hỗ trợ.",
          "Điều gì giúp một ý kiến có sức thuyết phục?",
          ("lí do và bằng chứng", "lí lẽ và dẫn chứng"),
          "Lí do giải thích; bằng chứng hỗ trợ cho nhận định."),
    _unit("g5-mathematics", 5, "mathematics", "Phân số, số thập phân, phần trăm và vận dụng",
          ("ôn tập số tự nhiên và bốn phép tính", "phân số và các phép tính theo nội dung đã học",
           "số thập phân và phép tính với số thập phân", "tỉ số, tỉ lệ/phần trăm và bài toán thực tế",
           "đơn vị đo, diện tích, thể tích và hình học", "bảng số liệu, biểu đồ và giải quyết vấn đề nhiều bước"),
          ("chọn chiến lược và kiểm tra tính hợp lí của kết quả", "dùng phần trăm/tỉ số trong tình huống phù hợp",
           "trình bày lời giải rõ ràng"),
          "25% nghĩa là 25 phần trong 100 phần bằng nhau.",
          "25% tương đương phân số nào?", ("25/100", "1/4"),
          "25/100 rút gọn được thành 1/4."),
    _unit("g5-ethics", 5, "ethics", "Công dân nhỏ tuổi, công bằng và trách nhiệm",
          ("tự chủ, tự giác và có trách nhiệm", "tôn trọng quyền và sự khác biệt của người khác",
           "trung thực, công bằng và giải quyết mâu thuẫn hòa bình", "bảo vệ môi trường, di sản và tài sản chung",
           "yêu quê hương, đất nước và tôn trọng cộng đồng", "đánh giá hậu quả của lựa chọn"),
          ("giải thích được trách nhiệm trong tình huống", "đề xuất cách giải quyết tôn trọng và an toàn"),
          "Khi bất đồng, các bên nên lắng nghe, nêu lí do và tìm thỏa thuận phù hợp.",
          "Cách phù hợp để giải quyết bất đồng là gì?",
          ("lắng nghe và trao đổi", "lắng nghe, trao đổi và thỏa thuận"),
          "Đối thoại tôn trọng giúp giải quyết bất đồng mà không làm tổn thương người khác."),
    _unit("g5-foreign", 5, "foreign_language_1", "Giao tiếp, đọc hiểu và viết đoạn ngắn theo chủ đề",
          ("nghe hiểu ý chính và thông tin cụ thể trong tình huống quen thuộc", "hội thoại về bản thân, trường học, gia đình, sức khỏe, môi trường và cộng đồng",
           "đọc đoạn văn ngắn và suy ra nghĩa từ ngữ cảnh", "viết đoạn/thông điệp ngắn có trình tự",
           "cấu trúc câu cơ bản, thì và từ nối theo chương trình được chọn"),
          ("dùng ngoại ngữ để trao đổi thông tin quen thuộc", "đọc và viết văn bản ngắn có mục đích"),
          "Ví dụ: 'We should keep our school clean.'",
          "Câu mẫu khuyên chúng ta làm gì?",
          ("giữ trường học sạch", "giữ gìn trường học sạch sẽ"),
          "Cụm 'should' diễn đạt lời khuyên hoặc điều nên làm."),
    _unit("g5-history-geography", 5, "history_geography", "Lịch sử dân tộc, địa lí Việt Nam và thế giới",
          ("các giai đoạn lịch sử và sự kiện/nhân vật tiêu biểu", "bảo tồn di tích và trân trọng di sản",
           "đọc bản đồ Việt Nam và thế giới", "địa hình, khí hậu, dân cư và hoạt động kinh tế",
           "vùng kinh tế–xã hội, tên địa giới và bản đồ theo nội dung cập nhật", "mối quan hệ giữa con người, tài nguyên và môi trường"),
          ("xếp sự kiện theo thời gian và nêu ý nghĩa khái quát", "đọc bản đồ và chú giải",
           "nhận biết thông tin địa lí cần cập nhật theo thời điểm"),
          "Bản đồ và số liệu địa lí cần ghi rõ thời điểm và nguồn.",
          "Vì sao khi dùng số liệu dân số cần xem thời điểm thống kê?",
          ("vì dân số thay đổi theo thời gian", "để biết số liệu còn phù hợp"),
          "Số liệu dân số biến động; phải nêu năm và nguồn thống kê."),
    _unit("g5-science", 5, "science", "Sự sống, sức khỏe, vật chất, năng lượng và môi trường",
          ("đặc điểm và biến đổi của một số chất", "nguồn năng lượng, sử dụng tiết kiệm và an toàn",
           "sinh trưởng, phát triển và vòng đời ở sinh vật", "cơ thể người, vệ sinh và thay đổi khi lớn lên theo cách khoa học phù hợp lứa tuổi",
           "chuỗi thức ăn và quan hệ trong môi trường", "tác động con người và bảo vệ hệ sinh thái"),
          ("giải thích hiện tượng bằng quan sát và kiến thức", "đề xuất cách tiết kiệm tài nguyên",
           "phân biệt dữ kiện, dự đoán và kết luận"),
          "Chuỗi thức ăn mô tả quan hệ dinh dưỡng giữa các sinh vật.",
          "Trong chuỗi cỏ → thỏ → cáo, sinh vật nào ăn cỏ?",
          ("thỏ",),
          "Mũi tên thể hiện hướng truyền vật chất và năng lượng trong chuỗi thức ăn."),
    _unit("g5-ict", 5, "informatics_technology", "Sản phẩm số, thuật toán và công dân số",
          ("quản lí thông tin/tệp và tạo sản phẩm số", "soạn thảo và trình bày văn bản hoặc nội dung số",
           "tìm kiếm, chọn lọc và ghi nguồn thông tin", "thuật toán có trình tự, lặp và điều kiện; lập trình trực quan theo học liệu",
           "quyền riêng tư, mật khẩu, bản quyền và giao tiếp số an toàn", "quy trình thiết kế, thử nghiệm và cải tiến sản phẩm"),
          ("tạo sản phẩm số phục vụ học tập", "mô tả hoặc xây dựng thuật toán đơn giản",
           "biết xin phép, ghi nguồn và bảo vệ thông tin"),
          "Khi dùng hình ảnh của người khác trong bài trình bày, cần tôn trọng bản quyền và ghi nguồn theo hướng dẫn.",
          "Dùng hình ảnh của người khác cần lưu ý điều gì?",
          ("bản quyền và ghi nguồn", "xin phép và ghi nguồn"),
          "Tôn trọng quyền tác giả và ghi nguồn giúp sử dụng thông tin có trách nhiệm."),
    _unit("g5-pe", 5, "physical_education", "Vận dụng kĩ năng, tự đánh giá và chơi đẹp",
          ("củng cố kĩ năng vận động và phối hợp", "tham gia hoạt động thể thao theo luật và điều kiện an toàn",
           "hợp tác, vai trò trong nhóm và tinh thần fair-play", "nhận biết giới hạn cá nhân và dấu hiệu cần dừng",
           "thói quen vệ sinh, nghỉ ngơi và chăm sóc sức khỏe"),
          ("giải thích nguyên tắc tham gia an toàn", "tự nhận xét kĩ năng đã học mà không so sánh cơ thể với người khác"),
          "Thể thao học đường hướng đến sức khỏe, hợp tác và tôn trọng.",
          "Mục tiêu quan trọng của thể thao học đường ngoài kết quả là gì?",
          ("sức khỏe và hợp tác", "sức khỏe, an toàn và tinh thần đồng đội"),
          "Giáo dục thể chất phát triển vận động và thói quen lành mạnh."),
    _unit("g5-arts", 5, "arts", "Tổng hợp và trình bày ý tưởng nghệ thuật",
          ("nhận biết thể loại, giai điệu và sắc thái âm nhạc", "thể hiện âm nhạc theo năng lực cá nhân",
           "bố cục, điểm nhấn, màu sắc và chất liệu", "kết hợp hình ảnh, lời kể và âm thanh trong dự án",
           "trình bày và phản hồi tôn trọng"),
          ("giải thích được lựa chọn sáng tạo", "hoàn thiện và giới thiệu sản phẩm theo chủ đề"),
          "Một áp phích rõ ràng thường có tiêu đề, hình ảnh trọng tâm và thông tin dễ đọc.",
          "Phần nào giúp người xem biết chủ đề chính của áp phích?",
          ("tiêu đề",),
          "Tiêu đề nêu chủ đề; hình ảnh và nội dung bổ trợ thông điệp."),
    _unit("g5-experience", 5, "experiential", "Tổng kết tiểu học và chuẩn bị chuyển cấp",
          ("tự đánh giá sở trường và điều cần rèn luyện", "quản lí thời gian, đồ dùng và nhiệm vụ học tập",
           "hợp tác và tham gia trách nhiệm cộng đồng", "tìm hiểu nghề nghiệp và giá trị lao động",
           "kĩ năng tự bảo vệ, tìm kiếm hỗ trợ và sử dụng công nghệ có trách nhiệm",
           "lập kế hoạch chuyển tiếp lên trung học cơ sở"),
          ("xác định mục tiêu học tập tiếp theo", "biết tìm nguồn trợ giúp đáng tin cậy",
           "tổng kết trải nghiệm và rút kinh nghiệm"),
          "Kế hoạch chuyển cấp có thể gồm mục tiêu, việc cần chuẩn bị và người có thể hỗ trợ.",
          "Khi gặp khó khăn ở trường, em nên tìm ai để được hỗ trợ?",
          ("thầy cô hoặc người lớn đáng tin cậy", "giáo viên và người lớn đáng tin cậy"),
          "Tìm người hỗ trợ phù hợp là một kĩ năng tự bảo vệ và học tập."),
)


SOURCES: tuple[dict[str, str], ...] = (
    {
        "title": "Chương trình giáo dục phổ thông tổng thể – Bộ Giáo dục và Đào tạo",
        "url": "https://moet.gov.vn/content/tintuc/Lists/News/Attachments/8421/chuong-trinh-tong-the-ctgdpt-2018.pdf",
        "use": "Khung chương trình, phẩm chất/năng lực, môn học và các mạch nội dung.",
    },
    {
        "title": "Thông tư 101/2026/TT-BGDĐT – sửa đổi chương trình phổ thông",
        "url": "https://xaydungchinhsach.chinhphu.vn/thong-tu-so-101-2026-tt-bgddt-sua-doi-bo-sung-chuong-trinh-giao-duc-pho-thong-119261207131312543.htm",
        "use": "Danh mục môn học tiểu học, quy định Ngoại ngữ 1 và kế hoạch giáo dục; hiệu lực 15/01/2027 theo thông tin của cơ quan giáo dục.",
    },
    {
        "title": "Thông tư 17/2025/TT-BGDĐT – điều chỉnh chương trình",
        "url": "https://baochinhphu.vn/sua-doi-mot-so-noi-dung-trong-chuong-trinh-giao-duc-pho-thong-102250916142130642.htm",
        "use": "Cập nhật nội dung Lịch sử và Địa lí liên quan đến vùng và đơn vị hành chính.",
    },
    {
        "title": "Bộ chuẩn phát triển trẻ em 5 tuổi và Chương trình Giáo dục mầm non",
        "url": "https://moet.gov.vn",
        "use": "Định hướng liên thông và giai đoạn chuyển tiếp từ mầm non lên lớp Một; học liệu mầm non hiện có trong mô-đun preschool riêng.",
    },
)

GRADE_IDS = tuple(item["grade"] for item in GRADES)
SUBJECT_BY_ID = {item["id"]: item for item in SUBJECTS}
UNIT_BY_ID = {item["id"]: item for item in UNITS}


def _normalize(value: str) -> str:
    text = unicodedata.normalize("NFC", str(value or "")).casefold().strip()
    text = re.sub(r"[.!?…,:;]+", " ", text)
    return re.sub(r"\\s+", " ", text).strip()


class PrimaryCurriculumEngine:
    """A deterministic curriculum map for Vietnamese primary grades 1–5."""

    version = "moc.primary-curriculum.v1"

    def profile(self) -> dict[str, Any]:
        return {
            "version": self.version,
            "grade_count": len(GRADES),
            "subject_count": len(SUBJECTS),
            "unit_count": len(UNITS),
            "grades": list(GRADE_IDS),
            "coverage": "curriculum_map_for_all_primary_grade_levels_and_required_subject_families",
            "modality": "text_only",
            "audio_perception": False,
            "physical_execution": False,
            "automatic_mastery": False,
            "automatic_grade_promotion": False,
            "diagnostic_use": False,
            "literary_evidence_lane": False,
            "copyright_policy": "original_summaries_and_examples_no_textbook_reproduction",
            "completeness_note": "Bản đồ kiến thức bao phủ các môn và mạch nội dung chính; chưa phải toàn bộ tiết dạy, bài tập, SGK hoặc mọi yêu cầu chi tiết của từng bộ sách.",
            "sources": deepcopy(list(SOURCES)),
        }

    def grades(self) -> list[dict[str, Any]]:
        return deepcopy(list(GRADES))

    def subjects(self, grade: int | None = None) -> list[dict[str, Any]]:
        if grade is not None and grade not in GRADE_IDS:
            raise ValueError("MOC_PRIMARY_GRADE_UNKNOWN")
        return deepcopy([
            subject for subject in SUBJECTS
            if grade is None or grade in subject["grades"]
        ])

    def units(self, grade: int | None = None, subject: str | None = None) -> list[dict[str, Any]]:
        if grade is not None and grade not in GRADE_IDS:
            raise ValueError("MOC_PRIMARY_GRADE_UNKNOWN")
        if subject and subject not in SUBJECT_BY_ID:
            raise ValueError("MOC_PRIMARY_SUBJECT_UNKNOWN")
        return deepcopy([
            unit for unit in UNITS
            if (grade is None or unit["grade"] == grade)
            and (not subject or unit["subject"] == subject)
        ])

    def unit(self, unit_id: str) -> dict[str, Any]:
        key = str(unit_id or "").strip()
        if key not in UNIT_BY_ID:
            raise ValueError("MOC_PRIMARY_UNIT_UNKNOWN")
        result = deepcopy(UNIT_BY_ID[key])
        result["grade_label"] = next(g["label"] for g in GRADES if g["grade"] == result["grade"])
        result["subject_name"] = SUBJECT_BY_ID[result["subject"]]["name"]
        result["check_policy"] = "exact_normalized_text_no_persistence_no_mastery_claim"
        return result

    def check(self, unit_id: str, submitted: str) -> dict[str, Any]:
        unit = self.unit(unit_id)
        answer = _normalize(submitted)
        accepted = {_normalize(item) for item in unit["accepted_answers"]}
        correct = bool(answer) and answer in accepted
        return {
            "unit_id": unit["id"],
            "correct": correct,
            "feedback": "Đúng." if correct else "Chưa khớp đáp án mẫu; hãy đọc lại phần kiến thức và thử giải thích bằng lời của mình.",
            "model_answer": unit["accepted_answers"][0],
            "explanation": unit["explanation"],
            "stored_raw_attempt": False,
            "mastery_established": False,
            "grade_advanced": False,
        }


if __name__ == "__main__":
    import argparse
    import json

    parser = argparse.ArgumentParser(description="Mộc — bản đồ chương trình tiểu học lớp 1–5")
    parser.add_argument("--profile", action="store_true")
    parser.add_argument("--grades", action="store_true")
    parser.add_argument("--subjects", action="store_true")
    parser.add_argument("--grade", type=int)
    parser.add_argument("--units", action="store_true")
    parser.add_argument("--subject")
    parser.add_argument("--unit")
    parser.add_argument("--check", nargs=2, metavar=("UNIT_ID", "ANSWER"))
    args = parser.parse_args()
    engine = PrimaryCurriculumEngine()
    if args.profile:
        print(json.dumps(engine.profile(), ensure_ascii=False, indent=2))
    if args.grades:
        print(json.dumps(engine.grades(), ensure_ascii=False, indent=2))
    if args.subjects:
        print(json.dumps(engine.subjects(args.grade), ensure_ascii=False, indent=2))
    if args.units:
        print(json.dumps(engine.units(args.grade, args.subject), ensure_ascii=False, indent=2))
    if args.unit:
        print(json.dumps(engine.unit(args.unit), ensure_ascii=False, indent=2))
    if args.check:
        print(json.dumps(engine.check(args.check[0], args.check[1]), ensure_ascii=False, indent=2))
    if not any((args.profile, args.grades, args.subjects, args.units, args.unit, args.check)):
        parser.print_help()
