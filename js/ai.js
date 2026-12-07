/**
 * MỘC — public AI facade.
 *
 * Application modules import the single Mộc orchestrator and the canonical
 * capability registry from this entry point. Specialist implementations are
 * capabilities owned by Mộc; no separate Agent registry or dispatcher exists.
 */

// One central orchestrator. Historical aliases are exported by this exact object.
export { MocAI, MasterAI, AIDispatcher, MOC_VERSION, MASTER_VERSION } from './ai/moc-master.js';

// Canonical capability registry and map.
export { MocCapabilityMap, MocCapabilityRegistry, MocCapabilityIntentPatterns, getMocCapabilityInfo } from './ai/capabilities/index.js';

// Capability implementations. The source modules retain old internal export
// identifiers for compatibility, while this public facade uses Capability names.
export { LiteratureAgent as LiteratureCapability } from './ai/capabilities/literature.js';
export { PoeticsAgent as PoeticsCapability } from './ai/capabilities/poetics.js';
export { KnowledgeAgent as KnowledgeCapability } from './ai/capabilities/knowledge.js';
export { HistoryAgent as HistoryCapability } from './ai/capabilities/history.js';
export { AnalysisAgent as AnalysisCapability, analyzeWork } from './ai/capabilities/analysis.js';
export { KhucTanThuongAgent as KhucTanThuongCapability } from './ai/capabilities/khuc-tan-thuong.js';
export { GoiMoAgent as GoiMoCapability } from './ai/capabilities/goi-mo.js';
export { CharacterAgent as CharacterCapability } from './ai/capabilities/character.js';
export { ComparisonAgent as ComparisonCapability } from './ai/capabilities/comparison.js';
export { TranslationAgent as TranslationCapability } from './ai/capabilities/translation.js';
export {
    FortuneAgent as FortuneCapability,
    calculateFortune,
    getFortuneInfo,
    synthesizeDynamicFortune
} from './ai/capabilities/fortune.js';

// Input and output adapters.
export { InputAI } from './ai/input-ai.js';
export { OutputAI } from './ai/output-ai.js';

// Shared engines and utilities.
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
export { LiteraryEngine } from './ai/literary-engine.js';
export { MemoryEngine } from './ai/memory-engine.js';
export { Identity } from './ai/identity.js';
export { DialogueEngine } from './ai/dialogue-engine.js';
export { SmartInputParser } from './ai/smart-input-parser.js';
export { InputUnderstanding, LanguageAdaptation } from './ai/input-understanding.js';
export { ContemplativeEngine } from './ai/contemplative-engine.js';
export { InsightValidator } from './ai/validators/insight-validator.js';
export { DataHub } from './network/data-hub.js';

export const AI_VERSION = '6.0.0';
export const AI_ARCHITECTURE = 'Mộc Single-Orchestrator Capability Architecture';
export const AI_PHILOSOPHY = Object.freeze({
    core: 'Mộc duy trì tính nhất quán của toàn bộ trí tuệ Ngọc Thanh.',
    role: 'Mọi năng lực chuyên môn thuộc về một đầu mối điều phối thống nhất.',
    rule: 'Mỗi năng lực chỉ thực thi một lần cho cùng một nhiệm vụ trong một yêu cầu.'
});
