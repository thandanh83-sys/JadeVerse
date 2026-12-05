/**
 * ==========================================================
 * NGỌC THANH - SMART INPUT PARSER (BỘ GIẢI MÃ OMNIBOX)
 * Vị trí: js/ai/smart-input-parser.js
 * Version: 2.3.0 (Author-Work Routing & Safe Fallback)
 * ==========================================================
 * TRIẾT LÝ THIẾT KẾ:
 * 1. Phân luồng thông minh (Omnibox Routing):
 *    - Nếu hỏi "ai viết truyện kiều" -> Factoid (Trả lời ngắn, gọi thẳng Agent).
 *    - Nếu hỏi "phân tích truyện kiều" -> Deep Query (Gọi Pipeline đa chiều).
 *    - Nếu gõ "truyện kiều" -> Search (Tìm danh sách tác phẩm).
 * 2. Bóc tách từ khóa cốt lõi (coreKeyword): Tự động loại bỏ các từ thừa
 *    (ai viết, tác giả của, tóm tắt, giúp tôi...) để tìm kiếm chính xác.
 * 3. Nhận diện Cảm xúc (Mood) và Ý định (Intent) để phục vụ AI.
 * ==========================================================
 */

// [FIX] Đảm bảo import đúng đường dẫn lùi 1 cấp ra js/utils.js
import { normalizeRouteText } from '../utils.js';

// =====================================================================
// I. TỪ ĐIỂN NGỮ NGHĨA (SEMANTIC DICTIONARY)
// Lưu ý: Tất cả các từ khóa ở đây đều phải viết KHÔNG DẤU (vì normText đã bỏ dấu)
// =====================================================================
const SEMANTIC_DICTIONARY = {
  // 1. Từ điển cảm xúc (Mood)
  moods: {
    'buon': ['buon', 'sau', 'co don', 'nho', 'khoc', 'bi thuong', 'hoai niem', 'tam trang'],
    'hao-hung': ['hao hung', 'manh me', 'kieu hanh', 'chien dau', 'yeu nuoc', 'bi trang'],
    'vui': ['vui', 'tuoi sang', 'yeu doi', 'hai huoc', 'trao phung', 'cham biem'],
    'tinh-yeu': ['yeu', 'tinh', 'lang man', 'tuong tu', 'hen the', 'chia ly']
  },
  
  // 2. Từ điển ý định (Intent)
  intents: {
    // Truy vấn metadata tác giả phải đi vào nhánh factoid, không chạy pipeline phân tích.
    'find-authors-by-nationality': [
      'tac gia viet nam', 'nha van viet nam', 'nha tho viet nam',
      'tac gia theo quoc tich', 'nha van nga', 'nha van phap', 'tac gia quoc tich'
    ],
    'find-authors-by-style': [
      'tac gia theo phong cach', 'tac gia phong cach',
      'nha van phong cach', 'nha tho phong cach'
    ],
    // Truy vấn quan hệ tác giả -> tác phẩm phải được xử lý xác định, không chạy pipeline phân tích.
    'list-author-works': [
      'co nhung tac pham gi', 'co nhung tac pham nao',
      'cac tac pham cua', 'nhung tac pham cua', 'tac pham cua',
      'liet ke tac pham', 'tac pham nao cua',
      'sang tac nhung tac pham nao', 'viet nhung tac pham nao',
      'viet nhung tac pham gi', 'sang tac nhung gi', 'viet nhung gi'
    ],
    // Factoid: Trả lời ngắn gọn, chính xác (KHÔNG chạy Pipeline)
    'factoid': [
      'ai viet', 'tac gia cua', 'cua ai', 'la ai', 'tom tat', 'noi dung chinh', 
      'bao nhieu cau', 'nam nao', 'thoi nao', 'the loai gi'
    ],
    // Deep Query: Kích hoạt Hội đồng chuyên gia (Pipeline)
    'compare': ['so sanh', 'khac gi', 'giong gi', 'dat canh', 'doi chieu', 'diem giong va khac', 'dat canh nhau', 'tuong dong', 'khac biet'],
    'analyze': ['phan tich', 'cam nhan', 'binh giang', 'y nghia', 'nghe thuat', 'danh gia', 'binh luan', 'mo bai', 'lam ro', 'phan biet', 'chung minh', 'ket luan', 'vi sao', 'tai sao'],
    'recommend': ['goi y', 'tim giup', 'co bai nao', 'doc gi', 'tac pham nao', 'tuong tu', 'gioi thieu'],
    'fortune': ['gieo que', 'ngau nhien', 'chon giup', 'tam su', 'met moi', 'chan', 'boi']
  }
};

export const SmartInputParser = {
  /**
   * Hàm phân tích chuỗi đầu vào.
   * @param {string} rawInput - Chuỗi người dùng gõ.
   * @returns {Object} Kết quả phân tích: { raw, normalized, coreKeyword, intent, mood, isDeepQuery, isFactoid }
   */
  parse(rawInput) {
    const cleanText = String(rawInput ?? '').trim().slice(0, 5000);
    if (!cleanText) {
      return { 
        raw: '', normalized: '', coreKeyword: '', 
        intent: 'search', mood: null, isDeepQuery: false, isFactoid: false 
      };
    }

    // 1. Chuẩn hóa văn bản (Xóa dấu, lowercase)
    const normText = normalizeRouteText(cleanText);

    // -----------------------------------------------------------------
    // 2. NHẬN DIỆN Ý ĐỊNH (INTENT)
    // -----------------------------------------------------------------
    let detectedIntent = 'search'; // Mặc định là tìm kiếm
    
    for (const [intent, keywords] of Object.entries(SEMANTIC_DICTIONARY.intents)) {
      // Sử dụng normalizeRouteText cho keyword để đảm bảo so khớp chính xác
      if (keywords.some(kw => normText.includes(normalizeRouteText(kw)))) {
        detectedIntent = intent;
        break; // Ưu tiên từ khóa xuất hiện trước trong từ điển
      }
    }

    // Không suy diễn ý định chỉ từ độ dài câu hoặc dấu hỏi.
    // Câu chưa phân loại phải ở chế độ search để tránh biến truy vấn dữ kiện thành phân tích tác phẩm.

    // -----------------------------------------------------------------
    // 3. NHẬN DIỆN CẢM XÚC ẨN (MOOD)
    // -----------------------------------------------------------------
    let detectedMood = null;
    for (const [moodKey, synonyms] of Object.entries(SEMANTIC_DICTIONARY.moods)) {
      if (synonyms.some(syn => normText.includes(syn))) {
        detectedMood = moodKey;
        break;
      }
    }

    // -----------------------------------------------------------------
    // 4. BÓC TÁCH TỪ KHÓA CỐT LÕI (CORE KEYWORD)
    // -----------------------------------------------------------------
    // Loại bỏ các từ đệm, từ hỏi để tìm kiếm chính xác hơn.
    // Danh sách này đã được viết KHÔNG DẤU để khớp với normText.
    const stopWords = [
      'co nhung tac pham gi', 'co nhung tac pham nao',
      'liet ke tac pham cua', 'liet ke tac pham',
      'cac tac pham cua', 'nhung tac pham cua', 'tac pham nao cua', 'tac pham cua',
      'sang tac nhung tac pham nao', 'viet nhung tac pham nao',
      'viet nhung tac pham gi', 'sang tac nhung gi', 'viet nhung gi',
      'xin cho biet', 'cho biet', 'cho toi biet', 'tac gia cua', 'liet ke cac tac pham',
      'phan tich', 'so sanh', 'ke ten', 'cam nhan', 'tim giup', 'co bai nao', 've', 'tac pham cua',
      'cac tac pham cua', 'nhung tac pham cua', 'tac pham nao cua', 'tac pham',
      'goi y', 'hay', 'cho toi', 'ai viet', 'cua ai',
      'tom tat', 'noi dung chinh', 'la gi', 'la ai', 'giup toi', 'hay la', 'biet', 'da', 'xin', 'cua',
      'nhu the nao', 'the nao', 'ra sao', 'tai sao', 'vi sao'
    ];
    
    let coreKeyword = normText;
    stopWords.forEach(sw => {
      // Sử dụng regex \b để đảm bảo chỉ xóa nguyên từ, không xóa nhầm chữ con
      const regex = new RegExp(`\\b${sw}\\b`, 'g');
      coreKeyword = coreKeyword.replace(regex, '').trim();
    });

    // Dọn dẹp khoảng trắng thừa
    coreKeyword = coreKeyword.replace(/\s+/g, ' ').trim();

    // Nếu sau khi lọc mà không còn gì (VD: người dùng chỉ gõ "phân tích"),
    // trả về nguyên bản normText để Agent tự xử lý.
    if (!coreKeyword) coreKeyword = normText;

    let facetQuery = coreKeyword;
    if (detectedIntent === 'find-authors-by-nationality') {
      facetQuery = normText.replace(/^(?:cac\\s+)?(?:tac gia|nha van|nha tho)(?:\\s+theo)?(?:\\s+quoc tich|\\s+nuoc)?\\s*/, '').trim();
    } else if (detectedIntent === 'find-authors-by-style') {
      facetQuery = normText.replace(/^(?:cac\\s+)?(?:tac gia|nha van|nha tho)(?:\\s+co)?(?:\\s+theo)?(?:\\s+phong cach)?\\s*/, '').replace(/^phong cach\\s*/, '').trim();
    }

    // -----------------------------------------------------------------
    // 5. XÁC ĐỊNH LOẠI TRUY VẤN VÀ TRẢ VỀ
    // -----------------------------------------------------------------
    return {
      raw: cleanText,                     // Chuỗi gốc (VD: "Phân tích Tây Tiến")
      normalized: normText,               // Chuỗi đã bỏ dấu (VD: "phan tich tay tien")
      coreKeyword: coreKeyword,           // Từ khóa chính để tra cứu (VD: "tay tien")
      facetQuery: facetQuery,             // Giá trị metadata sau khi bỏ cụm từ hỏi
      intent: detectedIntent,             // 'search' | 'factoid' | 'analyze' | 'compare' | 'recommend' | 'fortune'
      mood: detectedMood,                 // 'buon' | 'hao-hung' | 'vui' | 'tinh-yeu' | null
      
      // Các cờ (flags) tiện ích cho MasterAI
      isDeepQuery: ['analyze', 'compare', 'recommend'].includes(detectedIntent),
      isFactoid: ['factoid', 'list-author-works', 'find-authors-by-nationality', 'find-authors-by-style'].includes(detectedIntent)
    };
  }
};
