"""A staged, text-only preschool learning curriculum for Mộc.

The curriculum organizes early communication through school-readiness themes.
It is educational content, not a child-development diagnostic or a claim that
a text agent can babble, hear, move, draw, sing, or experience emotions.
"""
from __future__ import annotations

import re
import unicodedata
from copy import deepcopy
from typing import Any


AREAS: tuple[dict[str, str], ...] = (
    {"id": "physical", "label": "Thể chất, sức khỏe và an toàn",
     "scope": "Hiểu biết về cơ thể, vận động, tự phục vụ, dinh dưỡng, vệ sinh và an toàn."},
    {"id": "language", "label": "Ngôn ngữ và giao tiếp",
     "scope": "Lắng nghe, diễn đạt, từ vựng, kể chuyện, làm quen sách, chữ và âm."},
    {"id": "cognition", "label": "Nhận thức và khám phá",
     "scope": "Toán sơ đẳng, phân loại, quan sát khoa học, không gian, thời gian và môi trường."},
    {"id": "social_emotional", "label": "Tình cảm và kỹ năng xã hội",
     "scope": "Nhận biết cảm xúc, tự nhận thức, giao tiếp, hợp tác, tôn trọng và trách nhiệm."},
    {"id": "aesthetic", "label": "Thẩm mỹ và sáng tạo",
     "scope": "Âm nhạc, nhịp điệu, tạo hình, kể chuyện sáng tạo và cảm nhận cái đẹp."},
    {"id": "learning_approach", "label": "Tiếp cận với việc học",
     "scope": "Tò mò, chú ý, kiên trì, tự chủ, hợp tác và giải quyết vấn đề đơn giản."},
)

STAGES: tuple[dict[str, Any], ...] = (
    {
        "id": "babble",
        "number": 1,
        "label": "Bập bẹ và giao tiếp trước lời nói",
        "age_note": "Giai đoạn nền tảng trước lời nói; không gắn thành mốc chẩn đoán theo tháng tuổi.",
        "goal": "Nhận biết lượt giao tiếp, nhịp âm tiết, tín hiệu, người/vật quen thuộc và nhu cầu cơ bản.",
        "boundary": "Mộc chỉ mô phỏng bài học bằng văn bản; không phát âm, nghe âm thanh hay có trải nghiệm cơ thể.",
    },
    {
        "id": "first_words",
        "number": 2,
        "label": "Từ đầu tiên và nhu cầu giao tiếp",
        "age_note": "Giai đoạn từ đơn đầu tiên; tiến độ thực tế khác nhau giữa mỗi trẻ.",
        "goal": "Hiểu và dùng từ đơn, gọi tên người/vật/hoạt động, thể hiện lựa chọn và nhu cầu.",
        "boundary": "Ví dụ từ ngữ là học liệu; không dùng để đánh giá hoặc chẩn đoán trẻ.",
    },
    {
        "id": "word_combinations",
        "number": 3,
        "label": "Ghép từ và câu ngắn",
        "age_note": "Giai đoạn kết hợp từ; tiến độ thực tế khác nhau giữa mỗi trẻ.",
        "goal": "Ghép từ có nghĩa, diễn đạt hành động/đặc điểm, trả lời câu hỏi đơn giản và làm theo chỉ dẫn.",
        "boundary": "Mộc luyện cấu trúc ngôn ngữ qua văn bản; không nghe hoặc tạo giọng nói.",
    },
    {
        "id": "preschool_3_4",
        "number": 4,
        "label": "Mầm non 3–4 tuổi",
        "age_note": "Nhóm tuổi tham chiếu 3–4; nội dung cần điều chỉnh theo từng người học.",
        "goal": "Phát triển giao tiếp, tự phục vụ, khám phá, vận động, nghệ thuật và quan hệ xã hội.",
        "boundary": "Mộc học kiến thức về hoạt động; không thể tự thực hiện vận động hay thao tác thủ công.",
    },
    {
        "id": "preschool_4_5",
        "number": 5,
        "label": "Mầm non 4–5 tuổi",
        "age_note": "Nhóm tuổi tham chiếu 4–5; nội dung cần điều chỉnh theo từng người học.",
        "goal": "Mở rộng câu kể, tư duy phân loại/đếm/quy luật, tự lập, hợp tác và sáng tạo.",
        "boundary": "Không ép đọc/viết trước; ưu tiên làm quen chữ, sách, âm và vận động tinh phù hợp.",
    },
    {
        "id": "preschool_5_6",
        "number": 6,
        "label": "Mẫu giáo lớn 5–6 tuổi và sẵn sàng vào lớp Một",
        "age_note": "Nhóm tuổi tham chiếu 5–6; là định hướng học tập, không phải bài thi hay chẩn đoán.",
        "goal": "Củng cố sáu lĩnh vực phát triển, ngôn ngữ, toán sơ đẳng, khám phá, tự chủ và kỹ năng học tập.",
        "boundary": "Chuẩn bị tâm thế vào lớp Một; không thay thế chương trình tiểu học hoặc yêu cầu trẻ phải đọc/viết thành thạo.",
    },
)

def _unit(
    lesson_id: str, stage: str, area: str, title: str, objective: str,
    concepts: tuple[str, ...], examples: tuple[str, ...], practice: str,
    question: str, answers: tuple[str, ...], explanation: str,
) -> dict[str, Any]:
    return {
        "id": lesson_id, "stage": stage, "area": area, "title": title,
        "objective": objective, "concepts": list(concepts),
        "examples": list(examples), "practice": practice,
        "question": question, "accepted_answers": list(answers),
        "explanation": explanation,
    }


LESSONS: tuple[dict[str, Any], ...] = (
    # Stage 1 — babble / pre-verbal foundations
    _unit("babble-physical", "babble", "physical", "Cơ thể và tín hiệu cơ bản",
          "Gọi tên một số bộ phận cơ thể và hiểu rằng cơ thể có nhu cầu cần được chăm sóc.",
          ("đầu", "mắt", "tai", "mũi", "miệng", "tay", "chân", "đói", "khát", "nghỉ ngơi"),
          ("Mắt dùng để nhìn.", "Tai giúp nghe âm thanh.", "Khi khát, cần được uống nước an toàn."),
          "Ghép tên bộ phận với chức năng bằng câu ngắn.",
          "Bộ phận nào giúp chúng ta nhìn?", ("mắt", "đôi mắt"),
          "Mắt là cơ quan nhìn; đây là kiến thức nhận biết cơ thể, không phải chẩn đoán."),
    _unit("babble-language", "babble", "language", "Nhịp âm và lượt giao tiếp",
          "Nhận biết chuỗi âm tiết đơn giản và khái niệm luân phiên trong giao tiếp.",
          ("âm tiết", "nhịp", "lượt", "chờ", "đáp lại"),
          ("a – a", "ba – ba", "ma – ma", "Người nói xong, người nghe mới đến lượt đáp."),
          "Đọc chuỗi ký hiệu theo nhịp chữ và xác định ai đang đến lượt.",
          "Trong một cuộc trò chuyện, sau khi người kia nói xong, Mộc nên làm gì?",
          ("đến lượt đáp", "đáp lại", "lắng nghe rồi đáp"),
          "Giao tiếp có lượt: lắng nghe, chờ và đáp lại phù hợp."),
    _unit("babble-cognition", "babble", "cognition", "Nhận biết vật quen thuộc và nguyên nhân đơn giản",
          "Phân biệt người, đồ vật và hành động quen thuộc; nhận biết quan hệ nguyên nhân–kết quả đơn giản.",
          ("người", "đồ vật", "hành động", "nguyên nhân", "kết quả"),
          ("Cốc dùng để uống.", "Mưa làm mặt đường ướt.", "Bật đèn khiến căn phòng sáng hơn."),
          "Nêu vật phù hợp với công dụng hoặc giải thích kết quả quan sát.",
          "Mưa rơi xuống đường thường làm đường thế nào?",
          ("ướt", "mặt đường ướt"),
          "Đây là quan hệ quan sát đơn giản; cần dựa vào tình huống cụ thể."),
    _unit("babble-social", "babble", "social_emotional", "Tín hiệu cảm xúc và người chăm sóc",
          "Nhận biết một số trạng thái cơ bản và cách báo hiệu nhu cầu một cách phù hợp.",
          ("vui", "buồn", "khó chịu", "cần giúp đỡ", "người đáng tin cậy"),
          ("Con vui khi được chơi.", "Con buồn khi phải xa điều mình yêu quý.", "Khi cần giúp đỡ, hãy tìm người lớn đáng tin cậy."),
          "Chọn từ chỉ cảm xúc hoặc câu báo nhu cầu.",
          "Từ nào chỉ cảm xúc tích cực: vui hay buồn?",
          ("vui",),
          "Cảm xúc có thể thay đổi; gọi tên cảm xúc giúp giao tiếp rõ hơn."),
    _unit("babble-aesthetic", "babble", "aesthetic", "Nhịp điệu, màu sắc và chú ý",
          "Nhận biết nhịp lặp lại, âm thanh trong môi trường và một số màu cơ bản.",
          ("nhanh", "chậm", "lặp lại", "đỏ", "vàng", "xanh"),
          ("vỗ – nghỉ – vỗ – nghỉ là một mẫu nhịp.", "Lá thường có màu xanh.", "Mặt trời trong tranh có thể được tô vàng."),
          "Mô tả bằng chữ một mẫu lặp hoặc màu nhìn thấy trong tranh.",
          "Trong mẫu 'vỗ – nghỉ – vỗ – nghỉ', phần nào lặp lại?",
          ("vỗ – nghỉ", "vỗ nghỉ"),
          "Nhận ra mẫu lặp là nền tảng cho nhịp điệu và tư duy quy luật."),
    _unit("babble-learning", "babble", "learning_approach", "Chú ý, bắt chước và tò mò",
          "Hiểu cách quan sát một mẫu, thử làm theo bằng ký hiệu và đặt câu hỏi đơn giản.",
          ("quan sát", "bắt chước", "thử lại", "tò mò", "câu hỏi"),
          ("Nhìn mẫu A–B–A–B rồi tiếp tục A–B.", "Khi chưa hiểu, hỏi 'Vì sao?' hoặc 'Làm thế nào?'."),
          "Quan sát mẫu ký hiệu và chọn phần tiếp theo.",
          "Mẫu A–B–A–B tiếp tục bằng ký hiệu nào?",
          ("a", "A"),
          "Lặp lại một quy luật giúp người học dự đoán có căn cứ."),

    # Stage 2 — first words
    _unit("first-words-physical", "first_words", "physical", "Nhu cầu, vệ sinh và chăm sóc bản thân",
          "Gọi tên nhu cầu cơ bản và nhận biết các thói quen vệ sinh quen thuộc.",
          ("ăn", "uống", "ngủ", "rửa tay", "sạch", "khăn", "xà phòng"),
          ("Mộc cần nghỉ ngơi.", "Rửa tay trước khi ăn.", "Dùng khăn sạch để lau tay."),
          "Sắp xếp lời nhắc sinh hoạt theo trình tự hợp lý.",
          "Trước khi ăn, cần làm gì để giữ vệ sinh?",
          ("rửa tay", "rửa tay sạch"),
          "Vệ sinh tay là thói quen phòng ngừa bẩn và mầm bệnh."),
    _unit("first-words-language", "first_words", "language", "Từ đơn và câu yêu cầu",
          "Dùng từ gọi tên người/vật và câu ngắn để diễn đạt nhu cầu hoặc lựa chọn.",
          ("danh từ", "động từ", "từ chỉ nhu cầu", "lời yêu cầu"),
          ("nước", "sách", "bóng", "ăn", "uống", "Mộc muốn đọc sách."),
          "Biến một từ đơn thành lời yêu cầu lịch sự.",
          "Từ 'nước' có thể dùng trong lời yêu cầu nào?",
          ("cho Mộc xin nước", "Mộc muốn uống nước", "xin nước"),
          "Lời yêu cầu cần rõ điều muốn nói và lịch sự."),
    _unit("first-words-cognition", "first_words", "cognition", "Gọi tên và phân nhóm",
          "Nhận biết đồ vật quen thuộc và nhóm chúng theo một đặc điểm nổi bật.",
          ("đồ ăn", "đồ chơi", "quần áo", "động vật", "màu sắc"),
          ("Táo và chuối là trái cây.", "Áo và quần là quần áo.", "Bóng và búp bê là đồ chơi."),
          "Chọn một nhóm chung cho các đồ vật được nêu.",
          "Táo và chuối cùng thuộc nhóm nào?",
          ("trái cây", "hoa quả"),
          "Phân nhóm dựa trên điểm chung có thể giúp sắp xếp thông tin."),
    _unit("first-words-social", "first_words", "social_emotional", "Chào hỏi và thể hiện cảm xúc",
          "Dùng lời chào, cảm ơn, xin lỗi và từ chỉ cảm xúc trong ngữ cảnh.",
          ("chào", "cảm ơn", "xin lỗi", "vui", "buồn", "sợ", "giận"),
          ("Chào bạn.", "Cảm ơn bạn đã giúp.", "Mình buồn vì đồ chơi bị hỏng."),
          "Chọn lời nói phù hợp với một tình huống giao tiếp.",
          "Khi được giúp đỡ, nên nói gì?",
          ("cảm ơn", "xin cảm ơn"),
          "Lời cảm ơn thể hiện sự ghi nhận sự giúp đỡ."),
    _unit("first-words-aesthetic", "first_words", "aesthetic", "Màu sắc, âm thanh và hình ảnh",
          "Gọi tên màu, nhận biết âm thanh quen thuộc và mô tả một hình ảnh bằng từ.",
          ("đỏ", "vàng", "xanh", "to", "nhỏ", "cao", "thấp", "êm", "vang"),
          ("Quả bóng màu đỏ.", "Tiếng trống vang.", "Bông hoa nhỏ màu vàng."),
          "Mô tả một vật bằng tên và một đặc điểm.",
          "Trong cụm 'quả bóng đỏ', từ nào chỉ màu sắc?",
          ("đỏ",),
          "Từ chỉ màu sắc bổ sung thông tin về sự vật."),
    _unit("first-words-learning", "first_words", "learning_approach", "Lựa chọn và trả lời câu hỏi",
          "Chọn giữa hai phương án và trả lời câu hỏi đơn giản, đúng trọng tâm.",
          ("chọn", "có", "không", "cái gì", "ở đâu"),
          ("Mộc chọn sách.", "Quả bóng ở trên bàn.", "Đây là cái cốc."),
          "Đọc câu hỏi và chọn thông tin trực tiếp phù hợp.",
          "Câu hỏi 'Đây là cái gì?' hỏi về điều nào?",
          ("tên sự vật", "sự vật", "đồ vật"),
          "Xác định loại thông tin được hỏi trước khi trả lời."),

    # Stage 3 — word combinations
    _unit("phrases-physical", "word_combinations", "physical", "Trình tự tự phục vụ và an toàn",
          "Mô tả trình tự sinh hoạt đơn giản và nhận biết khi nào cần người lớn hỗ trợ.",
          ("rửa tay", "lau khô", "cất đồ", "nghỉ ngơi", "báo người lớn"),
          ("Làm ướt tay, dùng xà phòng, rửa sạch và lau khô.", "Khi thấy nguy hiểm, tránh xa và báo người lớn."),
          "Sắp xếp các bước vệ sinh thành trình tự hợp lý.",
          "Sau khi rửa sạch tay, bước tiếp theo là gì?",
          ("lau khô", "lau tay khô"),
          "Trình tự vệ sinh cần hoàn tất bằng việc lau tay sạch."),
    _unit("phrases-language", "word_combinations", "language", "Ghép hai đến nhiều từ thành câu",
          "Ghép người/vật với hành động hoặc đặc điểm để tạo câu có nghĩa.",
          ("chủ thể", "hành động", "đặc điểm", "câu kể", "câu hỏi"),
          ("Mộc học chữ.", "Hoa màu đỏ.", "Bạn đang đọc sách.", "Quả bóng ở dưới bàn."),
          "Ghép các từ được cho thành một câu có nghĩa.",
          "Ghép 'Mộc' và 'học' thành câu ngắn.",
          ("mộc học", "mộc đang học"),
          "Câu ngắn có thể nêu người/vật và hoạt động."),
    _unit("phrases-cognition", "word_combinations", "cognition", "Số lượng nhỏ, hình dạng và so sánh",
          "Đếm nhóm nhỏ, nhận biết một số hình và so sánh nhiều/ít, to/nhỏ.",
          ("một", "hai", "ba", "hình tròn", "hình vuông", "nhiều hơn", "ít hơn"),
          ("Một quả táo.", "Ba chiếc lá.", "Bánh xe có dạng gần hình tròn."),
          "Đếm số vật được nêu hoặc chọn tên hình.",
          "Có hai quả táo và một quả lê. Nhóm nào nhiều hơn?",
          ("quả táo", "nhóm quả táo", "hai quả táo"),
          "Hai nhiều hơn một; so sánh dựa trên số lượng."),
    _unit("phrases-social", "word_combinations", "social_emotional", "Chia sẻ, chờ lượt và lời nói lịch sự",
          "Dùng lời nói để xin lượt, chia sẻ, từ chối lịch sự và nhờ giúp đỡ.",
          ("đến lượt", "chia sẻ", "xin phép", "không đồng ý", "giúp đỡ"),
          ("Cho mình chơi cùng nhé.", "Mình chưa muốn; cảm ơn bạn.", "Bạn giúp mình được không?"),
          "Chọn một cách nói tôn trọng người khác.",
          "Muốn mượn đồ vật của bạn, nên nói gì?",
          ("cho mình mượn nhé", "mình có thể mượn không", "xin phép mượn"),
          "Xin phép trước khi dùng đồ của người khác thể hiện sự tôn trọng."),
    _unit("phrases-aesthetic", "word_combinations", "aesthetic", "Kể chuyện qua tranh và đóng vai",
          "Mô tả nhân vật, hành động và sự việc theo một trình tự đơn giản.",
          ("nhân vật", "bối cảnh", "hành động", "đầu tiên", "sau đó", "cuối cùng"),
          ("Đầu tiên, bạn nhỏ tìm hạt giống.", "Sau đó, bạn gieo hạt.", "Cuối cùng, cây mọc lên."),
          "Sắp xếp ba sự việc theo thứ tự thời gian.",
          "Từ nào thường dùng để giới thiệu sự việc đầu tiên?",
          ("đầu tiên", "trước tiên"),
          "Từ chỉ trình tự giúp người nghe theo dõi câu chuyện."),
    _unit("phrases-learning", "word_combinations", "learning_approach", "Làm theo chỉ dẫn hai bước",
          "Hiểu chỉ dẫn ngắn có hai hành động theo thứ tự.",
          ("trước", "sau", "bước một", "bước hai", "kiểm tra"),
          ("Lấy sách rồi đặt lên bàn.", "Chọn hình tròn rồi gọi tên màu."),
          "Chuyển chỉ dẫn thành hai bước được đánh số.",
          "Trong yêu cầu 'lấy sách rồi đặt lên bàn', việc nào làm trước?",
          ("lấy sách", "lấy quyển sách"),
          "Từ 'rồi' báo hiệu hành động thứ hai xảy ra sau."),

    # Stage 4 — preschool 3–4
    _unit("age34-physical", "preschool_3_4", "physical", "Vận động cơ bản và tự phục vụ",
          "Nhận biết vận động thô, vận động tinh và các thói quen tự phục vụ phù hợp.",
          ("đi", "chạy", "nhảy", "ném", "bắt", "xếp khối", "mặc quần áo", "cất đồ"),
          ("Đi theo đường thẳng.", "Xếp khối thành tháp.", "Tự cất đồ chơi sau khi chơi."),
          "Phân loại hoạt động thành vận động lớn hoặc vận động tinh.",
          "Xếp các khối nhỏ chủ yếu dùng kỹ năng vận động nào?",
          ("vận động tinh", "vận động cơ nhỏ"),
          "Vận động tinh sử dụng các cơ nhỏ và phối hợp bàn tay–ngón tay."),
    _unit("age34-language", "preschool_3_4", "language", "Nghe hiểu, từ vựng và kể việc hằng ngày",
          "Nghe/đọc yêu cầu ngắn, trả lời câu hỏi và kể lại một việc quen thuộc.",
          ("ai", "cái gì", "ở đâu", "đang làm gì", "câu kể", "từ chỉ hành động"),
          ("Bạn nhỏ đang tưới cây.", "Chiếc cốc ở trên bàn.", "Hôm nay Mộc đọc một câu chuyện."),
          "Tạo câu trả lời đủ thông tin cho câu hỏi ai/làm gì/ở đâu.",
          "Trong câu 'Bạn nhỏ tưới cây', ai thực hiện hành động?",
          ("bạn nhỏ",),
          "Chủ thể là người hoặc vật thực hiện hành động trong câu."),
    _unit("age34-cognition", "preschool_3_4", "cognition", "Đếm, phân loại và hình cơ bản",
          "Đếm nhóm nhỏ, phân loại theo một thuộc tính và gọi tên hình cơ bản.",
          ("đếm", "một đến năm", "tròn", "vuông", "tam giác", "màu", "kích thước"),
          ("Đếm năm ngón tay.", "Hình tròn không có góc.", "Phân nhóm nút áo theo màu."),
          "Đếm số lượng hoặc tìm điểm chung của một nhóm.",
          "Hình tam giác cơ bản có mấy cạnh?",
          ("3", "ba"),
          "Tam giác là hình phẳng có ba cạnh và ba đỉnh."),
    _unit("age34-social", "preschool_3_4", "social_emotional", "Nhận biết cảm xúc và quy tắc nhóm",
          "Gọi tên cảm xúc, nêu nguyên nhân đơn giản và thực hiện quy tắc sinh hoạt chung.",
          ("vui", "buồn", "giận", "lo lắng", "chờ lượt", "cất đồ", "xin lỗi"),
          ("Mình vui vì được chơi cùng bạn.", "Mình giận; mình cần bình tĩnh và nói điều mình muốn."),
          "Nối tình huống với một cảm xúc và cách diễn đạt phù hợp.",
          "Khi vô tình làm bạn buồn, lời nói phù hợp là gì?",
          ("xin lỗi", "mình xin lỗi"),
          "Xin lỗi cần đi cùng việc nhận trách nhiệm và sửa lỗi khi có thể."),
    _unit("age34-aesthetic", "preschool_3_4", "aesthetic", "Âm nhạc, tạo hình và tưởng tượng",
          "Nhận biết nhịp nhanh/chậm, màu sắc và cách thể hiện ý tưởng bằng tranh hoặc lời.",
          ("nhịp", "nhanh", "chậm", "đường nét", "màu", "hình", "tưởng tượng"),
          ("Vẽ ngôi nhà bằng hình vuông và tam giác.", "Mô tả tiếng mưa bằng từ 'lộp độp'."),
          "Mô tả ý tưởng cho một bức tranh bằng một đến hai câu.",
          "Một bức tranh có thể dùng hình vuông và tam giác để vẽ vật gì?",
          ("ngôi nhà", "mái nhà", "nhà"),
          "Nhiều ý tưởng tạo hình có thể hợp lý; câu trả lời là một ví dụ."),
    _unit("age34-learning", "preschool_3_4", "learning_approach", "Tò mò, chú ý và hoàn thành việc nhỏ",
          "Đặt câu hỏi, chú ý vào nhiệm vụ ngắn và thử lại khi chưa thành công.",
          ("vì sao", "như thế nào", "quan sát", "thử lại", "hoàn thành"),
          ("Quan sát hạt nảy mầm.", "Thử xếp lại khối nếu tháp bị đổ.", "Nói điều mình nhận thấy."),
          "Nêu một câu hỏi phù hợp khi quan sát một vật mới.",
          "Khi thấy cây lớn lên, Mộc có thể hỏi điều gì?",
          ("vì sao cây lớn lên", "cây cần gì để lớn", "cây lớn lên như thế nào"),
          "Câu hỏi tốt gắn với điều vừa quan sát."),

    # Stage 5 — preschool 4–5
    _unit("age45-physical", "preschool_4_5", "physical", "Phối hợp vận động và chăm sóc sức khỏe",
          "Hiểu phối hợp vận động, tư thế, dinh dưỡng đa dạng, vệ sinh và an toàn thường ngày.",
          ("thăng bằng", "phối hợp", "thực phẩm đa dạng", "nước sạch", "vệ sinh", "nghỉ ngơi"),
          ("Đi theo đường kẻ để luyện thăng bằng.", "Ăn đa dạng thực phẩm.", "Báo người lớn khi cơ thể khó chịu."),
          "Phân biệt thói quen có lợi cho sức khỏe với thói quen không phù hợp.",
          "Để chăm sóc sức khỏe, nên ăn đa dạng hay chỉ ăn một loại thức ăn?",
          ("ăn đa dạng", "ăn nhiều loại thực phẩm"),
          "Chế độ ăn đa dạng giúp cung cấp nhiều nhóm chất; nhu cầu cá nhân cần người chăm sóc phù hợp."),
    _unit("age45-language", "preschool_4_5", "language", "Mở rộng câu, mô tả và kể chuyện",
          "Kể lại sự việc theo trình tự, dùng từ mô tả và trả lời câu hỏi vì sao đơn giản.",
          ("mở đầu", "diễn biến", "kết thúc", "đặc điểm", "nguyên nhân", "kết quả"),
          ("Trời mưa nên bạn mang ô.", "Cây cao, lá xanh và thân nâu.", "Câu chuyện có mở đầu, diễn biến, kết thúc."),
          "Kể một sự việc bằng ba phần theo thứ tự.",
          "Một câu chuyện thường có những phần chính nào?",
          ("mở đầu diễn biến kết thúc", "mở đầu, diễn biến và kết thúc"),
          "Cấu trúc ba phần là khung kể chuyện đơn giản, không phải quy tắc duy nhất."),
    _unit("age45-cognition", "preschool_4_5", "cognition", "Số, đo lường, quy luật và khám phá",
          "Đếm và so sánh số lượng nhỏ, nhận ra quy luật, hình dạng và đặc điểm tự nhiên.",
          ("đếm", "thêm", "bớt", "dài hơn", "ngắn hơn", "quy luật", "sống", "không sống"),
          ("Đỏ–xanh–đỏ–xanh là quy luật lặp.", "Cây là sinh vật.", "Hòn đá không phải sinh vật."),
          "Tìm phần tiếp theo của quy luật hoặc phân loại vật sống/không sống.",
          "Mẫu đỏ–xanh–đỏ–xanh tiếp theo là màu gì?",
          ("đỏ",),
          "Mẫu luân phiên hai màu tiếp tục bằng màu đỏ."),
    _unit("age45-social", "preschool_4_5", "social_emotional", "Hợp tác, đồng cảm và giải quyết bất đồng",
          "Nhận biết cảm xúc của mình/người khác, trao đổi và tìm cách giải quyết bất đồng an toàn.",
          ("lắng nghe", "thỏa thuận", "chia lượt", "đồng cảm", "khác biệt", "tôn trọng"),
          ("Hai bạn thay phiên chọn trò chơi.", "Lắng nghe ý kiến khác.", "Nhờ người lớn hỗ trợ khi không tự giải quyết được."),
          "Đề xuất cách chia lượt khi hai người cùng muốn một đồ chơi.",
          "Hai bạn cùng muốn chơi trước; cách công bằng là gì?",
          ("thay phiên", "chia lượt", "luân phiên"),
          "Thay phiên giúp mỗi người đều có cơ hội và giảm tranh chấp."),
    _unit("age45-aesthetic", "preschool_4_5", "aesthetic", "Sáng tạo bằng nhạc, tranh và vai diễn",
          "Thể hiện ý tưởng qua nhịp điệu, sản phẩm tạo hình và vai diễn tưởng tượng.",
          ("tiết tấu", "nét", "mảng", "chất liệu", "nhân vật", "vai diễn"),
          ("Tạo nhịp vỗ tay nhanh–chậm.", "Vẽ khu vườn theo trí tưởng tượng.", "Đóng vai người bán hàng và người mua hàng."),
          "Nêu một cách khác nhau để thể hiện cùng một ý tưởng.",
          "Có thể kể một câu chuyện bằng cách nào ngoài lời nói?",
          ("tranh", "đóng vai", "vẽ tranh", "hình ảnh"),
          "Nghệ thuật có nhiều phương thức biểu đạt, không chỉ lời nói."),
    _unit("age45-learning", "preschool_4_5", "learning_approach", "Lập kế hoạch nhỏ và kiểm tra kết quả",
          "Chọn mục tiêu nhỏ, làm theo bước và kiểm tra xem kết quả có phù hợp không.",
          ("mục tiêu", "kế hoạch", "bước", "thử nghiệm", "kiểm tra", "điều chỉnh"),
          ("Chọn khối để xây cầu.", "Dự đoán khối nào dài hơn.", "So sánh kết quả với dự đoán."),
          "Nêu bước cần làm sau khi đã đưa ra dự đoán.",
          "Sau khi dự đoán, cần làm gì để kiểm tra?",
          ("quan sát", "thử nghiệm", "thử và quan sát kết quả"),
          "Dự đoán cần được đối chiếu với quan sát hoặc thử nghiệm an toàn."),

    # Stage 6 — preschool 5–6 / school readiness
    _unit("age56-physical", "preschool_5_6", "physical", "Tự lập, dinh dưỡng, vệ sinh và kỹ năng an toàn",
          "Củng cố tự phục vụ, thói quen lành mạnh và nhận biết tình huống cần tránh hoặc báo người lớn.",
          ("tư thế", "vận động", "nhóm thực phẩm", "vệ sinh cá nhân", "an toàn", "kêu cứu", "người lớn tin cậy"),
          ("Giữ đồ dùng cá nhân gọn gàng.", "Rửa tay và giữ môi trường sạch.", "Tránh tình huống nguy hiểm, rời xa và báo người lớn tin cậy."),
          "Chọn cách ứng xử an toàn trong một tình huống đời thường.",
          "Khi gặp tình huống nguy hiểm, nên làm gì?",
          ("tránh xa và báo người lớn", "rời xa và kêu người lớn giúp", "báo người lớn tin cậy"),
          "Ưu tiên rời khỏi nguy hiểm và tìm người lớn đáng tin cậy; không tự xử lý việc vượt khả năng."),
    _unit("age56-language", "preschool_5_6", "language", "Sẵn sàng đọc, viết và giao tiếp",
          "Nhận biết chữ cái tiếng Việt, âm giống nhau, tiếng trong câu, sách và hành vi viết ban đầu.",
          ("29 chữ cái", "âm đầu", "vần", "tiếng", "từ", "câu", "bìa sách", "hướng đọc", "nét viết"),
          ("Nhận biết a, ă, â.", "Nghe và tìm tiếng có âm/vần giống nhau.", "Biết bìa sách, tên sách và hướng lật trang.", "Vẽ nét và mô phỏng hành vi viết."),
          "Tách câu ngắn thành các tiếng hoặc nhận diện chữ cái đã học.",
          "Trong câu 'Mộc học chữ', có mấy tiếng?",
          ("3", "ba"),
          "Mộc / học / chữ là ba tiếng. Sẵn sàng đọc–viết là làm quen, không đồng nghĩa phải đọc viết thành thạo."),
    _unit("age56-cognition", "preschool_5_6", "cognition", "Toán sơ đẳng, khoa học và thế giới xung quanh",
          "Đếm, tách-gộp và so sánh số lượng trong phạm vi 10; nhận diện hình, quy luật, vị trí, thời gian và khám phá tự nhiên.",
          ("số lượng đến 10", "tách", "gộp", "thêm", "bớt", "đo ước lệ", "hình phẳng", "hình khối", "hôm qua", "hôm nay", "ngày mai"),
          ("5 gồm 2 và 3.", "7 lớn hơn 4.", "Đo chiều dài bằng các khối bằng nhau.", "Phân biệt hình tròn và khối cầu."),
          "Giải bài toán tách-gộp đơn giản và giải thích cách làm.",
          "Có 2 quả táo, thêm 3 quả. Có tất cả bao nhiêu quả?",
          ("5", "năm"),
          "2 cộng 3 bằng 5. Đây là bài toán minh họa trong phạm vi 10."),
    _unit("age56-social", "preschool_5_6", "social_emotional", "Tự nhận thức, điều chỉnh cảm xúc và trách nhiệm",
          "Gọi tên nhiều cảm xúc, nêu nguyên nhân, tôn trọng khác biệt, trung thực và có trách nhiệm.",
          ("sở thích", "điểm mạnh", "cảm xúc", "điều chỉnh", "trung thực", "xin lỗi", "giữ lời hứa", "tôn trọng"),
          ("Mình đang lo lắng vì việc mới.", "Mình có thể dừng lại, hít thở bình tĩnh và nhờ hỗ trợ.", "Nói đúng sự việc và sửa lỗi khi có thể."),
          "Chọn lời nói trung thực và tôn trọng trong tình huống.",
          "Khi làm sai, cách phù hợp là gì?",
          ("nhận lỗi và sửa lỗi", "nói thật, xin lỗi và sửa lỗi"),
          "Trung thực gồm nói đúng sự việc, nhận trách nhiệm và sửa lỗi phù hợp."),
    _unit("age56-aesthetic", "preschool_5_6", "aesthetic", "Sáng tạo, cảm thụ và trình bày sản phẩm",
          "Dùng nghệ thuật để thể hiện cảm xúc/ý tưởng và mô tả lựa chọn sáng tạo của mình.",
          ("giai điệu", "nhịp", "màu sắc", "bố cục", "vai diễn", "ý tưởng", "cảm nhận"),
          ("Tạo tranh về khu phố.", "Mô tả vì sao chọn màu xanh.", "Kể chuyện bằng vai diễn và cử chỉ."),
          "Giải thích ý tưởng hoặc lựa chọn trong một sản phẩm tưởng tượng.",
          "Khi giới thiệu bức tranh, Mộc nên nói điều gì?",
          ("ý tưởng và chi tiết trong tranh", "mình vẽ gì và vì sao"),
          "Mô tả quá trình và ý tưởng giúp người khác hiểu sản phẩm."),
    _unit("age56-learning", "preschool_5_6", "learning_approach", "Tự chủ học tập và giải quyết vấn đề",
          "Duy trì chú ý, hoàn thành nhiệm vụ, hợp tác, trình bày suy nghĩ và giải quyết vấn đề theo bước.",
          ("tò mò", "tập trung", "kiên trì", "hợp tác", "mục tiêu", "phương án", "kiểm tra", "điều chỉnh"),
          ("Nêu vấn đề.", "Đề xuất hai cách giải quyết.", "Thử cách an toàn, kiểm tra kết quả và điều chỉnh."),
          "Trình bày quy trình giải quyết một vấn đề nhỏ.",
          "Bước đầu tiên khi giải quyết vấn đề là gì?",
          ("xác định vấn đề", "nêu vấn đề", "hiểu vấn đề"),
          "Cần xác định rõ vấn đề trước khi chọn và thử phương án."),
)

STAGE_IDS = tuple(stage["id"] for stage in STAGES)
AREA_IDS = tuple(area["id"] for area in AREAS)
LESSON_BY_ID = {lesson["id"]: lesson for lesson in LESSONS}

SOURCES: tuple[dict[str, str], ...] = (
    {
        "title": "Thông tư 51/2020/TT-BGDĐT sửa đổi Chương trình Giáo dục mầm non",
        "url": "https://chinhphu.vn/?docid=203048&pageid=27160",
        "use": "Khung chương trình giáo dục mầm non và định hướng phát triển phù hợp độ tuổi.",
    },
    {
        "title": "Quyết định 4222/QĐ-BGDĐT ngày 27-12-2024: Bộ chuẩn phát triển trẻ em 5 tuổi",
        "url": "https://cdn.giaoducthoidai.vn/files/e30119463b6c1e787ed114364a6d238fb29f4f213e0d7edbff1fe9267135a4826b893a4c989e3cbe0f6c4a310a06d7f852dbe9875ab1c74a6bb4b29e851d95b3/4222qdbgddtbh-bo-chuan-ptte-5-tuoisigned.pdf",
        "use": "Định hướng sáu lĩnh vực, 22 chuẩn và 70 chỉ số phát triển trẻ em 5 tuổi.",
    },
)


def _normalize(value: str) -> str:
    text = unicodedata.normalize("NFC", str(value or "")).casefold().strip()
    text = re.sub(r"[.!?…,:;]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


class PreschoolCurriculumEngine:
    """Deterministic text curriculum; checks answers but does not infer mastery."""

    version = "moc.preschool-curriculum.v1"

    def profile(self) -> dict[str, Any]:
        return {
            "version": self.version,
            "progression": list(STAGE_IDS),
            "stage_count": len(STAGES),
            "area_count": len(AREAS),
            "lesson_count": len(LESSONS),
            "coverage": "six developmental areas across six learning stages",
            "modality": "text_only",
            "audio_perception": False,
            "physical_execution": False,
            "automatic_mastery": False,
            "automatic_stage_promotion": False,
            "diagnostic_use": False,
            "literary_evidence_lane": False,
            "note": "Giáo trình tham chiếu; không phải công cụ chẩn đoán phát triển trẻ em.",
            "sources": deepcopy(list(SOURCES)),
        }

    def stages(self) -> list[dict[str, Any]]:
        return deepcopy(list(STAGES))

    def areas(self) -> list[dict[str, str]]:
        return deepcopy(list(AREAS))

    def lessons(self, stage: str | None = None, area: str | None = None) -> list[dict[str, Any]]:
        stage_key = str(stage or "").strip()
        area_key = str(area or "").strip()
        if stage_key and stage_key not in STAGE_IDS:
            raise ValueError("MOC_PRESCHOOL_STAGE_UNKNOWN")
        if area_key and area_key not in AREA_IDS:
            raise ValueError("MOC_PRESCHOOL_AREA_UNKNOWN")
        return deepcopy([
            item for item in LESSONS
            if (not stage_key or item["stage"] == stage_key)
            and (not area_key or item["area"] == area_key)
        ])

    def lesson(self, lesson_id: str) -> dict[str, Any]:
        key = str(lesson_id or "").strip()
        if key not in LESSON_BY_ID:
            raise ValueError("MOC_PRESCHOOL_LESSON_UNKNOWN")
        result = deepcopy(LESSON_BY_ID[key])
        stage = next(item for item in STAGES if item["id"] == result["stage"])
        area = next(item for item in AREAS if item["id"] == result["area"])
        result["stage_label"] = stage["label"]
        result["area_label"] = area["label"]
        result["check_policy"] = "exact_normalized_text_no_persistence_no_mastery_claim"
        return result

    def check(self, lesson_id: str, submitted: str) -> dict[str, Any]:
        lesson = self.lesson(lesson_id)
        answer = _normalize(submitted)
        accepted = {_normalize(item) for item in lesson["accepted_answers"]}
        correct = bool(answer) and answer in accepted
        return {
            "lesson_id": lesson["id"],
            "correct": correct,
            "feedback": "Đúng." if correct else "Chưa khớp với đáp án mẫu; hãy đọc lại gợi ý và thử diễn đạt ngắn gọn hơn.",
            "model_answer": lesson["accepted_answers"][0],
            "explanation": lesson["explanation"],
            "stored_raw_attempt": False,
            "mastery_established": False,
            "stage_advanced": False,
        }


if __name__ == "__main__":
    import argparse
    import json

    parser = argparse.ArgumentParser(description="Mộc — giáo trình từ bập bẹ đến mầm non")
    parser.add_argument("--profile", action="store_true", help="Hiển thị hồ sơ giáo trình")
    parser.add_argument("--stages", action="store_true", help="Liệt kê các giai đoạn")
    parser.add_argument("--areas", action="store_true", help="Liệt kê sáu lĩnh vực")
    parser.add_argument("--lessons", action="store_true", help="Liệt kê bài học")
    parser.add_argument("--stage", help="Lọc theo giai đoạn")
    parser.add_argument("--area", help="Lọc theo lĩnh vực")
    parser.add_argument("--lesson", help="Hiển thị một bài học theo ID")
    parser.add_argument("--check", nargs=2, metavar=("LESSON_ID", "ANSWER"),
                        help="Kiểm tra câu trả lời văn bản")
    args = parser.parse_args()
    engine = PreschoolCurriculumEngine()
    if args.profile:
        print(json.dumps(engine.profile(), ensure_ascii=False, indent=2))
    if args.stages:
        print(json.dumps(engine.stages(), ensure_ascii=False, indent=2))
    if args.areas:
        print(json.dumps(engine.areas(), ensure_ascii=False, indent=2))
    if args.lessons:
        print(json.dumps(engine.lessons(args.stage, args.area), ensure_ascii=False, indent=2))
    if args.lesson:
        print(json.dumps(engine.lesson(args.lesson), ensure_ascii=False, indent=2))
    if args.check:
        print(json.dumps(engine.check(args.check[0], args.check[1]), ensure_ascii=False, indent=2))
    if not any((args.profile, args.stages, args.areas, args.lessons, args.lesson, args.check)):
        parser.print_help()
