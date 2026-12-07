/**
 * ==========================================================
 * VĂN ĐẠO — MAIN ENTRY POINT (js/ai.js)
 * Vị trí: js/ai.js
 * Version: 5.0.0 (Contemplative Facade — No Scoring)
 * ==========================================================
 *
 * CHỨC NĂNG:
 * - Đóng vai trò là "Cổng giao tiếp" (Facade) duy nhất cho toàn bộ AI.
 * - Gom tất cả các module AI và Network xuất ra ngoài.
 * - main.js và ask-dao.js chỉ cần import từ file này.
 *
 * TRIẾT LÝ THIẾT KẾ (DESIGN PHILOSOPHY):
 *
 * 1. MỘT CỬA NGÕ DUY NHẤT (Single Entry Point):
 *    Mọi module AI (agents, engines, utils) đều được export qua
 *    file này. Bên ngoài chỉ cần `import { ... } from './ai.js'`,
 *    không cần biết cấu trúc thư mục bên trong.
 *
 * 2. KHÔNG CHẤM ĐIỂM VĂN CHƯƠNG (v5.0.0):
 *    - Đã BỎ export `PraiserAgent` và `CriticAgent`.
 *    - Đã THÊM export `KhucTanThuongAgent` và `GoiMoAgent`.
 *    - Tổng số agent export vẫn là 11.
 *
 * 3. TƯƠNG THÍCH NGƯỢC (Backward Compatible):
 *    - Tất cả export cũ (trừ praiser/critic) vẫn giữ nguyên.
 *    - `analyzeWork`, `calculateFortune`, `synthesizeDynamicFortune`
 *      vẫn export như cũ.
 *
 * 4. PHÂN TẦNG RÕ RÀNG (Layered Exports):
 *    - Tầng 1: Core (MasterAI, InputAI, OutputAI)
 *    - Tầng 2: Registry (AgentRegistry, AgentMap)
 *    - Tầng 3: Agents (11 agents)
 *    - Tầng 4: Core Utils (CoreCache, Fortune constants)
 *    - Tầng 5: Engines (LiteraryEngine, MemoryEngine, Identity...)
 *    - Tầng 6: Network (DataHub)
 *    - Tầng 7: Metadata (version, architecture)
 *
 * LỊCH SỬ PHIÊN BẢN:
 * - v4.3.0: Living Intelligence Network.
 * - v5.0.0: Contemplative Facade.
 *   - [BỎ] export PraiserAgent, CriticAgent.
 *   - [THÊM] export KhucTanThuongAgent, GoiMoAgent.
 *   - [THÊM] export ContemplativeEngine, InsightValidator.
 *   - Cập nhật AI_VERSION và AI_ARCHITECTURE.
 *
 * ==========================================================
 */

// =====================================================================
// 1. BỘ ĐIỀU PHỐI TRUNG TÂM (MASTER AI)
// =====================================================================
export { MocAI, MasterAI, AIDispatcher, MOC_VERSION, MASTER_VERSION } from './ai/moc-master.js';

// =====================================================================
// 2. BỘ XỬ LÝ ĐẦU VÀO & ĐẦU RA (INPUT/OUTPUT AI)
// =====================================================================
// Compatibility/diagnostic parser only; production routing is MasterAI.parseIntent().
export { InputAI } from './ai/input-ai.js';
export { OutputAI } from './ai/output-ai.js';

// =====================================================================
// 3. SỔ ĐĂNG KÝ AGENT (AGENT REGISTRY & AGENT MAP)
// =====================================================================
export { AgentRegistry, AgentMap } from './ai/agents/index.js';

// =====================================================================
// 4. CÁC CHUYÊN GIA (AGENTS) — ĐỘI NGŨ TRI THỨC (11 AI)
// =====================================================================
// LƯU Ý v5.0.0: Đã THAY THẾ praiser.js → khuc-tan-thuong.js,
//              đã THAY THẾ critic.js → goi-mo.js.
// =====================================================================

// ---- Nhóm Văn học & Tri thức ----
export { LiteratureAgent }  from './ai/capabilities/literature.js';
export { PoeticsAgent }     from './ai/capabilities/poetics.js';
export { KnowledgeAgent }   from './ai/capabilities/knowledge.js';
export { HistoryAgent }     from './ai/capabilities/history.js';

// ---- Nhóm Phân tích & Cảm thụ ----
export { AnalysisAgent, analyzeWork } from './ai/capabilities/analysis.js';
export { KhucTanThuongAgent } from './ai/capabilities/khuc-tan-thuong.js';  // [NEW] Thay PraiserAgent
export { GoiMoAgent }         from './ai/capabilities/goi-mo.js';           // [NEW] Thay CriticAgent

// ---- Nhóm Thực thể & So sánh ----
export { CharacterAgent }   from './ai/capabilities/character.js';
export { ComparisonAgent }  from './ai/capabilities/comparison.js';
export { TranslationAgent } from './ai/capabilities/translation.js';

// ---- Nhóm Vận khí ----
export {
    FortuneAgent,
    calculateFortune,
    getFortuneInfo,
    synthesizeDynamicFortune
} from './ai/capabilities/fortune.js';

// =====================================================================
// 5. HẠ TẦNG DÙNG CHUNG (CORE & UTILS)
// =====================================================================
export {
    CoreCache,
    getDictionaryIndex,
    invalidateDictionaryIndex,
    FORTUNE_LEVELS,
    FORTUNE_MAP,
    countWeightedMatches,
    extractEntity,
    resolveAndFetch,
    safeGetArray,
    safeGetObject,
    debugCore
} from './ai/core.js';

export { preprocessText } from './ai/nlp-tools.js';
export { MathUtils } from './ai/math-utils.js';

// =====================================================================
// 6. CÁC ENGINE MỚI (BỘ NHỚ, SUY LUẬN, BẢN SẮC, CHIÊM NGHIỆM)
// =====================================================================
export { LiteraryEngine } from './ai/literary-engine.js';
export { MemoryEngine } from './ai/memory-engine.js';
export { Identity } from './ai/identity.js';
export { DialogueEngine } from './ai/dialogue-engine.js';
export { SmartInputParser } from './ai/smart-input-parser.js';
export { InputUnderstanding, LanguageAdaptation } from './ai/input-understanding.js';

// ---- [v5.0.0 — NEW] Contemplative Engine ----
export { ContemplativeEngine } from './ai/contemplative-engine.js';

// ---- [v5.0.0 — NEW] Insight Validator ----
export { InsightValidator } from './ai/validators/insight-validator.js';

// =====================================================================
// 7. TRUNG TÂM DỮ LIỆU (DATA HUB) — TRÁI TIM CỦA MẠNG LƯỚI
// =====================================================================
export { DataHub } from './network/data-hub.js';

// =====================================================================
// 8. PHIÊN BẢN & METADATA (Dùng cho Audit/Debug)
// =====================================================================
export const AI_VERSION = '5.0.0';
export const AI_ARCHITECTURE = 'Contemplative Intelligence Network (11 Agents — No Scoring)';

// =====================================================================
// 9. TRIẾT LÝ (Dùng cho Audit/Console)
// =====================================================================
export const AI_PHILOSOPHY = Object.freeze({
    core: 'Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng.',
    role: 'Ta — Bạn, cùng chiêm nghiệm. Không phán xét, không xếp hạng.',
    rule: 'Chỉ chiêm nghiệm, gợi mở, tôn vinh. Không bao giờ chấm điểm.'
});

// =====================================================================
/**
 * Ghi chú bảo trì:
 * - Agent được đăng ký tập trung tại ./ai/capabilities/index.js.
 * - MasterAI.parseIntent() là đường định tuyến sản xuất; InputAI được giữ
 *   cho tương thích và chẩn đoán.
 * - Khi sửa mã được precache, đồng bộ CACHE_VERSION trong sw.js với URL
 *   đăng ký Service Worker trong index.html rồi chạy lại CI.
 */
