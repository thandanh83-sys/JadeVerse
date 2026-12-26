/**
 * ==========================================================
 * NGỌC THANH - SMART INPUT PARSER (BỘ GIẢI MÃ OMNIBOX)
 * Vị trí: js/ai/smart-input-parser.js
 * Version: 0.0.0 (Author Metadata Facet Routing)
 * ==========================================================
 * TRIẾT LÝ THIẾT KẾ:
 * 1. Phân luồng thông minh (Omnibox Routing):
 *    - Nếu hỏi "ai viết truyện kiều" -> Factoid (Trả lời ngắn, chuyển ý định tới năng lực tương ứng).
 *    - Nếu hỏi "phân tích truyện kiều" -> Deep Query (Gọi Pipeline đa chiều).
 *    - Nếu gõ "truyện kiều" -> Search (Tìm danh sách tác phẩm).
 * 2. Bóc tách từ khóa cốt lõi (coreKeyword): Tự động loại bỏ các từ thừa
 *    (ai viết, tác giả của, tóm tắt, giúp tôi...) để tìm kiếm chính xác.
 * 3. Nhận diện Cảm xúc (Mood) và Ý định (Intent) để phục vụ AI.
 * ==========================================================
 */

// [FIX] Đảm bảo import đúng đường dẫn lùi 1 cấp ra js/utils.js
import { normalizeRouteText } from '../utils.js';
import { MocCapabilityRegistry, MocCapabilityIntentPatterns } from './capabilities/index.js';
import { InputUnderstanding } from './input-understanding.js';
import { InputIntegrityGuard } from './language-adaptation.js';
import { detectAnalysisFocus } from './capabilities/semantics.js';

// =====================================================================
// I. TỪ ĐIỂN NGỮ NGHĨA (SEMANTIC DICTIONARY)
// Lưu ý: Tất cả các từ khóa ở đây đều phải viết KHÔNG DẤU (vì normText đã bỏ dấu)
// =====================================================================
const REGISTERED_INTENT_PRIORITY = Object.freeze([
  'get-historical-context',
  'find-works-by-era',
  'find-authors-by-era',
  'translate-work',
  'get-character-info'
]);

function hasNormalizedPhrase(text, phrase) {
  const normalizedText = ' ' + normalizeRouteText(text) + ' ';
  const normalizedPhrase = normalizeRouteText(phrase);
  return Boolean(normalizedPhrase) && normalizedText.includes(' ' + normalizedPhrase + ' ');
}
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
    // Deep Query: Kích hoạt Hội đồng chuyên gia (Pipeline)
    'compare': ['so sanh', 'khac gi', 'giong gi', 'dat canh', 'doi chieu', 'diem giong va khac', 'dat canh nhau', 'tuong dong', 'khac biet'],
    'analyze': ['phan tich', 'cam nhan', 'binh giang', 'y nghia', 'nghe thuat', 'danh gia', 'binh luan', 'mo bai', 'lam ro', 'phan biet', 'chung minh', 'ket luan', 'vi sao', 'tai sao'],
    // Factoid follows explicit analysis intents so "phân tích nội dung..." stays a deep query.
    'factoid': [
      'ai viet', 'tac gia cua', 'cua ai', 'la ai', 'tom tat', 'noi dung chinh',
      'bao nhieu cau', 'nam nao', 'thoi nao', 'the loai gi'
    ],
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
  parse(rawInput, options = {}) {
    const sourceText = String(rawInput ?? '');
    if (Array.from(sourceText).length > 5000) throw new RangeError('MOC_INPUT_TOO_LONG: maximum 5000 Unicode code points.');
    const boundedSource = sourceText;
    const cleanText = boundedSource.trim();
    const sourceOptions = options && typeof options === 'object' && !Array.isArray(options)
      ? options
      : {};
    // Accept the canonical snake_case contract and the legacy camelCase
    // caller API, then normalize both once for InputUnderstanding and output.
    const rawExcludeIds = Array.isArray(sourceOptions.exclude_ids)
      ? sourceOptions.exclude_ids
      : sourceOptions.excludeIds;
    const excludeIds = Array.isArray(rawExcludeIds)
      ? [...new Set(rawExcludeIds.filter(value => typeof value === 'string' && value.trim()))]
      : [];
    const rawContextEntities = Array.isArray(sourceOptions.context_entities)
      ? sourceOptions.context_entities
      : sourceOptions.contextEntities;
    const contextEntities = Array.isArray(rawContextEntities)
      ? rawContextEntities
        .filter(entity => entity && typeof entity === 'object' && !Array.isArray(entity))
        .map(entity => ({
          id: typeof entity.id === 'string' ? entity.id : null,
          name: typeof entity.name === 'string' ? entity.name : null,
          type: typeof entity.type === 'string' ? entity.type : null
        }))
      : [];
    const parserOptions = {
      ...sourceOptions,
      excludeIds,
      exclude_ids: excludeIds,
      contextEntities,
      context_entities: contextEntities
    };
    if (!cleanText) {
      const understanding = InputUnderstanding.analyze('', parserOptions);
      const contractEntities = Array.isArray(understanding?.entities)
        ? understanding.entities
        : (Array.isArray(understanding?.semanticAxis?.entities)
          ? understanding.semanticAxis.entities
          : (Array.isArray(understanding?.entities?.all) ? understanding.entities.all : []));
      const entities = contractEntities.map(entity => ({
        id: entity.id || null, name: entity.name || null, type: entity.type || null
      }));
      // Empty input cannot establish that entity ambiguity was evaluated.
      const ambiguityStatus = 'not_evaluated';
      return {
        raw: '', normalized: '', coreKeyword: '',
        intent: 'search', mood: null, isDeepQuery: false, isFactoid: false,
        understanding,
        requestContract: {
          version: 'moc.input.v2',
          original_query: sourceText,
          analysis_query: '',
          retrieval_query: '',
          request_query: '',
          subject_query: '',
          intent: 'search',
          entities,
          ambiguity_status: ambiguityStatus,
          exclude_ids: excludeIds,
          context_entities: contextEntities,
          core_keyword: '',
          facet_query: '',
          query_variants: [],
          // Transitional aliases preserve existing JS consumers.
          originalQuery: sourceText,
          normalizedQuery: '',
          retrievalQuery: '',
          requestQuery: '',
          subjectQuery: '',
          coreKeyword: '',
          facetQuery: '',
          queryVariants: []
        }
      };
    }

    // 1. Hiểu và thích ứng đầu vào trước khi phân loại intent.
    const understanding = InputUnderstanding.analyze(boundedSource, parserOptions);
    const inputEnvelope = InputIntegrityGuard.create(
      sourceText,
      understanding.preservedText || boundedSource,
      understanding.adaptedText || ''
    );
    const normText = understanding.contextReconstruction?.wasReconstructed
      ? understanding.contextReconstruction.reconstructedQuery
      : (understanding.correction?.isInlineSelfCorrection
        ? understanding.correction.effectiveText
        : (understanding.adaptedText || normalizeRouteText(cleanText)));

    // -----------------------------------------------------------------
    // 2. NHẬN DIỆN Ý ĐỊNH (INTENT)
    // -----------------------------------------------------------------
    let detectedIntent = 'search'; // Mặc định là tìm kiếm
    
    // Ưu tiên các capability chuyên trách đã được Capability Registry công bố.
    // Chỉ kích hoạt các capability đã được Mộc đăng ký.
    for (const intent of REGISTERED_INTENT_PRIORITY) {
      const keywords = MocCapabilityIntentPatterns[intent];
      if (Array.isArray(keywords) && keywords.some(keyword =>
        typeof keyword === 'string'
        && keyword.trim()
        && hasNormalizedPhrase(normText, keyword)
      )) {
        detectedIntent = intent;
        break;
      }
    }

    // "X là ai?" mặc định là factoid; chỉ chuyển sang Character khi
    // specialDetector xác nhận X xuất hiện trong một bản ghi tác phẩm.
    if (detectedIntent === 'search') {
      try {
        const detector = MocCapabilityRegistry.getCapabilityInfo('character')?.specialDetector;
        const specialIntent = typeof detector === 'function' ? detector(normText, options) : null;
        if (specialIntent === 'get-character-info') detectedIntent = specialIntent;
      } catch (error) {
        console.warn('[INPUT] Character specialDetector lỗi:', error);
      }
    }

    // Các intent nền dùng từ điển ngữ nghĩa riêng của SmartInputParser.
    if (detectedIntent === 'search') {
      for (const [intent, keywords] of Object.entries(SEMANTIC_DICTIONARY.intents)) {
        if (keywords.some(keyword => hasNormalizedPhrase(normText, keyword))) {
          detectedIntent = intent;
          break;
        }
      }
    }

    // Không suy diễn ý định chỉ từ độ dài câu hoặc dấu hỏi.
    // Câu chưa phân loại phải ở chế độ search để tránh biến truy vấn dữ kiện thành phân tích tác phẩm.

    // -----------------------------------------------------------------
    // 3. NHẬN DIỆN CẢM XÚC ẨN (MOOD)
    // -----------------------------------------------------------------
    let detectedMood = null;
    for (const [moodKey, synonyms] of Object.entries(SEMANTIC_DICTIONARY.moods)) {
      if (synonyms.some(syn => hasNormalizedPhrase(normText, syn))) {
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
      'goi y', 'hay', 'cho toi', 'ai viet', 'ai la', 'cua ai',
      'tom tat', 'noi dung chinh', 'la gi', 'la ai', 'giup toi', 'hay la', 'biet', 'da', 'xin', 'cua',
      'nhu the nao', 'the nao', 'ra sao', 'tai sao', 'vi sao',
      'nhan vat', 'thong tin ve', 'dich thuat', 'chuyen ngu', 'translate', 'dich'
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
    // trả về nguyên bản normText để Mộc điều phối năng lực tương ứng.
    if (!coreKeyword) coreKeyword = normText;

    let facetQuery = coreKeyword;
    if (detectedIntent === 'find-authors-by-nationality') {
      facetQuery = normText.replace(/^(?:cac\s+)?(?:tac gia|nha van|nha tho)(?:\s+theo)?(?:\s+quoc tich|\s+nuoc)?\s*/, '').trim();
    } else if (detectedIntent === 'find-authors-by-style') {
      facetQuery = normText.replace(/^(?:cac\s+)?(?:tac gia|nha van|nha tho)(?:\s+co)?(?:\s+theo)?(?:\s+phong cach)?\s*/, '').replace(/^phong cach\s*/, '').trim();
    } else if (detectedIntent === 'find-works-by-era') {
      facetQuery = normText
        .replace(/^(?:(?:tim|liet ke)\s+)?(?:cac\s+)?(?:tac pham|van hoc)(?:\s+nao)?\s*/, '')
        .replace(/^(?:(?:duoc\s+sang tac|sang tac|viet)\s+)?(?:vao\s+)?(?:thoi ky|thoi|trieu dai|the ky)\s*/, '')
        .trim();
    } else if (detectedIntent === 'find-authors-by-era') {
      facetQuery = normText
        .replace(/^(?:cac\s+)?(?:tac gia|nha tho|nha van)\s*/, '')
        .replace(/^(?:thuoc\s+)?(?:vao\s+)?(?:thoi ky|thoi|trieu dai|the ky)\s*/, '')
        .trim();
    } else if (detectedIntent === 'get-historical-context') {
      facetQuery = normText
        .replace(/^(?:boi canh lich su|thoi dai|thoi ky)\s+(?:cua\s+)?/, '')
        .replace(/\s+(?:(?:duoc\s+sang tac|sang tac|viet|hoat dong|thuoc|ra doi)(?:\s+vao)?\s+(?:trong\s+)?(?:thoi ky|thoi|giai doan))\s+nao$/, '')
        .replace(/\s+(?:thoi ky|thoi)\s+nao$/, '')
        .trim();
    } else if (detectedIntent === 'translate-work') {
      facetQuery = normText
        .replace(/^(?:hay\s+)?(?:dich thuat|chuyen ngu|dich|translate)\s*/, '')
        .replace(/\s+(?:sang|qua)\s+tieng\s+[a-z]+$/, '')
        .trim();
    } else if (detectedIntent === 'get-character-info') {
      facetQuery = coreKeyword.replace(/^(?:nhan vat|character|thong tin ve)\s*/, '').trim();
    }

    // Preserve the subject's original Vietnamese spelling while removing
    // only a recognized leading task operator. The exact query remains intact.
    const subjectPrefixes = {
      analyze: /^(?:hãy\s+|hay\s+)?(?:phân\s+tích|phan\s+tich|cảm\s+nhận|cam\s+nhan|bình\s+giảng|binh\s+giang|ý\s+nghĩa|y\s+nghia)\s*/i,
      compare: /^(?:hãy\s+|hay\s+)?(?:so\s+sánh|so\s+sanh|đối\s+chiếu|doi\s+chieu)\s*/i,
      summary: /^(?:hãy\s+|hay\s+)?(?:tóm\s+tắt|tom\s+tat|nội\s+dung\s+chính|noi\s+dung\s+chinh|đại\s+ý|dai\s+y)\s*/i,
      'list-author-works': /^(?:hãy\s+|hay\s+)?(?:liệt\s+kê|liet\s+ke|danh\s+sách|danh\s+sach|kể\s+tên|ke\s+ten)\s*/i
    };
    const subjectQuery = cleanText.replace(subjectPrefixes[detectedIntent] || /$^/, '').trim().replace(/^[,;:-]+|[,;:-]+$/g, '') || cleanText;

    // -----------------------------------------------------------------
    // 5. XÁC ĐỊNH LOẠI TRUY VẤN VÀ TRẢ VỀ
    // -----------------------------------------------------------------
    const focus = detectAnalysisFocus(cleanText, { understanding, parsed: { normalized: normText } });
    const contractEntities = Array.isArray(understanding?.entities)
      ? understanding.entities
      : (Array.isArray(understanding?.semanticAxis?.entities)
        ? understanding.semanticAxis.entities
        : (Array.isArray(understanding?.entities?.all) ? understanding.entities.all : []));

    return {
      raw: cleanText,                     // Chuỗi gốc (VD: "Phân tích Tây Tiến")
      inputEnvelope,
      preservedText: understanding.preservedText || cleanText,
      normalized: normText,               // Chuỗi đã bỏ dấu (VD: "phan tich tay tien")
      coreKeyword: coreKeyword,           // Từ khóa chính để tra cứu (VD: "tay tien")
      facetQuery: facetQuery,             // Giá trị metadata sau khi bỏ cụm từ hỏi
      intent: detectedIntent,             // Includes registered History/Character/Translation capability keys
      mood: detectedMood,                 // 'buon' | 'hao-hung' | 'vui' | 'tinh-yeu' | null
      focus,
      understanding,
      
      // Các cờ (flags) tiện ích cho MasterAI
      isDeepQuery: ['analyze', 'compare', 'recommend'].includes(detectedIntent),
      isFactoid: ['factoid', 'list-author-works', 'find-authors-by-nationality', 'find-authors-by-style'].includes(detectedIntent),
      requestContract: {
        version: 'moc.input.v2',
        original_query: sourceText,
        analysis_query: normText,
        retrieval_query: subjectQuery,
        request_query: cleanText,
        subject_query: subjectQuery,
        intent: detectedIntent,
        entities: contractEntities.map(entity => ({
          id: entity.id || null, name: entity.name || null, type: entity.type || null
        })),
        ambiguity_status: understanding?.ambiguity?.detected === true
          || understanding?.semanticAxis?.ambiguity?.detected === true ? 'detected'
          : (understanding?.ambiguity?.detected === false
            || understanding?.semanticAxis?.ambiguity?.detected === false ? 'clear' : 'not_evaluated'),
        exclude_ids: excludeIds,
        context_entities: contextEntities,
        core_keyword: coreKeyword,
        facet_query: facetQuery,
        query_variants: [...new Set([subjectQuery, coreKeyword, facetQuery].filter(Boolean))].slice(0, 3),
        // Transitional aliases keep existing JS consumers operational while
        // both runtimes migrate to the canonical snake_case contract.
        originalQuery: sourceText,
        normalizedQuery: normText,
        retrievalQuery: subjectQuery,
        requestQuery: cleanText,
        coreKeyword,
        facetQuery,
        queryVariants: [...new Set([subjectQuery, coreKeyword, facetQuery].filter(Boolean))].slice(0, 3)
      }
    };
  }
};
