/**
 * ==========================================================
 * MỘC — MASTER MODULE (Bộ điều phối trung tâm)
 * Vị trí: js/ai/moc-master.js
 * Version: 0.0.0 (Contemplative Orchestrator — No Scoring)
 * ==========================================================
 *
 * TRIẾT LÝ THIẾT KẾ (DESIGN PHILOSOPHY):
 *
 * 1. OMNIBOX ROUTING (Phân luồng thông minh):
 *    - Factoid:     Trả lời ngắn gọn (ai viết, tóm tắt, là ai...)
 *    - Deep Query:  Phân tích đa chiều (phân tích, cảm nhận, so sánh...)
 *    - Search:      Tìm kiếm danh sách (gõ tên tác phẩm...)
 *
 * 2. UNIFIED CAPABILITY PIPELINE:
 *    - Mộc gọi năng lực phân tích tổng hợp đúng một lần.
 *    - Năng lực phân tích tự kết hợp cấu trúc, Khúc Tán Thưởng và Lời Gợi Mở.
 *    - Năng lực bổ trợ chỉ chạy khi cung cấp góc nhìn dữ liệu khác biệt.
 *    - KHÔNG có bất kỳ điểm số nào trong báo cáo.
 *
 * 3. TRÍ NHỚ (Memory):
 *    - MemoryEngine tự động lưu ngữ cảnh hội thoại.
 *    - Giải quyết đại từ ("nó", "ông ấy", "tác phẩm này").
 *
 * 4. AN TOÀN (Fallback):
 *    - Luôn có fallback graceful khi một năng lực lỗi.
 *    - Không bao giờ crash vì năng lực không trả về kết quả.
 *
 * 5. TƯƠNG THÍCH NGƯỢC (Backward Compatible):
 *    - Giữ nguyên API công khai: MasterAI, AIDispatcher.
 *    - Giữ nguyên signature: parseIntent, dispatch, processQuery, validate.
 *
 * LỊCH SỬ PHIÊN BẢN:
 * - v0.0.0: Fixed Absolute Relative Imports.
 * - v0.0.0: Contemplative Orchestrator.
 *   - [ĐỔI] MocCapabilityMap['praiser'] → MocCapabilityMap['khuc-tan-thuong']
 *   - [ĐỔI] MocCapabilityMap['critic']  → MocCapabilityMap['goi-mo']
 *   - [ĐỔI] `getQuickHighlight` → `getQuickComment`
 *   - [ĐỔI] Report labels: "Vẻ đẹp Tán thưởng" → "Khúc Tán Thưởng",
 *           "Góc nhìn Phản biện" → "Lời Gợi Mở"
 *   - [BỎ] Không còn bất kỳ ngôn ngữ chấm điểm nào.
 *
 * ==========================================================
 */

// =====================================================================
// PHẦN 1: IMPORTS
// =====================================================================
import { SmartInputParser } from './smart-input-parser.js';
import { InputIntegrityGuard } from './language-adaptation.js';
import { InputUnderstanding } from './input-understanding.js';
import { MocCapabilityMap, MocCapabilityRegistry, MocTaskRegistry } from './capabilities/index.js';
import { EntityExtractor } from './nlp/entity-extractor.js';
import { MemoryEngine } from './memory-engine.js';
import { Identity } from './identity.js';
import { OutputAI } from './output-ai.js';
import { DataHub } from '../network/data-hub.js';
import { createMocEcosystem } from './ai-ecosystem.js';
import { createMocLiteratureGamesCapability } from './capabilities/literature-games.js';
import { VDSearchEngine } from '../search.js';
import { escapeHTML, stripHtml, normalizeRouteText } from '../utils.js';
import { RagEngine } from '../runtime/rag-engine.js';
import { buildLocalGenerationRequest, claimSingleGeneration, preservesEvidenceCitations } from '../runtime/agentic-rag.js';
import { sanitizeHTML } from './html-sanitizer.js';
import { buildWorkAttributionNote } from './capabilities/semantics.js';
import { validateCapabilitySkillRegistry, runNativeSkill, getNativeSkillInfo, runCapability as runCoreCapability, SkillEngine } from './skills-engine.js';

// Native Mộc Core xử lý RAG bằng JavaScript nội bộ; không tải mô hình suy luận.
import { APP_DATA } from '../config.js';
import { ContemplativeEngine } from './contemplative-engine.js';
import {
    downloadAllOffline,
    clearOfflineData,
    cancelDownload,
    checkStorageSize
} from '../offline.js';
import {
    calculateFortune as calculateFortuneValue,
    synthesizeDynamicFortune
} from './capabilities/fortune.js';

// =====================================================================
// PHẦN 2: PHIÊN BẢN & LOG TIỆN ÍCH
// =====================================================================
export const MOC_VERSION = '0.0.0';
export const MASTER_VERSION = '0.0.0';

function debugLog(...args) {
    if (typeof window !== 'undefined' && window.VD_MASTER_DEBUG) {
        console.log('[MOC]', ...args);
    }
}
function errorLog(...args) {
    console.error('[MOC]', ...args);
}

export function withTimeout(task, budgetMs, step = 'task', parentSignal = null) {
    if (typeof task !== 'function') throw new TypeError('task must be a function');
    const budget = Number(budgetMs);
    if (!Number.isFinite(budget) || budget <= 0) throw new RangeError('budgetMs must be positive');
    const controller = new AbortController();
    let timer;
    let removeParent = () => {};
    const timeoutError = Object.assign(new Error(`Timed out during ${step}`), { code: 'TIMEOUT', step });
    const parentAbort = () => {
        const reason = parentSignal?.reason || new Error('Operation aborted');
        controller.abort(reason);
    };
    if (parentSignal) {
        if (parentSignal.aborted) parentAbort();
        else {
            parentSignal.addEventListener('abort', parentAbort, { once: true });
            removeParent = () => parentSignal.removeEventListener('abort', parentAbort);
        }
    }
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            controller.abort(timeoutError);
            reject(timeoutError);
        }, budget);
    });
    const operation = Promise.resolve().then(() => task(controller.signal));
    return Promise.race([operation, timeout]).catch(error => {
        if (parentSignal?.aborted) {
            const reason = parentSignal.reason || error;
            throw Object.assign(reason instanceof Error ? reason : new Error(String(reason)), { code: 'ABORTED' });
        }
        throw error;
    }).finally(() => {
        clearTimeout(timer);
        removeParent();
    });
}

// =====================================================================
// PHẦN 3: HÀM ADAPTER — CHUẨN HÓA KẾT QUẢ
// =====================================================================

/**
 * Kiểm tra kết quả có phải chuẩn { answer, ... } không.
 * @private
 */
function isStandardResult(obj) {
    return obj !== null
        && typeof obj === 'object'
        && !Array.isArray(obj)
        && typeof obj.answer === 'string'
        && obj.answer.length > 0;
}

/**
 * Kiểm tra kết quả có phải thematic (commentary) không.
 * @private
 */
function isThematicResult(obj) {
    return obj !== null
        && typeof obj === 'object'
        && !Array.isArray(obj)
        && typeof obj.commentary === 'string'
        && obj.commentary.length > 0;
}

/**
 * Chuyển thematic result → standard result.
 * @private
 */
function adaptThematicResult(raw, sourceKey) {
    return {
        answer: raw.commentary,
        detail: `Chủ đề: ${raw.theme || 'Chưa rõ'} | Hình ảnh: ${raw.symbol || 'Không có'}`,
        source: sourceKey || 'unknown',
        meta: []
    };
}

/**
 * Chuẩn hóa kết quả về dạng { answer, detail, source, meta }.
 * @private
 */
function normalizeResult(raw, sourceKey) {
    if (isStandardResult(raw)) {
        return {
            ...raw,
            answer: raw.answer,
            detail: raw.detail || '',
            source: raw.source || sourceKey || 'unknown',
            meta: Array.isArray(raw.meta) ? raw.meta : []
        };
    }
    if (isThematicResult(raw)) {
        return adaptThematicResult(raw, sourceKey);
    }
    if (raw === null || raw === undefined) {
        return {
            answer: 'Năng lực không trả về kết quả.',
            detail: '',
            source: 'error',
            meta: []
        };
    }
    return {
        answer: 'Năng lực trả về kết quả không xác định.',
        detail: '',
        source: 'error',
        meta: []
    };
}


/**
 * Kiểm chứng hợp đồng đầu ra tại cổng duy nhất của Mộc.
 * Đây là kiểm tra cấu trúc và liên kết bằng chứng, không giả nhận là
 * một bộ kiểm chứng sự thật độc lập với dữ liệu nguồn.
 */
function normalizeMocQueryText(value) {
    return String(value ?? '')
        .toLocaleLowerCase('vi')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function isAuthorWorksRequest(value) {
    const query = normalizeMocQueryText(value);
    return /(?:^|\s)(?:(?:da\s+)?(?:viet|sang tac)\s+(?:(?:nhung|cac)\s+)?tac pham\s+(?:nao|gi)|(?:cac|nhung)\s+tac pham\s+(?:nao|gi)|liet ke\s+(?:cac\s+)?tac pham(?:\s+cua)?|tac pham\s+nao\s+cua)(?=\s|$)/.test(query)
        || /(?:^|\s)(?:cac tac pham cua|nhung tac pham cua|sang tac nhung tac pham nao|viet nhung tac pham nao)(?=\s|$)/.test(query);
}

function makeUnanswerableMocResult(rawInput) {
    const original = String(rawInput ?? '').trim();
    return {
        answer: 'Mộc hiện tại chưa thể trả lời “' + original + '”.',
        detail: '',
        source: 'moc-answer-unavailable',
        meta: []
    };
}

function verifyMocAnswerAgainstRequest(result, rawInput, requestContext = {}) {
    if (!result || typeof result.answer !== 'string' || !result.answer.trim()) {
        return { ok: false, reason: 'answer-empty' };
    }
    const answer = normalizeMocQueryText(result.answer);
    const query = normalizeMocQueryText(rawInput);
    const activeEntity = requestContext.activeEntity || null;
    const memoryReference = requestContext.understanding?.reference || null;

    const unresolvedAuthorPhrase = result.answer.match(/(?:Không tìm thấy|Chưa tìm thấy)\s+(?:thông tin )?tác giả\s+[“"]([^”"]+)[”"]/i);
    if (unresolvedAuthorPhrase && normalizeMocQueryText(unresolvedAuthorPhrase[1]) === query) {
        return { ok: false, reason: 'normalized-input-leaked-as-author-name' };
    }

    if (isAuthorWorksRequest(rawInput)) {
        if (!activeEntity?.id || activeEntity.group !== 'ky-tai') {
            return { ok: false, reason: 'author-reference-not-resolved-from-input-or-memory' };
        }
        const expectedAuthor = normalizeMocQueryText(activeEntity.name || activeEntity.title || '');
        if (!expectedAuthor || !answer.includes(expectedAuthor)) {
            return { ok: false, reason: 'answer-does-not-match-remembered-author' };
        }
        if (/khong tim thay tac gia|chua tim thay tac gia/.test(answer)) {
            return { ok: false, reason: 'author-lookup-failed' };
        }
        const records = Array.isArray(result.meta) ? result.meta : [];
        const hasWorkEvidence = records.some(item =>
            item && typeof item === 'object' && !Array.isArray(item)
            && typeof (item.title || item.name) === 'string'
            && String(item.title || item.name).trim()
        );
        if (!hasWorkEvidence) {
            return { ok: false, reason: 'no-work-evidence-for-author-query' };
        }
    }

    if (memoryReference?.resolved && activeEntity?.id) {
        const evidenceContainsTarget = (Array.isArray(result.meta) ? result.meta : [])
            .some(item => item?.id === activeEntity.id);
        const answerMentionsTarget = Boolean(
            activeEntity.name && answer.includes(normalizeMocQueryText(activeEntity.name))
        );
        if (!evidenceContainsTarget && !answerMentionsTarget) {
            return { ok: false, reason: 'answer-does-not-match-memory-referent' };
        }
    }
    return { ok: true, reason: null };
}

function buildCatalogGroundedAnswer(record) {
    const data = record && typeof record === 'object' ? record : {};
    const title = String(data.title || data.name || '').replace(/^Chân Dung Tác Giả:\s*/i, '').trim();
    const lines = [];
    if (title) lines.push('Hồ sơ trong kho Văn Hiến: ' + title + '.');
    const addField = (label, value) => {
        const values = Array.isArray(value)
            ? value.filter(item => typeof item === 'string' && item.trim())
            : (typeof value === 'string' && value.trim() ? [value.trim()] : []);
        if (values.length) lines.push(label + ': ' + values.join(', ') + '.');
    };
    addField('Tác giả/chủ thể sáng tác được ghi nhận', data.author);
    addField('Quốc gia/quốc tịch', data.nationality);
    addField('Thời kỳ/niên đại', data.era || data.period || data.date);
    addField('Thể loại', data.the_loai || data.genres || data.genre);
    addField('Phong cách', data.style || data.phong_cach);
    addField('Chủ đề/từ khóa', data.tags || data.keywords || data.topics);
    addField('Tóm tắt trong kho', data.summary || data.desc || data.description || data.bio);
    if (data.authorshipStatus === 'disputed') {
        lines.push('Tình trạng quy thuộc tác giả: còn tranh luận.');
        addField('Ghi chú quy thuộc', data.attributionNote || data.traditionalAttribution);
    }
    if (data.verificationStatus === 'needs-source' || data.verificationStatus === 'source-listed-unreviewed') {
        addField('Trạng thái kiểm chứng', data.verificationNote || data.verificationStatus);
    }
    if (lines.length === 1) {
        lines.push('Kho hiện chỉ có dữ liệu nhận diện; chưa đủ thông tin để kết luận sâu hơn.');
    }
    return lines.join('\n');
}

function verifyMocResult(result) {
    const issues = [];
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
        return { ok: false, status: 'invalid-result', issues: ['result-not-object'], evidenceIds: [] };
    }
    if (typeof result.answer !== 'string' || !result.answer.trim()) {
        issues.push('answer-missing-or-empty');
    }
    if (typeof result.source !== 'string' || !result.source.trim()) {
        issues.push('source-missing');
    }
    if (result.meta != null && !Array.isArray(result.meta)) {
        issues.push('metadata-not-array');
    }
    const metadata = Array.isArray(result.meta) ? result.meta : [];
    if (metadata.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
        issues.push('metadata-entry-not-object');
    }
    const evidenceIds = [...new Set(metadata
        .map(item => item?.id)
        .filter(id => typeof id === 'string' && id.trim()))];
    return {
        ok: issues.length === 0,
        status: issues.length ? 'contract-invalid' : (evidenceIds.length ? 'evidence-linked' : 'no-evidence-required-or-available'),
        issues,
        evidenceIds
    };
}

// =====================================================================
// PHẦN 4: PIPELINE ĐA CHIỀU (CONTEMPLATIVE PIPELINE)
// =====================================================================
/**
 * Pipeline phân tích đa chiều — KHÔNG chấm điểm.
 *
 * Cấu trúc báo cáo:
 *   Năng lực analysis tổng hợp thi pháp, Khúc Tán Thưởng và Lời Gợi Mở trong một lượt.
 *   4. Liên kết cảm xúc (nếu có)
 *
 * @private
 * @param {Object} parsedInput - Kết quả từ SmartInputParser.parse()
 * @returns {Promise<Object|null>} Kết quả chuẩn hoặc null nếu không xử lý được
 */
let requestSequence = 0;

/**
 * One RequestContext spans input through output. The capability ledger shares
 * in-flight promises and completed results so identical work is not repeated.
 */
function isAbortError(error, signal = null) {
    return Boolean(signal?.aborted || error?.name === 'AbortError');
}

function createMocAbortError(message = 'The request was aborted.') {
    const error = new Error(message);
    error.name = 'AbortError';
    return error;
}

const NON_PERSISTABLE_SOURCES = new Set([
    'error',
    'moc-rag-empty',
    'moc-rag-cancelled',
    'moc-rag-error',
    'moc-verification-fallback',
    'moc-answer-unavailable',
    'empty'
]);

function createMocRequestContext(rawInput, options = {}) {
    const request = {
        id: 'moc-request-' + (++requestSequence),
        signal: options?.signal || null,
        stage: 'received',
        parsedInput: null,
        understanding: null,
        executionPlan: [],
        capabilityLedger: new Map(),
        evidence: new Map(),
        trace: [{ stage: 'input', status: 'received' }],
        output: null
    };
    Object.defineProperty(request, 'input', {
        value: InputIntegrityGuard.create(rawInput, rawInput, rawInput),
        enumerable: true,
        writable: false,
        configurable: false
    });
    return request;
}

function assertRequestInputIntegrity(request) {
    if (!request?.input) return true;
    const integrity = InputIntegrityGuard.validate(request.input, request.input.raw);
    if (!integrity.valid) {
        throw new Error('MOC_INPUT_INTEGRITY_VIOLATION');
    }
    return true;
}

function capabilityLedgerKey(capabilityId, methodName, target) {
    const targetKey = typeof target === 'string' && target.trim() ? target.trim() : 'global';
    return [capabilityId, methodName, targetKey].join(':');
}

function executeMocTaskOnce(dispatchContext, capabilityId, methodName, target, execute) {
    const request = dispatchContext?.requestContext;
    const signal = dispatchContext?.signal || request?.signal || null;
    if (signal?.aborted) {
        return Promise.reject(createMocAbortError());
    }
    if (!request || !(request.capabilityLedger instanceof Map)) return Promise.resolve().then(execute);
    const targetKey = typeof target === 'string' && target.trim() ? target.trim() : 'global';
    const key = capabilityLedgerKey(capabilityId, methodName, targetKey);
    const previous = request.capabilityLedger.get(key);
    if (previous) {
        if (previous.promise) return previous.promise;
        if (previous.hasError) return Promise.reject(previous.error);
        if (previous.hasValue) return Promise.resolve(previous.value);
    }

    const entry = { capabilityId, methodName, target: targetKey, status: 'running', calls: 1, startedAt: Date.now(), finishedAt: null };
    const traceEntry = { stage: 'capability', ...entry };
    const record = { entry, promise: null, value: undefined, hasValue: false, error: null, hasError: false };
    const promise = Promise.resolve().then(() => {
        if (signal?.aborted) throw createMocAbortError();
        assertRequestInputIntegrity(request);
        const result = execute();
        assertRequestInputIntegrity(request);
        return result;
    }).then(result => {
        entry.status = 'completed';
        entry.finishedAt = Date.now();
        record.value = result;
        record.hasValue = true;
        Object.assign(traceEntry, entry);
        return result;
    }, error => {
        entry.status = isAbortError(error, signal) ? 'cancelled' : 'failed';
        entry.finishedAt = Date.now();
        entry.error = String(error?.message || 'capability-execution-failed');
        record.error = error;
        record.hasError = true;
        Object.assign(traceEntry, entry);
        throw error;
    });
    promise.catch(() => {});
    record.promise = promise;
    request.capabilityLedger.set(key, record);
    request.trace.push(traceEntry);
    return promise;
}

/**
 * Synchronous composite capabilities can register child calls without turning
 * the complete analysis engine into an async API. Both sync and async calls
 * share the same per-request ledger key and stored result.
 */
function runMocSyncTaskOnce(dispatchContext, capabilityId, methodName, target, execute) {
    const request = dispatchContext?.requestContext;
    const signal = dispatchContext?.signal || request?.signal || null;
    if (signal?.aborted) {
        throw createMocAbortError();
    }
    if (!request || !(request.capabilityLedger instanceof Map)) return execute();
    const targetKey = typeof target === 'string' && target.trim() ? target.trim() : 'global';
    const key = capabilityLedgerKey(capabilityId, methodName, targetKey);
    const previous = request.capabilityLedger.get(key);
    if (previous) {
        if (previous.hasValue) return previous.value;
        if (previous.hasError) throw previous.error;
        if (previous.entry?.status === 'running') {
            throw new Error('Capability is already running in this request: ' + key);
        }
    }

    const entry = { capabilityId, methodName, target: targetKey, status: 'running', calls: 1, startedAt: Date.now(), finishedAt: null };
    const traceEntry = { stage: 'capability', ...entry };
    const record = { entry, promise: null, value: undefined, hasValue: false, error: null, hasError: false };
    request.capabilityLedger.set(key, record);
    request.trace.push(traceEntry);
    try {
        assertRequestInputIntegrity(request);
        const value = execute();
        assertRequestInputIntegrity(request);
        entry.status = 'completed';
        entry.finishedAt = Date.now();
        record.value = value;
        record.hasValue = true;
        record.promise = Promise.resolve(value);
        Object.assign(traceEntry, entry);
        return value;
    } catch (error) {
        entry.status = isAbortError(error, signal) ? 'cancelled' : 'failed';
        entry.finishedAt = Date.now();
        entry.error = String(error?.message || 'capability-execution-failed');
        record.error = error;
        record.hasError = true;
        const rejected = Promise.reject(error);
        rejected.catch(() => {});
        record.promise = rejected;
        Object.assign(traceEntry, entry);
        throw error;
    }
}

async function runMultiPerspectivePipeline(parsedInput, dispatchContext = {}) {
    debugLog(`[PIPELINE] Khởi chạy Pipeline đa chiều cho: "${parsedInput.raw}".`);

    if (parsedInput.intent === 'recommend') {
        if (parsedInput.mood) {
            const moodWorks = await MocAI.invokeCapability('system:data-hub', 'getWorksByMood', [parsedInput.mood], { requestContext: dispatchContext.requestContext, target: parsedInput.mood });
            if (moodWorks.length > 0) {
                return {
                    answer: `Thấu hiểu tâm trạng của ${Identity.pronouns.user}, ${Identity.pronouns.self} xin gợi ý những áng văn mang âm hưởng <b>${escapeHTML(parsedInput.mood)}</b>:`,
                    source: 'smart-recommendation',
                    meta: moodWorks.slice(0, 5)
                };
            }
        }
        const recommendationQuery = parsedInput.facetQuery || parsedInput.coreKeyword || '';
        const recommendation = await MocAI.invokeCapability('literature', 'recommend', [recommendationQuery, dispatchContext], {
            requestContext: dispatchContext.requestContext, context: dispatchContext, target: recommendationQuery
        }).catch(() => null);
        if (recommendation?.meta?.length) return recommendation;
    }

    const lookupTarget = dispatchContext.activeEntity?.name
        || dispatchContext.activeEntity?.title
        || parsedInput.coreKeyword
        || parsedInput.raw;
    let workInfo;
    try {
        workInfo = await MocAI.invokeCapability('literature', 'getWorkInfo', [lookupTarget, dispatchContext], {
            requestContext: dispatchContext.requestContext, context: dispatchContext, target: lookupTarget
        });
    } catch (err) {
        errorLog('Không lấy được work info:', err);
        return null;
    }
    if (!workInfo?.ok || !workInfo.record) return null;

    const work = { ...workInfo.record, ...(workInfo.detail || {}) };
    const fullText = (work.content || work.desc || work.description || '');
    const hasStructuredStudySections = /<h[1-6]\b[^>]*>\s*(?:I|II|III|IV)\s*\./i.test(fullText);
    const isPoetryWork = !hasStructuredStudySections && (
        work.loai_hinh === 'thi-ca'
        || (Array.isArray(work.the_loai) && work.the_loai.some(genre =>
            typeof genre === 'string' && /\btho\b/i.test(normalizeMocQueryText(genre))
        ))
    );
    const focus = dispatchContext.focus || parsedInput.focus || 'general';
    const understanding = dispatchContext.understanding || parsedInput.understanding || null;

    // Mộc chỉ gọi năng lực phân tích một lần. Năng lực này đã tích hợp
    // Khúc Tán Thưởng và Lời Gợi Mở; gọi riêng hai năng lực đó ở đây sẽ
    // lặp tính toán và lặp nội dung trong cùng một báo cáo.
    const [analysis, symbols, relatedInfo] = await Promise.all([
        MocAI.invokeCapability('analysis', 'analyze', [work, {
            focus,
            question: parsedInput.raw,
            understanding,
            activeEntity: work,
            runCapabilityOnce: (capabilityId, methodName, target, execute) =>
                runMocSyncTaskOnce(dispatchContext, capabilityId, methodName, target, execute)
        }], {
            requestContext: dispatchContext.requestContext,
            context: dispatchContext,
            target: [work.id || work.title, focus, parsedInput.raw].join('|')
        }).catch(err => {
            console.warn('[PIPELINE] Năng lực phân tích lỗi:', err);
            return { answer: 'Cần thêm thời gian để phân tích văn bản.' };
        }),
        (isPoetryWork && MocCapabilityMap['poetics']?.extractSymbols && fullText)
            ? MocAI.invokeCapability('poetics', 'extractSymbols', [fullText, 3], {
                requestContext: dispatchContext.requestContext, context: dispatchContext, target: work.id || work.title
            }).catch(() => [])
            : Promise.resolve([]),
        (MocCapabilityMap['knowledge']?.findRelated && work.id)
            ? MocAI.invokeCapability('knowledge', 'findRelated', [work.id, dispatchContext], {
                requestContext: dispatchContext.requestContext,
                context: dispatchContext,
                target: work.id
            }).catch(() => null)
            : Promise.resolve(null)
    ]);

    // Bổ sung liên kết tác phẩm theo nhãn cảm xúc đã có trong hồ sơ.
    // Chỉ dùng dữ liệu DataHub; không suy diễn quan hệ khi không có nhãn chung.
    let relatedByMood = [];
    const primaryMood = Array.isArray(work.cam_xuc)
        ? work.cam_xuc.find(value => typeof value === 'string' && value.trim())
        : '';
    if (primaryMood) {
        try {
            const moodWorks = await MocAI.invokeCapability('system:data-hub', 'getWorksByMood', [primaryMood], {
                requestContext: dispatchContext.requestContext,
                context: dispatchContext,
                target: primaryMood
            });
            relatedByMood = (Array.isArray(moodWorks) ? moodWorks : [])
                .filter(item => item && (!work.id || item.id !== work.id))
                .slice(0, 3);
        } catch (error) {
            debugLog('[PIPELINE] Không lấy được liên kết cảm xúc:', error);
        }
    }

    const attribution = sanitizeHTML(buildWorkAttributionNote(work));
    let report = `${attribution} ${Identity.pronouns.self} xin trình bày một số góc nhìn dựa trên hồ sơ và văn bản hiện có:\n\n`;
    report += `<div style="margin-bottom:15px;"><b>1. Năng lực phân tích tổng hợp của Mộc:</b><br>${sanitizeHTML(analysis?.answer || 'Chưa có đủ dữ liệu để phân tích.')}</div>`;

    if (Array.isArray(symbols) && symbols.length > 0) {
        const symbolSummary = symbols.slice(0, 3).map(item => {
            const keyword = typeof item?.keyword === 'string' ? item.keyword : '';
            const meaning = typeof item?.mean === 'string' ? item.mean : '';
            return keyword ? `<b>${escapeHTML(keyword)}</b>${meaning ? ` — ${escapeHTML(meaning)}` : ''}` : '';
        }).filter(Boolean).join('; ');
        if (symbolSummary) {
            report += `<div style="margin-bottom:15px;"><b>4. Biểu tượng và điển cố có trong văn bản:</b><br>${sanitizeHTML(symbolSummary)}.</div>`;
        }
    }

    if (relatedByMood.length > 0) {
        const relatedTitles = relatedByMood
            .map(item => escapeHTML(item.title || item.name || ''))
            .filter(Boolean);
        if (relatedTitles.length > 0) {
            report += `<div style="margin-bottom:15px;"><b>Liên kết cảm xúc (${escapeHTML(primaryMood)}):</b><br>Các tác phẩm cùng mang nhãn cảm xúc này: <i>${relatedTitles.join(', ')}</i>.</div>`;
        }
    }
    else if (Array.isArray(relatedInfo?.meta) && relatedInfo.meta.length > 0
        && typeof relatedInfo.answer === 'string' && relatedInfo.answer.trim()) {
        report += `<div style="margin-bottom:15px;"><b>Mạng lưới quan hệ:</b><br>${sanitizeHTML(relatedInfo.answer)}</div>`;
    }

    return {
        answer: report,
        detail: 'Phân tích đa chiều do Mộc điều phối; các nhận định được giới hạn theo dữ liệu và văn bản đã truy xuất.',
        source: 'master-pipeline',
        meta: [work, ...(relatedByMood.length > 0 ? relatedByMood : (Array.isArray(relatedInfo?.meta) ? relatedInfo.meta : []))],
        evidenceText: [work.title, work.author, stripHtml(fullText)].filter(value => typeof value === 'string' && value.trim()).join(' '),
        capabilityInsights: {
            focus,
            symbolCount: Array.isArray(symbols) ? symbols.length : 0,
            relatedMoodCount: relatedByMood.length,
            relationSource: relatedByMood.length > 0 ? 'data-hub:mood' : (relatedInfo?.source || null),
        },
        agentInsights: { // Trường tương thích với consumer cũ.
            focus,
            symbolCount: Array.isArray(symbols) ? symbols.length : 0,
            relatedMoodCount: relatedByMood.length,
        }
    };
}

// =====================================================================
// PHẦN 5: XỬ LÝ CÂU HỎI NGẮN (FACTOID)
// =====================================================================
/**
 * Xử lý các câu hỏi dạng Factoid (trả lời ngắn gọn).
 *
 * @private
 * @param {Object} parsedInput - Kết quả từ SmartInputParser.parse()
 * @returns {Promise<Object|null>}
 */
async function handleFactoid(parsedInput, dispatchContext = {}) {
    let result = null;
    const norm = parsedInput.normalized;
    const keyword = parsedInput.coreKeyword;

    // -----------------------------------------------------------------
    // 5.1. Phân loại câu hỏi
    // -----------------------------------------------------------------
    try {
        if (parsedInput.intent === 'find-authors-by-nationality') {
            result = await MocAI.invokeCapability('knowledge', 'findAuthorsByNationality', [parsedInput.facetQuery || keyword, dispatchContext], {
                requestContext: dispatchContext.requestContext, context: dispatchContext, target: parsedInput.facetQuery || keyword
            });
        } else if (parsedInput.intent === 'find-authors-by-style') {
            result = await MocAI.invokeCapability('knowledge', 'findAuthorsByStyle', [parsedInput.facetQuery || keyword, dispatchContext], {
                requestContext: dispatchContext.requestContext, context: dispatchContext, target: parsedInput.facetQuery || keyword
            });
        } else if (parsedInput.intent === 'list-author-works') {
            result = await MocAI.invokeCapability('knowledge', 'listAuthorWorks', [keyword, dispatchContext], {
                requestContext: dispatchContext.requestContext, context: dispatchContext, target: keyword
            });
        } else if (norm.includes('ai viet') || norm.includes('tac gia') || /(?:^|\s)cua ai(?:\s+(?:v|vay|a|the|nhi))?$/.test(norm.trim())) {
            result = await MocAI.invokeCapability('literature', 'findAuthor', [keyword, dispatchContext], {
                requestContext: dispatchContext.requestContext, context: dispatchContext, target: keyword
            });
        } else if (norm.includes('tom tat') || norm.includes('noi dung')) {
            result = await MocAI.invokeCapability('literature', 'summarize', [keyword, dispatchContext], {
                requestContext: dispatchContext.requestContext, context: dispatchContext, target: keyword
            });
        } else if (norm.includes('la ai') || norm.includes('la gi')) {
            result = await MocAI.invokeCapability('poetics', 'explainSymbol', [keyword, dispatchContext], {
                requestContext: dispatchContext.requestContext, context: dispatchContext, target: keyword
            });
        }
    } catch (err) {
        errorLog('Lỗi xử lý factoid:', err);
        return null;
    }

    // -----------------------------------------------------------------
    // 5.2. Bổ sung meta nếu thiếu
    // -----------------------------------------------------------------
    if (result) {
        if (!result.meta || result.meta.length === 0) {
            try {
                const searchRes = await MocAI.invokeCapability('system:search', 'search', [keyword], { requestContext: dispatchContext.requestContext, target: keyword });
                if (searchRes.length > 0) {
                    const meta = await MocAI.invokeCapability('system:data-hub', 'getMetadata', [searchRes[0].id], { requestContext: dispatchContext.requestContext, target: searchRes[0].id });
                    if (meta && meta.data) {
                        result.meta = [meta.data];
                    }
                }
            } catch (err) {
                console.warn('[FACTOID] Bổ sung meta lỗi:', err);
            }
        }
        return normalizeResult(result, 'factoid');
    }
    return null;
}

// =====================================================================
// PHẦN 6: DISPATCH CÁC CAPABILITY ĐƯỢC REGISTRY CÔNG BỐ
// =====================================================================

function detectRegisteredCapabilityTask(parsedInput, dispatchContext = {}) {
    // Genre-definition questions must be routed before generic entity lookup,
    // even when the parser classifies them as a general question.
    const text = typeof parsedInput?.normalized === 'string' && parsedInput.normalized.trim()
        ? parsedInput.normalized
        : (typeof parsedInput?.raw === 'string' ? parsedInput.raw : '');
    if (!text) return null;
    const candidates = [text, parsedInput?.raw].filter(value => typeof value === 'string' && value.trim());
    const normalizedCandidates = candidates.map(value => normalizeMocQueryText(value).replace(/[\s?!.,;:]+$/g, '').trim());
    const normalized = normalizedCandidates[0] || normalizeMocQueryText(text);
    if (normalizedCandidates.some(value => /\bthe loai\b/.test(value) && /\bla gi\b/.test(value))) {
        return { capabilityId: 'literature', task: 'define-genre' };
    }
    if (!parsedInput?.isFactoid && !['factoid', 'search'].includes(parsedInput?.intent)) return null;
    if (normalized.endsWith(' la ai')) {
        const characterInfo = MocCapabilityRegistry.getCapabilityInfo('character');
        const characterTask = typeof characterInfo?.specialDetector === 'function'
            ? characterInfo.specialDetector(text, dispatchContext)
            : null;
        if (typeof characterTask === 'string'
            && MocCapabilityRegistry.getMethodName('character', characterTask)) {
            return { capabilityId: 'character', task: characterTask };
        }
        if (MocCapabilityRegistry.getMethodName('knowledge', 'find-author-info')) {
            return { capabilityId: 'knowledge', task: 'find-author-info' };
        }
    }
    if (normalized.includes('the loai')
        && normalized.endsWith(' la gi')
        && MocCapabilityRegistry.getMethodName('literature', 'define-genre')) {
        return { capabilityId: 'literature', task: 'define-genre' };
    }

    for (const capabilityId of MocCapabilityRegistry.getAllCapabilityIds()) {
        const info = MocCapabilityRegistry.getCapabilityInfo(capabilityId);
        if (typeof info?.specialDetector !== 'function') continue;
        try {
            const task = info.specialDetector(text, dispatchContext);
            if (typeof task === 'string'
                && MocCapabilityRegistry.getMethodName(capabilityId, task)) {
                return { capabilityId, task };
            }
        } catch (error) {
            debugLog('Special detector ignored:', capabilityId, error);
        }
    }
    return null;
}

/**
 * Gọi capability theo metadata của MocCapabilityRegistry thay vì hard-code tên method.
 * @param {Object} parsedInput
 * @returns {Promise<Object|null>}
 */
async function dispatchRegisteredCapabilityIntent(parsedInput, dispatchContext = {}) {
    const task = parsedInput?.intent;
    if (typeof task !== 'string' || !task.trim() || task === 'search') return null;

    const taskDefinition = MocTaskRegistry.getTaskInfo(task);
    const taskRoute = MocTaskRegistry.getTaskRoute(task);
    if (!taskDefinition || !taskRoute) return null;
    const capabilityKey = taskRoute.capabilityId;
    const methodName = taskRoute.methodName;
    const capability = MocCapabilityMap[capabilityKey];
    const handler = capability && methodName ? capability[methodName] : null;

    if (!capabilityKey || typeof handler !== 'function') {
        errorLog(`Không tìm thấy handler cho task "${task}" trong MocTaskRegistry.`);
        return {
            answer: 'Tính năng này hiện chưa có bộ xử lý khả dụng.',
            detail: `Task: ${task}.`,
            source: 'error',
            meta: []
        };
    }

    const resolvedName = dispatchContext.activeEntity?.name
        || dispatchContext.activeEntity?.title
        || parsedInput.resolvedEntity?.name
        || parsedInput.resolvedEntity?.title
        || '';
    const query = task === 'list-author-works'
        && dispatchContext.activeEntity?.group === 'ky-tai'
        ? dispatchContext.activeEntity.id
        : (resolvedName
            && ['get-historical-context', 'translate-work', 'get-character-info'].includes(task)
            ? resolvedName
            : (parsedInput.facetQuery || parsedInput.coreKeyword || parsedInput.raw || ''));

    try {
        const rawResult = await MocAI.invokeTask(task, [query, dispatchContext], {
            requestContext: dispatchContext.requestContext, context: dispatchContext, target: query
        });
        if (!rawResult) {
            return {
                answer: 'Năng lực chưa tìm được kết quả phù hợp trong dữ liệu hiện có.',
                detail: '',
                source: capabilityKey,
                meta: []
            };
        }
        return normalizeResult(rawResult, capabilityKey);
    } catch (error) {
        errorLog(`Năng lực "${capabilityKey}" xử lý tác vụ "${task}" lỗi:`, error);
        return {
            answer: 'Năng lực hiện chưa thể hoàn tất yêu cầu này.',
            detail: error?.message || 'Lỗi xử lý nội bộ.',
            source: 'error',
            meta: []
        };
    }
}

// =====================================================================
// PHẦN 6: XỬ LÝ ĐẦU VÀO HỢP NHẤT (UNIFIED HANDLER)
// =====================================================================
/**
 * Xử lý chính — được gọi từ MasterAI.dispatch và processQuery.
 *
 * @private
 * @param {string} rawQuery
 * @returns {Promise<Object>} Kết quả chuẩn
 */
let sharedRagEngine = null;

async function internalHandle(rawQuery, options = {}) {
    const safeQuery = String(rawQuery ?? '').trim();
    // Do not parse, route, or persist work for an already-cancelled request.
    if (options?.signal?.aborted
        || (typeof options?.isCurrent === 'function' && !options.isCurrent())) {
        return { answer: '', source: 'moc-rag-cancelled', meta: [] };
    }
    const saveTurn = result => {
        const current = !options.signal?.aborted
            && (typeof options.isCurrent !== 'function' || options.isCurrent());
        if (!current) return false;
        requestContext.stage = 'output';
        const evidenceIds = Array.isArray(result?.meta)
            ? [...new Set(result.meta.map(item => item?.id).filter(id => typeof id === 'string' && id.trim()))]
            : [];
        if (evidenceIds.length) {
            requestContext.evidence.set(result?.source || 'retrieved', evidenceIds);
        }
        requestContext.output = {
            source: result?.source || null,
            hasAnswer: typeof result?.answer === 'string' && Boolean(result.answer.trim()),
            evidenceIds
        };
        requestContext.trace.push({
            stage: 'output',
            status: 'completed',
            source: requestContext.output.source,
            evidenceCount: evidenceIds.length
        });
        return options.deferMemoryWrite === true ? true : createMocServiceContext(requestContext).memory.saveTurn(
            safeQuery,
            result,
            requestContext.activeEntity?.id ? { targetEntity: requestContext.activeEntity } : {}
        );
    };
    if (!safeQuery) {
        return {
            answer: 'Hãy nhập câu hỏi trước khi tra cứu.',
            detail: '',
            source: 'empty',
            meta: []
        };
    }

    // -----------------------------------------------------------------
    // BƯỚC 1: Phân tích input
    // -----------------------------------------------------------------
    const requestContext = options?.requestContext || createMocRequestContext(safeQuery, { signal: options?.signal });
    if (options?.signal && !requestContext.signal) requestContext.signal = options.signal;
    const reusedParsed = options?.parsedInput
        && typeof options.parsedInput === 'object'
        && options.parsedInput.raw === safeQuery
        ? options.parsedInput
        : null;
    const mocServices = createMocServiceContext(requestContext);
    const inputOptions = {
        requestContext,
        mocServices,
        memoryData: mocServices.memory.getData()
    };
    const parsed = reusedParsed || MocAI.invokeCapabilitySync('system:moc-input', 'parse', [safeQuery, inputOptions], {
        requestContext, target: safeQuery
    });
    const understanding = options?.understanding || parsed.understanding
        || MocAI.invokeCapabilitySync('system:moc-input', 'analyze', [safeQuery, inputOptions], {
            requestContext, target: safeQuery
        });
    // Resolve follow-up references from Mộc's persisted turn history before ambiguity guards.
    const memoryReference = typeof mocServices.memory?.resolveContext === 'function'
        ? mocServices.memory.resolveContext(safeQuery)
        : null;
    // A typed, verified reference from InputUnderstanding outranks the generic
    // memory entity. This prevents "tác giả này" from being overwritten by a
    // different author that happened to appear first in a broad result list.
    const understoodTargetId = understanding.reference?.resolved
        && typeof understanding.reference.primaryId === 'string'
        ? understanding.reference.primaryId
        : null;
    const contextualTargetId = understoodTargetId || memoryReference?.targetEntity || null;
    if (contextualTargetId) {
        const memoryEntity = EntityExtractor.resolveEntity(contextualTargetId, { mocServices });
        if (memoryEntity) {
            parsed.resolvedEntity = memoryEntity;
            parsed.coreKeyword = memoryEntity.name || memoryEntity.title || parsed.coreKeyword;
            if (isAuthorWorksRequest(safeQuery) && memoryEntity.group === 'ky-tai') {
                parsed.intent = 'list-author-works';
                parsed.isFactoid = true;
                parsed.isDeepQuery = false;
                parsed.facetQuery = memoryEntity.name || memoryEntity.title;
            }
            understanding.reference = {
                ...(understanding.reference || {}),
                resolved: true,
                primaryId: contextualTargetId,
                primaryEntity: memoryEntity
            };
            requestContext.activeEntity = memoryEntity;
        }
    }
    requestContext.parsedInput = parsed;

    const semanticEntities = Array.isArray(understanding.entities)
        ? understanding.entities
        : (Array.isArray(understanding.semanticAxis?.entities) ? understanding.semanticAxis.entities : []);
    const explicitAuthors = Array.isArray(understanding.entities?.authors)
        ? understanding.entities.authors
        : semanticEntities.filter(entity =>
            entity && typeof entity === 'object'
            && (entity.type === 'author' || entity.group === 'ky-tai'
                || String(entity.id || '').startsWith('tac-gia')
                || String(entity.id || '').startsWith('author-'))
        );
    if (!parsed.resolvedEntity && explicitAuthors.length === 1) {
        const explicitAuthor = explicitAuthors[0];
        if (typeof explicitAuthor?.id === 'string' && explicitAuthor.id.trim()) {
            parsed.resolvedEntity = {
                ...explicitAuthor,
                id: explicitAuthor.id,
                group: explicitAuthor.group || 'ky-tai',
                name: explicitAuthor.name || explicitAuthor.title || explicitAuthor.id
            };
            if (isAuthorWorksRequest(safeQuery)) {
                parsed.intent = 'list-author-works';
                parsed.isFactoid = true;
                parsed.isDeepQuery = false;
                parsed.coreKeyword = parsed.resolvedEntity.name;
                parsed.facetQuery = parsed.resolvedEntity.name;
            }
        }
    }

    requestContext.understanding = understanding;
    requestContext.stage = 'understood';
    requestContext.trace.push({ stage: 'understanding', status: 'completed', intent: understanding.intent || parsed.intent || null });

    // Tầng hiểu đầu vào có quyền yêu cầu làm rõ trước khi Mộc gọi năng lực/RAG.
    if (!parsed.resolvedEntity && understanding.reference?.resolved && understanding.reference?.primaryId) {
        const refEntity = understanding.reference.primaryEntity
            || EntityExtractor.resolveEntity(understanding.reference.primaryId, { mocServices: createMocServiceContext(requestContext) });
        if (refEntity) {
            parsed.coreKeyword = refEntity.name || refEntity.title || parsed.coreKeyword;
            parsed.resolvedEntity = refEntity;
        }
    }

    if (isAuthorWorksRequest(safeQuery)
        && (!parsed.resolvedEntity?.id || parsed.resolvedEntity.group !== 'ky-tai')) {
        requestContext.trace.push({
            stage: 'answer-reconciliation',
            status: 'fallback',
            reason: 'author-reference-not-found-in-input-or-memory'
        });
        return makeUnanswerableMocResult(safeQuery);
    }

    const normalizedQuestion = normalizeRouteText(safeQuery);
    const hasResolvedContext = Boolean(options?.activeEntity?.id || requestContext?.activeEntity?.id
        || (understanding.reference?.resolved && understanding.reference?.primaryId));
    if (!hasResolvedContext && /^(?:bai tho nay|bai nay|tac pham nay|nhan vat nay)$/.test(normalizedQuestion)) {
        return {
            answer: 'Câu hỏi chưa xác định được đối tượng tham chiếu. Bạn hãy nêu tên bài thơ hoặc tác phẩm cần hỏi.',
            detail: 'Tuyến: Clarification · Thiếu đối tượng tham chiếu.',
            source: 'dialogue-clarification',
            meta: [],
            understanding
        };
    }
    const catalogueWorks = [...new Map([
        ...(typeof mocServices.dataHub?.getAllWorks === 'function' ? mocServices.dataHub.getAllWorks() : []),
        ...(Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [])
    ].filter(work => work && typeof work === 'object' && work.id).map(work => [work.id, work])).values()];
    const authorLookupTypo = /(?:tac gai|tg) truyen kieu(?: la ai)?/.test(normalizedQuestion);
    const exactDisputedWork = catalogueWorks.find(work =>
        work?.authorshipStatus === 'disputed'
        && typeof work.title === 'string'
        && normalizedQuestion.includes(normalizeRouteText(work.title))
    );
    const asksForAuthor = /(?:ai viet|tac gia|nguoi viet|sang tac boi)/.test(normalizedQuestion);
    if (authorLookupTypo || (exactDisputedWork && asksForAuthor)) {
        const targetTitle = authorLookupTypo ? 'Truyện Kiều' : exactDisputedWork.title;
        const authorResult = await MocCapabilityMap.literature.findAuthor(targetTitle, {
            requestContext,
            mocServices
        });
        saveTurn(authorResult);
        return authorResult;
    }
    if (/^(?:luc bat|tho luc bat|tho tu do|tho duong luat)(?: la gi)?$/.test(normalizedQuestion)) {
        const genreResult = {
            answer: 'Chưa có mô tả chi tiết đủ căn cứ cho truy vấn thể loại này trong tuyến Hỏi Đạo hiện tại.',
            detail: 'Đây là nhãn thể loại, không phải tên nhân vật văn học.',
            source: 'knowledge',
            meta: []
        };
        saveTurn(genreResult);
        return genreResult;
    }
    const namedWorks = catalogueWorks.filter(work => {
        const title = typeof work?.title === 'string' ? normalizeRouteText(work.title) : '';
        return title.length >= 5 && normalizedQuestion.includes(title);
    });
    const comparisonIntent = /(?:so sanh|doi chieu|khac gi|giong gi|giong nhau|khac nhau|vs|versus)/.test(normalizedQuestion);
    if (namedWorks.length > 1 && !comparisonIntent) {
        return {
            answer: `Có nhiều tác phẩm được nhắc đến (${namedWorks.slice(0, 4).map(work => work.title).join(', ')}). Bạn muốn hỏi riêng tác phẩm nào, hay muốn so sánh chúng?`,
            detail: 'Tuyến: Clarification · Nhiều thực thể tác phẩm.',
            source: 'dialogue-clarification',
            meta: [],
            understanding
        };
    }
    const creativeRequest = /(?:sang tac|viet|lam|tao).{0,48}(?:bai tho|tho moi|bai van|truyen moi)/.test(normalizedQuestion);
    if (creativeRequest) {
        return {
            answer: 'Đây là yêu cầu sáng tác mới, không phải tra cứu tác phẩm có sẵn. Mộc hiện chưa có mô hình ngôn ngữ để tạo văn bản sáng tác tự do.',
            detail: 'Tuyến sáng tác mới; không gắn nhãn văn bản tạo mới thành trích dẫn.',
            source: 'creative-boundary',
            meta: [],
            understanding
        };
    }

    if ((understanding.route === 'Clarification' || understanding.intent === 'AMBIGUOUS_QUERY')
        && !memoryReference?.targetEntity) {
        const candidates = understanding.ambiguity?.competingEntities || [];
        const hasShorthandAmbiguity = (understanding.ambiguity?.reasons || []).includes('ambiguous-shorthand-token');
        const answer = understanding.correction?.isSelfAborted
            ? 'Được, ta dừng yêu cầu này tại đây.'
            : hasShorthandAmbiguity
                ? 'Cụm viết tắt hoặc ký hiệu trong câu có thể mang nhiều nghĩa. Bạn hãy viết rõ từ hoặc ký hiệu muốn hỏi.'
                : candidates.length > 1
                    ? `Có nhiều đối tượng phù hợp (${candidates.join(', ')}). Bạn muốn hỏi về đối tượng nào?`
                    : 'Câu hỏi còn thiếu đối tượng tham chiếu. Hãy nêu rõ tên tác phẩm, tác giả hoặc nhân vật.';
        return {
            answer,
            detail: `Tuyến: Clarification · Lý do: ${(understanding.ambiguity?.reasons || []).join(', ') || 'cần làm rõ'}`,
            source: 'dialogue-clarification',
            meta: [],
            understanding
        };
    }

    if (understanding.intent === 'OUT_OF_DOMAIN') {
        return {
            answer: `Yêu cầu thuộc nhóm ngoài phạm vi chuyên môn văn học của Văn Hiến (${understanding.subType || 'liên môn'}). Hệ thống không gán ghép dữ liệu văn học để trả lời.`,
            detail: 'Tuyến: Out-of-domain.',
            source: 'out-of-domain',
            meta: [],
            understanding
        };
    }

    if (understanding.intent === 'CORRECTION') {
        return {
            answer: 'Mộc đã ghi nhận yêu cầu điều chỉnh. Bạn hãy nêu rõ phần cần thay đổi hoặc đối tượng muốn hỏi lại.',
            detail: `Tuyến: Context update (${understanding.subType || 'correction'}).`,
            source: 'context-update',
            meta: [],
            understanding
        };
    }
    if (understanding.intent === 'GREETING') {
        const reply = understanding.subType === 'thanks'
            ? 'Không có gì. Mộc sẵn sàng tiếp tục hỗ trợ việc tra cứu và đọc hiểu văn chương.'
            : understanding.subType === 'farewell'
                ? 'Tạm biệt. Chúc Bạn có những giờ đọc sách bình yên.'
                : 'Chào Bạn. Mộc sẵn sàng cùng Bạn tra cứu, đọc hiểu và phân tích văn chương.';
        return { answer: reply, detail: 'Giao tiếp xã hội; không truy vấn RAG.', source: 'dialogue-social', meta: [], understanding };
    }
    if (understanding.intent === 'EMOTIONAL_SHARE' || understanding.intent === 'HELP_REQUEST') {
        const answer = understanding.intent === 'HELP_REQUEST'
            ? 'Bạn có thể nêu tên tác phẩm, đoạn thơ hoặc phần đang vướng mắc; Mộc sẽ hỗ trợ theo từng bước.'
            : 'Mộc đã ghi nhận cảm nhận của Bạn. Có thể tiếp tục từ một hình ảnh, chi tiết hoặc luận điểm cụ thể trong tác phẩm.';
        return { answer, detail: 'Đối thoại chia sẻ và hỗ trợ.', source: 'dialogue-empathy', meta: [], understanding };
    }
    if (understanding.intent === 'CREATIVE_WRITING') {
        return {
            answer: 'Đây là yêu cầu sáng tác mới, không phải trích dẫn tác phẩm có thật. Mộc hiện vận hành bằng quy tắc JavaScript và dữ liệu nội bộ, chưa có mô hình ngôn ngữ lớn để sáng tác tự do.',
            detail: 'Tuyến sáng tác mới; không gắn nhãn văn bản tạo mới thành trích dẫn.',
            source: 'creative-boundary',
            meta: [],
            understanding
        };
    }

    // Resolve references such as "tác phẩm này" against the previous turn.
    // SmartInputParser remains the single production intent classifier; memory
    // only supplies the missing entity name to the selected handler.
    const context = await MocAI.invokeCapability('system:moc-memory', 'resolveContext', [parsed.normalized], { requestContext, target: parsed.normalized });
    let contextualEntity = null;
    if (context && context.targetEntity) {
        contextualEntity = EntityExtractor.resolveEntity(context.targetEntity, { mocServices: createMocServiceContext(requestContext) })
            || (await MocAI.invokeCapability('system:data-hub', 'getMetadata', [String(context.targetEntity)], { requestContext, target: String(context.targetEntity) }))?.data
            || null;
        if (contextualEntity && typeof contextualEntity === 'object') {
            contextualEntity = {
                ...contextualEntity,
                id: contextualEntity.id || String(context.targetEntity),
                name: contextualEntity.name || contextualEntity.title || String(context.targetEntity),
                title: contextualEntity.title || contextualEntity.name || ''
            };
            parsed.coreKeyword = contextualEntity.name || contextualEntity.title || parsed.coreKeyword;
            parsed.resolvedEntity = contextualEntity;
            debugLog('Mộc restored conversational entity:', contextualEntity);
        }
    }

    debugLog('Parsed Input:', parsed);

    const dispatchContext = {
        parsed,
        understanding,
        focus: parsed.focus || 'general',
        activeEntity: parsed.resolvedEntity || understanding.reference?.primaryEntity || null,
        originalQuery: safeQuery,
        inputEnvelope: parsed.inputEnvelope || requestContext.input,
        requestContext,
        signal: options?.signal || requestContext.signal || null
    };
    if (dispatchContext.activeEntity?.id) {
        requestContext.activeEntity = dispatchContext.activeEntity;
    }
    if (isAuthorWorksRequest(safeQuery)) {
        if (dispatchContext.activeEntity?.group !== 'ky-tai') {
            requestContext.trace.push({
                stage: 'answer-reconciliation',
                status: 'fallback',
                reason: 'author-reference-unresolved'
            });
            return makeUnanswerableMocResult(safeQuery);
        }
        parsed.intent = 'list-author-works';
        parsed.isFactoid = true;
        parsed.isDeepQuery = false;
        parsed.coreKeyword = dispatchContext.activeEntity.name || dispatchContext.activeEntity.title;
        parsed.facetQuery = parsed.coreKeyword;
    }
    requestContext.stage = 'planning';
    requestContext.executionPlan = [{
        owner: 'moc',
        strategy: parsed.isDeepQuery ? 'multi-perspective'
            : parsed.isFactoid ? 'factoid'
                : parsed.intent === 'search' ? 'catalog-search'
                    : RagEngine.isQuestion(safeQuery, parsed) ? 'grounded-rag' : 'capability-guided',
        route: parsed.intent || 'unknown',
        capability: MocCapabilityRegistry.findCapabilityForTask(parsed.intent) || null,
        isFactoid: Boolean(parsed.isFactoid),
        isDeepQuery: Boolean(parsed.isDeepQuery)
    }];
    requestContext.trace.push({
        stage: 'planning',
        status: 'completed',
        owner: 'moc',
        strategy: requestContext.executionPlan[0].strategy,
        capability: requestContext.executionPlan[0].capability
    });

    // -----------------------------------------------------------------
    // BƯỚC 2: Mộc xử lý ưu tiên gợi ý theo cảm xúc để không bị generic
    // search/recommend capability chiếm tuyến và lặp truy vấn DataHub.
    if (parsed.intent === 'recommend' && parsed.mood) {
        const moodRecommendation = await runMultiPerspectivePipeline(parsed, dispatchContext);
        if (moodRecommendation?.source === 'smart-recommendation') {
            saveTurn(moodRecommendation);
            return moodRecommendation;
        }
    }

    // BƯỚC 3: Dispatch capability chuyên trách qua MocCapabilityRegistry
    // -----------------------------------------------------------------
    const detectedCapability = detectRegisteredCapabilityTask(parsed, dispatchContext);
    const registeredInput = detectedCapability
        ? { ...parsed, intent: detectedCapability.task }
        : parsed;
    const registeredCapabilityResult = await dispatchRegisteredCapabilityIntent(registeredInput, dispatchContext);
    if (registeredCapabilityResult) {
        saveTurn(registeredCapabilityResult);
        return registeredCapabilityResult;
    }

    if (parsed.intent === 'compare' && MocCapabilityMap['comparison']?.compare) {
        const result = await MocAI.invokeCapability('comparison', 'compare', [safeQuery, dispatchContext], {
            requestContext: dispatchContext.requestContext, context: dispatchContext, target: safeQuery
        });
        if (result?.answer && Array.isArray(result.meta) && result.meta.length >= 2) {
            const normalized = normalizeResult(result, 'comparison');
            saveTurn(normalized);
            return normalized;
        }
    }

    if (understanding.intent === 'POETICS_ANALYSIS' && MocCapabilityMap['poetics']?.explainSymbol) {
        const result = await MocAI.invokeCapability('poetics', 'explainSymbol', [safeQuery, dispatchContext], {
            requestContext: dispatchContext.requestContext, context: dispatchContext, target: safeQuery
        });
        if (result?.answer && !result.answer.startsWith('Hiện chưa tìm thấy')) {
            const normalized = normalizeResult(result, 'poetics');
            saveTurn(normalized);
            return normalized;
        }
    }

    // -----------------------------------------------------------------
    // BƯỚC 3: Nếu là Factoid → xử lý nhanh
    // -----------------------------------------------------------------
    if (parsed.isFactoid) {
        const factoidResult = await handleFactoid(parsed, dispatchContext);
        if (factoidResult) {
            saveTurn(factoidResult);
            return factoidResult;
        }
    }

    // -----------------------------------------------------------------
    // BƯỚC 4: Nếu là Deep Query → chạy pipeline đa chiều
    // -----------------------------------------------------------------
    if (parsed.isDeepQuery || (parsed.resolvedEntity && ['ending', 'opening', 'stanza', 'rhetoric'].includes(dispatchContext.focus))) {
        const pipelineResult = await runMultiPerspectivePipeline(parsed, dispatchContext);
        if (pipelineResult) {
            saveTurn(pipelineResult);
            return pipelineResult;
        }
    }

    // -----------------------------------------------------------------
    // Native RAG is a route owned by Mộc, not a second orchestration layer.
    const hasResolvedFollowUp = Boolean(contextualEntity?.id || parsed.resolvedEntity?.id);
    const sourceVerificationSignal = /(?:nguon nao xac nhan|nguon nao chung minh|bang chung truc tiep|kiem tra lai cau tra loi|ban co chac khong)/.test(
        normalizeMocQueryText(safeQuery)
    );
    if (understanding.intent === 'SOURCE_VERIFICATION'
        || sourceVerificationSignal
        || hasResolvedFollowUp
        || RagEngine.isQuestion(safeQuery, parsed)) {
        try {
            const previousEntity = context?.targetEntity
                ? EntityExtractor.resolveEntity(context.targetEntity, { mocServices: createMocServiceContext(requestContext) })
                : null;
            const inputAmbiguous = understanding.ambiguity?.detected === true;
            const understoodEntity = inputAmbiguous ? null : (
                parsed.resolvedEntity
                || understanding.reference?.primaryEntity
                || (understanding.reference?.primaryId
                    ? EntityExtractor.resolveEntity(understanding.reference.primaryId, {
                        mocServices: createMocServiceContext(requestContext)
                    })
                    : null)
            );
            const activeEntity = inputAmbiguous
                ? null
                : (understoodEntity || previousEntity || requestContext.activeEntity || null);
            const inputEntityGroups = understanding.entities && typeof understanding.entities === 'object'
                ? ['works', 'authors', 'characters', 'genres', 'eras', 'all'].flatMap(key =>
                    Array.isArray(understanding.entities[key]) ? understanding.entities[key] : [])
                : [];
            const semanticEntities = Array.isArray(understanding.semanticAxis?.entities)
                ? understanding.semanticAxis.entities : [];
            const inputEntities = [...inputEntityGroups, ...semanticEntities]
                .filter(entity => entity && typeof entity === 'object' && !Array.isArray(entity))
                .map(entity => ({
                    id: typeof entity.id === 'string' ? entity.id : null,
                    name: typeof (entity.name || entity.title) === 'string' ? (entity.name || entity.title) : '',
                    group: typeof entity.group === 'string' ? entity.group : null,
                    type: typeof entity.type === 'string' ? entity.type : null
                }))
                .filter(entity => entity.id || entity.name)
                .filter((entity, index, list) => list.findIndex(item =>
                    (entity.id && item.id === entity.id)
                    || (!entity.id && !item.id && normalizeMocQueryText(item.name) === normalizeMocQueryText(entity.name))
                ) === index)
                .slice(0, 12);
            const inputCoreQuery = typeof parsed.facetQuery === 'string' && parsed.facetQuery.trim()
                ? parsed.facetQuery.trim()
                : (typeof parsed.coreKeyword === 'string' ? parsed.coreKeyword.trim() : '');
            const ragContext = {
                // Keep the original request unchanged so exact ID/path resolution still sees it.
                retrievalQuery: safeQuery,
                coreKeyword: parsed.coreKeyword || '',
                facetQuery: inputCoreQuery,
                normalizedQuery: parsed.normalized || understanding.normalized || '',
                inputIntent: ['SOURCE_VERIFICATION', 'COMPARISON_ARGUMENT', 'LITERARY_ANALYSIS', 'POETICS_ANALYSIS'].includes(understanding.intent)
                    ? understanding.intent
                    : (parsed.intent || understanding.intent || ''),
                inputFocus: parsed.focus || parsed.subType || understanding.subType || '',
                inputReference: understanding.reference || null,
                inputAmbiguity: understanding.ambiguity || null,
                inputEntities,
                conversationContext: activeEntity
                    ? `Đối tượng đầu vào đã nhận diện: "${activeEntity.name || activeEntity.title || activeEntity.id}" (ID: ${activeEntity.id || 'chưa có'}).`
                    : '',
                targetEntity: activeEntity?.id
                    ? {
                        id: activeEntity.id,
                        name: activeEntity.name || activeEntity.title || '',
                        title: activeEntity.title || activeEntity.name || ''
                    }
                    : null,
                previousQuery: context?.previousQuery || null,
                entities: [...inputEntities, ...(Array.isArray(context?.entities) ? context.entities : [])]
            };
            const ragResult = await MocAI.invokeCapability('system:moc-rag', 'ask', [safeQuery, {
                onProgress: options?.onProgress,
                signal: options?.signal,
                resolveConversationContext: () => ragContext,
                requestContext,
                invokeCapability: (capabilityId, methodName, args, invocationOptions = {}) =>
                    MocAI.invokeCapability(capabilityId, methodName, args, {
                        ...invocationOptions,
                        requestContext
                    })
            }], { requestContext, target: safeQuery });
            // Preserve cancellation as a control-flow result. Normalizing an empty
            // cancelled answer would turn it into a misleading generic error card.
            if (options?.signal?.aborted || ragResult?.source === 'moc-rag-cancelled'
                || (typeof options?.isCurrent === 'function' && !options.isCurrent())) {
                return { answer: '', source: 'moc-rag-cancelled', meta: [] };
            }
            const normalizedRag = normalizeResult(ragResult, 'moc-rag');
            saveTurn(normalizedRag);
            return normalizedRag;
        } catch (error) {
            if (options?.signal?.aborted || error?.name === 'AbortError') {
                return { answer: '', source: 'moc-rag-cancelled', meta: [] };
            }
            errorLog('Native RAG không khả dụng:', error);
            const fallback = {
                answer: 'Mộc chưa thể hoàn tất việc đối chiếu dữ liệu nội bộ. Hệ thống không tự tạo câu trả lời thay cho bằng chứng còn thiếu.',
                detail: error?.message || 'Lỗi RAG nội bộ.',
                source: 'moc-rag-error',
                meta: []
            };
            saveTurn(fallback);
            return fallback;
        }
    }

    // BƯỚC 6: Fallback — Capability-Guided Search (giữ source ID cũ để tương thích)
    // -----------------------------------------------------------------
    let results = [];
    try {
        const searchHits = (await MocAI.invokeCapability('system:search', 'search', [parsed.coreKeyword], {
                requestContext, target: parsed.coreKeyword
            })).filter(r => Number.isFinite(r.score) && r.score >= 500);
            results = (await Promise.all(searchHits.map(async hit =>
                (await MocAI.invokeCapability('system:data-hub', 'getMetadata', [hit.id], {
                    requestContext, target: hit.id
                }))?.data
            ))).filter(Boolean);
    } catch (err) {
        console.warn('[MASTER] Search lỗi:', err);
    }

    if (results.length === 0 && parsed.mood) {
        try {
            results = await MocAI.invokeCapability('system:data-hub', 'getWorksByMood', [parsed.mood], {
                requestContext, target: parsed.mood
            });
        } catch (err) {
            console.warn('[MASTER] Mood search lỗi:', err);
        }
    }

    let commentary = '';

    if (results.length === 1) {
        // Có 1 kết quả → Mộc gọi năng lực Khúc Tán Thưởng lấy quick comment
        // (Trước đây: MocCapabilityMap['praiser'].getQuickHighlight — không tồn tại
        //  → giữ method getQuickComment theo contract hiện hành).
        let highlight = '';
        try {
            highlight = await MocAI.invokeCapability('khuc-tan-thuong', 'getQuickComment', [results[0]], {
                requestContext, context: dispatchContext, target: results[0].id || results[0].title
            });
        } catch (err) {
            highlight = 'Đây là một áng văn đáng để dừng lại.';
        }
        commentary = `Tàng thư chỉ lưu giữ một dấu tích trọn vẹn nhất là `
            + `<b>"${escapeHTML(results[0].title)}"</b>. ${highlight}`;
    } else if (results.length > 1) {
        // Nhiều kết quả → Mộc gọi năng lực so sánh tìm điểm chung
        let commonThread = '';
        try {
            commonThread = await MocAI.invokeCapability('comparison', 'findCommonThread', [results], {
                requestContext, context: dispatchContext,
                target: results.map(item => item?.id || item?.title || '').join('|')
            });
        } catch (err) {
            commonThread = 'Dù khác biệt về phong cách, tất cả đều là những viên ngọc quý của văn học.';
        }
        commentary = `Ta đã tìm thấy <b>${results.length} áng văn</b> hữu duyên với từ khóa của bạn. ${commonThread}`;
    } else {
        // Không có bằng chứng phù hợp: từ chối đoán thay vì gợi ý ngẫu nhiên một tác phẩm không liên quan.
        commentary = `Chưa tìm thấy dữ liệu đủ phù hợp để trả lời câu hỏi: <i>"${escapeHTML(safeQuery)}"</i>. Hệ thống không tự chọn tác phẩm khác để thay thế.`;
        results = [];
    }

    // -----------------------------------------------------------------
    // BƯỚC 6: Trả kết quả cuối cùng
    // -----------------------------------------------------------------
    const finalResult = {
        answer: commentary,
        source: 'agent-guided-search',
        meta: results.slice(0, 5)
    };
    saveTurn(finalResult);
    return finalResult;
}

// =====================================================================
// PHẦN 7: PUBLIC API — MASTER AI
// =====================================================================
const requestVersions = new WeakMap();
const requestControllers = new WeakMap();
const systemModules = new Map();
let systemFootprintCache = null;

function validateMocSystemModules() {
    // Test-only fixtures must not contaminate the production system audit.
    const records = [...systemModules.values()].filter(record =>
        typeof record.path === 'string'
        && record.path.trim()
        && !record.path.replace(/\\/g, '/').startsWith('tests/')
    );
    const byId = new Map(records.map(record => [record.id, record]));
    const errors = [];
    const invalidModules = new Set();

    for (const record of records) {
        if (!record.instance || (typeof record.instance !== 'object' && typeof record.instance !== 'function')) {
            errors.push(`Module "${record.id}" không có instance hợp lệ.`);
            invalidModules.add(record.id);
        }
        for (const method of record.methods) {
            if (typeof record.instance?.[method] !== 'function') {
                errors.push(`Module "${record.id}" khai báo method không tồn tại: ${method}.`);
                invalidModules.add(record.id);
            }
        }
        for (const dependencyId of record.dependencies) {
            const dependency = systemModules.get(dependencyId);
            if (!dependency) {
                errors.push(`Module "${record.id}" thiếu dependency: ${dependencyId}.`);
                invalidModules.add(record.id);
            } else if (!dependency.path || dependency.path.replace(/\\/g, '/').startsWith('tests/')) {
                errors.push(`Module "${record.id}" phụ thuộc vào module không thuộc production: ${dependencyId}.`);
                invalidModules.add(record.id);
            }
        }
    }

    const visitState = new Map();
    const visit = (id, trail = []) => {
        const state = visitState.get(id) || 0;
        if (state === 2) return;
        if (state === 1) {
            const cycle = [...trail, id].join(' → ');
            errors.push('Phát hiện chu trình dependency hệ thống: ' + cycle);
            invalidModules.add(id);
            return;
        }
        visitState.set(id, 1);
        const record = byId.get(id);
        for (const dependencyId of record?.dependencies || []) {
            if (byId.has(dependencyId)) visit(dependencyId, [...trail, id]);
        }
        visitState.set(id, 2);
    };
    for (const id of byId.keys()) visit(id);

    return {
        ok: errors.length === 0,
        totalModules: records.length,
        invalidModules: [...invalidModules],
        errors
    };
}

function isSuccessfulModuleOutcome(value) {
    if (value === false) return false;
    if (value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, 'ok')) {
        return value.ok === true;
    }
    return true;
}

const mocInputService = Object.freeze({
    parse(input, options = {}) {
        return SmartInputParser.parse(input, options);
    },
    analyze(input, options = {}) {
        return InputUnderstanding.analyze(input, options);
    }
});

const offlineService = Object.freeze({
    downloadAllOffline,
    cancelDownload,
    clearOfflineData,
    checkStorageSize
});

function resolveBuiltinSystemCapability(moduleId) {
    const definitions = {
        'moc-input': {
            instance: mocInputService,
            methods: ['parse', 'analyze']
        },
        'data-hub': {
            instance: DataHub,
            methods: ['resolveIdFromPath', 'resolveIdFromQuery', 'getMetadata', 'getDetail', 'getWorkContent', 'getEntity', 'getGraph', 'getStructuredGraph', 'getWorksByAuthor', 'getWorksByMood', 'getWorksByTag', 'getAuthorsByNationality', 'getAuthorsByStyle', 'getWorksByGenre', 'getAllWorks', 'getExtractionDatasetSummary', 'extractRecords', 'extractRecordById', 'extractDetailById', 'validateExtractedRecords', 'search', 'clearCache']
        },
        search: {
            instance: VDSearchEngine,
            methods: ['search', 'buildIndexAsync', 'getIndexStatus']
        },
        'moc-memory': {
            instance: MemoryEngine,
            methods: ['resolveContext', 'saveTurn', 'getData', 'clear', 'learnLesson', 'logKnowledgeGap']
        },
        'moc-output': {
            instance: OutputAI,
            methods: ['render', 'renderLoading']
        },
        'moc-rag': {
            instance: sharedRagEngine || (sharedRagEngine = new RagEngine()),
            methods: ['ask', 'retrieve']
        },
        'moc-native-core': {
            instance: null,
            methods: ['answer']
        },
        contemplative: {
            instance: ContemplativeEngine,
            methods: ['generate']
        },
        'ui-router': {
            instance: {
                switchView: (...args) => workspaceAdapters.switchView?.(...args),
                gotoEncyclopediaById: (...args) => workspaceAdapters.navigateToRecord?.(...args),
                setCancelSearch: (...args) => workspaceAdapters.setCancelNavigationSearch?.(...args)
            },
            methods: ['switchView', 'gotoEncyclopediaById', 'setCancelSearch']
        },
        'ui-renderer': {
            instance: null,
            methods: ['initMainFilters', 'renderHeritage', 'renderEncyclopedia', 'searchEncyclopedia', 'filterMainCategory', 'filterSubGenre', 'filterEncyclopediaGroup', 'changePage']
        },
        'ui-search': {
            instance: null,
            methods: ['handleSmartSearch', 'resetSearchState', 'cancelSmartSearch']
        },
        'application-index': {
            instance: null,
            methods: ['buildGlobalIndex']
        },
        network: {
            instance: null,
            methods: ['bootstrap', 'debug']
        },
        offline: {
            instance: offlineService,
            methods: ['downloadAllOffline', 'cancelDownload', 'clearOfflineData', 'checkStorageSize']
        },
        diagnostics: {
            instance: null,
            methods: ['runFullDiagnosis', 'auditStaticFiles', 'auditNetwork', 'auditWorks', 'auditAuthors', 'auditDictionaryDB', 'auditAIPipeline']
        },
        'system-footprint': {
            instance: null,
            methods: ['loadSystemFootprint', 'getFileFootprint', 'getSystemFootprintSummary']
        },
        'background-support': {
            instance: null,
            methods: ['startBackgroundSupport', 'getBackgroundSupportStatus', 'stopBackgroundSupport']
        }
    };
    return definitions[moduleId] || null;
}
function createMocServiceContext(requestContext) {
    const invoke = (serviceId, method, args = [], target) =>
        MocAI.invokeCapability('system:' + serviceId, method, args, {
            requestContext,
            target: target ?? (typeof args[0] === 'string' ? args[0] : 'global')
        });
    const invokeSync = (serviceId, method, args = [], target) =>
        MocAI.invokeCapabilitySync('system:' + serviceId, method, args, {
            requestContext,
            target: target ?? (typeof args[0] === 'string' ? args[0] : 'global')
        });
    const dataHub = Object.freeze({
        resolveIdFromPath: (...args) => invokeSync('data-hub', 'resolveIdFromPath', args),
        resolveIdFromQuery: (...args) => invokeSync('data-hub', 'resolveIdFromQuery', args),
        getMetadata: (...args) => invokeSync('data-hub', 'getMetadata', args),
        getDetail: (...args) => invoke('data-hub', 'getDetail', args),
        getWorkContent: (id, options = {}) => invoke('data-hub', 'getWorkContent', [id, options], id),
        getEntity: (id, fields = [], options = {}) => invoke('data-hub', 'getEntity', [
            id,
            fields,
            options && typeof options === 'object' && !Array.isArray(options) ? options : {}
        ], typeof id === 'string' ? id : 'global'),
        getStructuredGraph: (...args) => invokeSync('data-hub', 'getStructuredGraph', args),
        getGraph: (...args) => invokeSync('data-hub', 'getGraph', args),
        getWorksByAuthor: (...args) => invokeSync('data-hub', 'getWorksByAuthor', args),
        getWorksByMood: (...args) => invokeSync('data-hub', 'getWorksByMood', args),
        getWorksByTag: (...args) => invokeSync('data-hub', 'getWorksByTag', args),
        getAuthorsByNationality: (...args) => invokeSync('data-hub', 'getAuthorsByNationality', args),
        getAuthorsByStyle: (...args) => invokeSync('data-hub', 'getAuthorsByStyle', args),
        getWorksByGenre: (...args) => invokeSync('data-hub', 'getWorksByGenre', args),
        getAllWorks: (...args) => invokeSync('data-hub', 'getAllWorks', args),
        search: (query, options = {}) => invokeSync('data-hub', 'search', [
            query,
            options && typeof options === 'object' && !Array.isArray(options) ? options : {}
        ], typeof query === 'string' ? query : 'global'),
        clearCache: (...args) => invokeSync('data-hub', 'clearCache', args),
        getExtractionDatasetSummary: (...args) => invokeSync('data-hub', 'getExtractionDatasetSummary', args),
        extractRecords: (...args) => invokeSync('data-hub', 'extractRecords', args),
        extractRecordById: (...args) => invokeSync('data-hub', 'extractRecordById', args),
        extractDetailById: (id, fields = [], options = {}) => invoke('data-hub', 'extractDetailById', [id, fields, options], id),
        validateExtractedRecords: (...args) => invokeSync('data-hub', 'validateExtractedRecords', args)
    });
    const search = Object.freeze({
        search: (...args) => invokeSync('search', 'search', args),
        buildIndexAsync: (...args) => invoke('search', 'buildIndexAsync', args),
        getIndexStatus: (...args) => invokeSync('search', 'getIndexStatus', args)
    });
    const memory = Object.freeze({
        resolveContext: (...args) => invokeSync('moc-memory', 'resolveContext', args),
        saveTurn: (...args) => invokeSync('moc-memory', 'saveTurn', args),
        getData: (...args) => invokeSync('moc-memory', 'getData', args),
        clear: (...args) => invokeSync('moc-memory', 'clear', args),
        learnLesson: (...args) => invokeSync('moc-memory', 'learnLesson', args),
        logKnowledgeGap: (...args) => invokeSync('moc-memory', 'logKnowledgeGap', args)
    });
    return Object.freeze({ requestContext, dataHub, search, memory, collaboration: requestContext?.collaboration || null });
}

function attachMocServiceContext(args, requestContext, signal = null) {
    const nextArgs = [...args];
    const effectiveSignal = signal || requestContext?.signal || null;
    const attach = value => value && typeof value === 'object' && !Array.isArray(value)
        ? {
            ...value,
            requestContext: value.requestContext || requestContext,
            mocServices: value.mocServices || createMocServiceContext(requestContext),
            ...(effectiveSignal && !value.signal ? { signal: effectiveSignal } : {})
        }
        : value;
    if (nextArgs.length > 1) nextArgs[1] = attach(nextArgs[1]);
    if (nextArgs.length > 2) nextArgs[2] = attach(nextArgs[2]);
    if (nextArgs.length > 3) nextArgs[3] = attach(nextArgs[3]);
    return nextArgs;
}

function prepareMocCapabilityInvocation(capabilityId, methodName, args = [], options = {}) {
    const domainInfo = MocCapabilityRegistry.getCapabilityInfo(capabilityId);
    let implementation = domainInfo ? MocCapabilityMap[capabilityId] : null;
    let registeredMethods = domainInfo ? Object.values(domainInfo.methods || {}) : [];

    if (!domainInfo && typeof capabilityId === 'string' && capabilityId.startsWith('system:')) {
        const moduleId = capabilityId.slice('system:'.length);
        const moduleRecord = systemModules.get(moduleId);
        const builtin = resolveBuiltinSystemCapability(moduleId);
        // Registered modules own their exact allowlist, including an empty one.
        if (moduleRecord) {
            implementation = moduleRecord.instance;
            registeredMethods = moduleRecord.methods;
        } else {
            implementation = builtin?.instance || null;
            registeredMethods = builtin?.methods || [];
        }
    }

    if (!implementation || !registeredMethods.includes(methodName)
        || typeof implementation[methodName] !== 'function') {
        throw new TypeError('Năng lực hoặc method chưa được Mộc đăng ký: '
            + String(capabilityId) + '.' + String(methodName));
    }

    const initialArgs = Array.isArray(args) ? [...args] : [args];
    if (capabilityId === 'system:data-hub' && methodName === 'search' && initialArgs.length === 1) {
        initialArgs.push({});
    }
    if (capabilityId === 'system:data-hub' && methodName === 'getEntity' && initialArgs.length === 2) {
        initialArgs.push({});
    }
    const effectiveSignal = options.signal || options.requestContext?.signal || options.context?.signal || null;
    const requestContext = options.requestContext
        || createMocRequestContext(options.input || '', { signal: effectiveSignal });
    if (effectiveSignal && !requestContext.signal) {
        requestContext.signal = effectiveSignal;
    }
    if (options.collaboration && typeof options.collaboration === 'object') {
        requestContext.collaboration = options.collaboration;
    }
    // ContemplativeEngine.generate(text, prompts) receives domain data in
    // argument 2, not an options object. Do not inject service handles into it.
    const safeArgs = capabilityId === 'system:contemplative' && methodName === 'generate'
        ? initialArgs
        : attachMocServiceContext(initialArgs, requestContext, effectiveSignal);
    const dispatchContext = {
        ...(options.context && typeof options.context === 'object' ? options.context : {}),
        requestContext,
        ...(effectiveSignal ? { signal: effectiveSignal } : {})
    };
    const firstArg = safeArgs[0];
    const inferredTarget = typeof firstArg === 'string'
        ? firstArg
        : (firstArg?.id || firstArg?.title || firstArg?.name || 'global');

    return {
        implementation,
        safeArgs,
        dispatchContext,
        target: options.target ?? inferredTarget
    };
}

const workspaceAdapters = {
    switchView: null,
    navigateToRecord: null,
    setCancelNavigationSearch: null
};
let localModelRuntime = null;
const backgroundSupportState = {
    started: false,
    online: null,
    visibility: 'unknown',
    lifecycle: 'stopped',
    lastEvent: null,
    updatedAt: null,
    listeners: []
};

function snapshotBackgroundSupport() {
    return {
        started: backgroundSupportState.started,
        online: backgroundSupportState.online,
        visibility: backgroundSupportState.visibility,
        lifecycle: backgroundSupportState.lifecycle,
        lastEvent: backgroundSupportState.lastEvent,
        updatedAt: backgroundSupportState.updatedAt
    };
}

export const MocAI = {
    // Mộc là đầu mối duy nhất điều phối trí tuệ và vòng đời các module Ngọc Thanh.
    version: MOC_VERSION,
    role: 'Mộc — trí tuệ điều phối thống nhất của Ngọc Thanh',

    /**
     * Tạo ngữ cảnh dùng chung cho toàn bộ năng lực trong một lượt yêu cầu.
     * Các lời gọi cùng capability/method/target sẽ chia sẻ Promise đang chạy
     * và kết quả đã hoàn tất trong chính request này.
     */
    createRequestContext(rawInput = '', options = {}) {
        return createMocRequestContext(String(rawInput ?? ''), options);
    },

    /**
     * Cổng gọi năng lực thống nhất. Chỉ nhận method đã được capability registry
     * công bố; không cho phép module bên ngoài tự gọi implementation tùy ý.
     */
    async invokeCapability(capabilityId, methodName, args = [], options = {}) {
        const invocation = prepareMocCapabilityInvocation(capabilityId, methodName, args, options);
        return executeMocTaskOnce(
            invocation.dispatchContext,
            capabilityId,
            methodName,
            invocation.target,
            () => invocation.implementation[methodName].apply(
                invocation.implementation,
                invocation.safeArgs
            )
        );
    },
    async invokeTask(taskId, args = [], options = {}) {
        const task = MocTaskRegistry.getTaskInfo(taskId);
        if (!task || !task.capabilityId || !task.methodName || typeof task.run !== 'function') {
            return { ok: false, status: 'unavailable', code: 'TASK_NOT_REGISTERED', taskId };
        }
        const invocation = prepareMocCapabilityInvocation(task.capabilityId, task.methodName, args, options);
        return executeMocTaskOnce(
            invocation.dispatchContext,
            task.capabilityId,
            task.id,
            invocation.target,
            () => task.run(...invocation.safeArgs)
        );
    },
    /**
     * Cổng đồng bộ cho helper chuyên môn thuần đồng bộ.
     * Dùng cùng allowlist và Request Context với invokeCapability().
     */
    invokeCapabilitySync(capabilityId, methodName, args = [], options = {}) {
        const invocation = prepareMocCapabilityInvocation(capabilityId, methodName, args, options);
        return runMocSyncTaskOnce(
            invocation.dispatchContext,
            capabilityId,
            methodName,
            invocation.target,
            () => {
                const result = invocation.implementation[methodName].apply(
                    invocation.implementation,
                    invocation.safeArgs
                );
                if (result && typeof result.then === 'function') {
                    throw new TypeError('invokeCapabilitySync chỉ nhận method đồng bộ.');
                }
                return result;
            }
        );
    },

    // Mọi suy luận, quyết định và kiểm chứng đầu ra đi qua cổng dispatch này.

    /**
     * Theo dõi trạng thái vòng đời trình duyệt một cách thụ động.
     * Không chạy suy luận liên tục, không tạo tác vụ nền trái phép và không
     * giả định trình duyệt giữ JavaScript hoạt động khi trang đã đóng.
     */
    startBackgroundSupport(options = {}) {
        if (backgroundSupportState.started) {
            return { ok: true, ...snapshotBackgroundSupport(), alreadyStarted: true };
        }
        const windowTarget = options.windowTarget
            ?? (typeof window !== 'undefined' ? window : null);
        const documentTarget = options.documentTarget
            ?? (typeof document !== 'undefined' ? document : null);
        const navigatorTarget = options.navigatorTarget
            ?? (typeof navigator !== 'undefined' ? navigator : null);

        if (typeof windowTarget?.addEventListener !== 'function'
            && typeof documentTarget?.addEventListener !== 'function') {
            return { ok: false, ...snapshotBackgroundSupport(), reason: 'browser-lifecycle-events-unavailable' };
        }

        const update = eventType => {
            backgroundSupportState.online = typeof navigatorTarget?.onLine === 'boolean'
                ? navigatorTarget.onLine
                : backgroundSupportState.online;
            backgroundSupportState.visibility = typeof documentTarget?.visibilityState === 'string'
                ? documentTarget.visibilityState
                : backgroundSupportState.visibility;
            if (eventType === 'offline') backgroundSupportState.online = false;
            if (eventType === 'online') backgroundSupportState.online = true;
            if (eventType === 'pagehide') backgroundSupportState.lifecycle = 'suspended';
            else if (eventType === 'pageshow' || eventType === 'start') backgroundSupportState.lifecycle = 'active';
            backgroundSupportState.lastEvent = eventType;
            backgroundSupportState.updatedAt = Date.now();
        };
        const bind = (target, type) => {
            if (typeof target?.addEventListener !== 'function') return;
            const listener = () => update(type);
            target.addEventListener(type, listener);
            backgroundSupportState.listeners.push({ target, type, listener });
        };

        backgroundSupportState.started = true;
        update('start');
        bind(windowTarget, 'online');
        bind(windowTarget, 'offline');
        bind(windowTarget, 'pagehide');
        bind(windowTarget, 'pageshow');
        bind(documentTarget, 'visibilitychange');
        return { ok: true, ...snapshotBackgroundSupport() };
    },

    getBackgroundSupportStatus() {
        return snapshotBackgroundSupport();
    },

    stopBackgroundSupport() {
        for (const { target, type, listener } of backgroundSupportState.listeners.splice(0)) {
            try { target.removeEventListener?.(type, listener); } catch (_) { /* best-effort cleanup */ }
        }
        backgroundSupportState.started = false;
        backgroundSupportState.lifecycle = 'stopped';
        backgroundSupportState.lastEvent = 'stop';
        backgroundSupportState.updatedAt = Date.now();
        return { ok: true, ...snapshotBackgroundSupport() };
    },

    /**
     * Danh sách method chuẩn cho các adapter hệ thống tích hợp sẵn.
     * Entry point dùng cùng nguồn này khi đăng ký module, tránh lệch allowlist.
     */
    getSystemCapabilityMethods(moduleId) {
        const definition = resolveBuiltinSystemCapability(moduleId);
        return definition ? [...definition.methods] : [];
    },

    registerSystemModule(id, instance, descriptor = {}) {
        const moduleId = typeof id === 'string' ? id.trim() : '';
        if (!/^[a-z0-9][a-z0-9-]*$/.test(moduleId) || !instance) {
            return { ok: false, error: 'Mã module hoặc instance không hợp lệ.' };
        }
        const phases = Array.isArray(descriptor.phases)
            ? [...new Set(descriptor.phases.filter(value => typeof value === 'string' && value.trim()))]
            : [];
        const dependencies = Array.isArray(descriptor.dependencies)
            ? [...new Set(descriptor.dependencies.filter(value => typeof value === 'string' && value.trim()))]
            : [];
        const previous = systemModules.get(moduleId);
        if (previous && previous.status === 'ready' && previous.instance !== instance) {
            return { ok: false, id: moduleId, error: 'Module đã sẵn sàng; không thể thay instance trong runtime.' };
        }
        const record = {
            id: moduleId,
            path: typeof descriptor.path === 'string' ? descriptor.path : '',
            layer: typeof descriptor.layer === 'string' ? descriptor.layer : 'support',
            dependencies,
            phases,
            instance,
            methods: Array.isArray(descriptor.methods)
                ? [...new Set(descriptor.methods.filter(value => typeof value === 'string' && value.trim()))]
                : [],
            initialize: typeof descriptor.initialize === 'function' ? descriptor.initialize : null,
            healthCheck: typeof descriptor.healthCheck === 'function' ? descriptor.healthCheck : null,
            status: 'registered',
            lastError: null
        };
        systemModules.set(moduleId, record);
        return { ok: true, id: moduleId, path: record.path, status: record.status };
    },

    async coordinateSystem(phase, context = {}) {
        const phaseId = typeof phase === 'string' ? phase.trim() : '';
        if (!phaseId) {
            return { ok: false, phase: '', total: 0, ready: 0, modules: [], error: 'Thiếu phase điều phối.' };
        }
        const pending = new Map([...systemModules.values()]
            .filter(record => record.phases.includes(phaseId))
            .map(record => [record.id, record]));
        const results = [];

        while (pending.size > 0) {
            let progressed = false;
            for (const [moduleId, record] of pending) {
                const missing = record.dependencies.filter(id => !systemModules.has(id));
                if (missing.length) {
                    record.status = 'blocked';
                    record.lastError = 'Không tìm thấy dependency: ' + missing.join(', ');
                    results.push({ id: moduleId, status: record.status, error: record.lastError });
                    pending.delete(moduleId);
                    progressed = true;
                    continue;
                }
                const waiting = record.dependencies.some(id => {
                    const dependency = systemModules.get(id);
                    return dependency.phases.includes(phaseId) && pending.has(id);
                });
                if (waiting) continue;

                const unavailable = record.dependencies.filter(id => {
                    const dependency = systemModules.get(id);
                    return dependency.status !== 'ready';
                });
                if (unavailable.length) {
                    record.status = 'blocked';
                    record.lastError = 'Dependency chưa sẵn sàng: ' + unavailable.join(', ');
                    results.push({ id: moduleId, status: record.status, error: record.lastError });
                    pending.delete(moduleId);
                    progressed = true;
                    continue;
                }

                try {
                    const initialized = record.initialize
                        ? await record.initialize(context, record.instance)
                        : true;
                    const healthy = record.healthCheck
                        ? await record.healthCheck(context, record.instance)
                        : true;
                    if (!isSuccessfulModuleOutcome(initialized) || !isSuccessfulModuleOutcome(healthy)) {
                        throw new Error('Module không vượt qua bước khởi tạo hoặc kiểm tra sức khỏe.');
                    }
                    record.status = 'ready';
                    record.lastError = null;
                    results.push({ id: moduleId, status: record.status });
                } catch (error) {
                    record.status = 'failed';
                    record.lastError = String(error?.message || 'Lỗi module không xác định.');
                    results.push({ id: moduleId, status: record.status, error: record.lastError });
                }
                pending.delete(moduleId);
                progressed = true;
            }

            if (!progressed) {
                const cycle = [...pending.keys()];
                for (const [moduleId, record] of pending) {
                    record.status = 'blocked';
                    record.lastError = 'Phát hiện chu trình dependency: ' + cycle.join(' → ');
                    results.push({ id: moduleId, status: record.status, error: record.lastError });
                }
                pending.clear();
            }
        }

        return {
            ok: results.every(item => item.status === 'ready'),
            phase: phaseId,
            total: results.length,
            ready: results.filter(item => item.status === 'ready').length,
            modules: results
        };
    },

    validateSystemModules() {
        return validateMocSystemModules();
    },

    getSystemStatus() {
        const modules = [...systemModules.values()].map(record => ({
            id: record.id,
            path: record.path,
            layer: record.layer,
            dependencies: [...record.dependencies],
            phases: [...record.phases],
            methods: [...record.methods],
            status: record.status,
            lastError: record.lastError
        }));
        return {
            role: this.role,
            totalModules: modules.length,
            ready: modules.filter(item => item.status === 'ready').length,
            pending: modules.filter(item => item.status === 'registered').length,
            failed: modules.filter(item => ['failed', 'degraded', 'blocked'].includes(item.status)).length,
            modules
        };
    },

    async loadSystemFootprint({ refresh = false } = {}) {
        if (systemFootprintCache?.ok && !refresh) return systemFootprintCache;
        if (typeof fetch !== 'function') {
            return { ok: false, error: 'Môi trường hiện tại không hỗ trợ fetch.' };
        }
        try {
            const url = new URL('../../docs/repository-file-map.json', import.meta.url);
            const response = await fetch(url, { cache: 'no-cache' });
            if (!response.ok) throw new Error('Không tải được bản đồ hệ thống: HTTP ' + response.status);
            const map = await response.json();
            if (!map || map.schemaVersion !== 2 || !Array.isArray(map.files)) {
                throw new Error('Bản đồ repository không đúng schema Mộc.');
            }
            const files = map.files.filter(file => file && typeof file.path === 'string');
            const marked = files.filter(file => file.mocFootprint?.owner === 'moc');
            if (files.length === 0 || marked.length !== files.length) {
                throw new Error('Bản đồ chưa ghi nhận dấu chân Mộc cho toàn bộ tệp.');
            }
            systemFootprintCache = {
                ok: true,
                schemaVersion: map.schemaVersion,
                mapVersion: map.mapVersion || null,
                totalFiles: files.length,
                totalEdges: Number(map.summary?.referenceEdgeCount) || 0,
                map
            };
            return systemFootprintCache;
        } catch (error) {
            return { ok: false, error: error?.message || 'Không đọc được bản đồ hệ thống.' };
        }
    },

    getFileFootprint(path) {
        if (typeof path !== 'string' || !systemFootprintCache?.ok) return null;
        const normalized = path.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
        if (!normalized) return null;
        const key = './' + normalized;
        const file = systemFootprintCache.map.files.find(item => item.path === key || item.path === normalized);
        return file ? { ...file, mocFootprint: { ...(file.mocFootprint || {}) } } : null;
    },

    getSystemFootprintSummary() {
        if (!systemFootprintCache?.ok) return { ok: false, loaded: false, totalFiles: 0, totalEdges: 0 };
        return {
            ok: true,
            loaded: true,
            totalFiles: systemFootprintCache.totalFiles,
            totalEdges: systemFootprintCache.totalEdges,
            mapVersion: systemFootprintCache.mapVersion
        };
    },

    /**
     * Kết nối các bộ phận giao diện với Mộc bằng adapter được tiêm từ entry point.
     * Mộc không import ngược Router để tránh vòng phụ thuộc.
     */
    connectWorkspace(adapters = {}) {
        workspaceAdapters.switchView = typeof adapters.switchView === 'function' ? adapters.switchView : null;
        workspaceAdapters.navigateToRecord = typeof adapters.navigateToRecord === 'function'
            ? adapters.navigateToRecord : null;
        workspaceAdapters.setCancelNavigationSearch = typeof adapters.setCancelNavigationSearch === 'function'
            ? adapters.setCancelNavigationSearch : null;
        return {
            ok: true,
            connected: {
                router: Boolean(workspaceAdapters.switchView),
                recordNavigation: Boolean(workspaceAdapters.navigateToRecord),
                navigationCancellation: Boolean(workspaceAdapters.setCancelNavigationSearch)
            }
        };
    },

    async switchView(viewId) {
        if (!workspaceAdapters.switchView) return false;
        return this.invokeCapability('system:ui-router', 'switchView', [viewId], {
            target: String(viewId || 'unknown-view')
        });
    },

    async navigateToRecord(target) {
        if (!workspaceAdapters.navigateToRecord) {
            return { ok: false, reason: 'workspace-router-not-connected' };
        }
        return this.invokeCapability('system:ui-router', 'gotoEncyclopediaById', [target], {
            target: target?.id || target?.title || target?.name || String(target || 'unknown-record')
        });
    },

    setNavigationSearchCanceller(callback) {
        if (!workspaceAdapters.setCancelNavigationSearch) return false;
        if (typeof callback !== 'function') return false;
        this.invokeCapabilitySync('system:ui-router', 'setCancelSearch', [callback], {
            target: 'navigation-search-canceller'
        });
        return true;
    },

    prepareSearchIndex() {
        const requestContext = this.createRequestContext('prepare-search-index');
        return this.invokeCapability('system:search', 'getIndexStatus', [], {
            requestContext, target: 'search-index-status'
        }).then(ready => ready ? true : this.invokeCapability(
            'system:search', 'buildIndexAsync', [], { requestContext, target: 'search-index-build' }
        ));
    },

    ensureSearchReady() {
        return this.prepareSearchIndex().then(() => ({ ok: this.isSearchReady() }));
    },

    isSearchReady() {
        return this.invokeCapabilitySync('system:search', 'getIndexStatus', [], {
            target: 'search-index-status'
        }) === true;
    },

    getRecordMetadata(id) {
        if (typeof id !== 'string' || !id.trim()) return null;
        return this.invokeCapabilitySync('system:data-hub', 'getMetadata', [id], { target: id });
    },

    getRecordGraph(id) {
        if (typeof id !== 'string' || !id.trim()) return null;
        return this.invokeCapabilitySync('system:data-hub', 'getGraph', [id], { target: id });
    },

    clearDataCache() {
        return this.invokeCapabilitySync('system:data-hub', 'clearCache', [], { target: 'data-cache' });
    },

    searchRecords(query, { limit = 20, group = null } = {}) {
        if (typeof query !== 'string' || !query.trim()) return [];
        const safeLimit = Number.isInteger(limit) ? Math.max(1, Math.min(500, limit)) : 20;
        const requestContext = this.createRequestContext(query);
        return this.invokeCapabilitySync('system:search', 'search', [query], {
            requestContext, target: query
        })
            .filter(hit => !group || hit.group === group)
            .map(hit => {
                const metadata = this.invokeCapabilitySync('system:data-hub', 'getMetadata', [hit.id], {
                    requestContext, target: hit.id
                });
                return {
                    ...hit,
                    metadata,
                    data: metadata?.data && typeof metadata.data === 'object' && !Array.isArray(metadata.data)
                        ? metadata.data
                        : null
                };
            })
            .filter(hit => hit.data)
            .slice(0, safeLimit);
    },

    searchCatalog(query, { limit = 5 } = {}) {
        if (typeof query !== 'string' || !query.trim()) return [];
        if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
            throw new RangeError('limit must be an integer between 1 and 50');
        }
        const requestContext = this.createRequestContext(query);
        return this.invokeCapabilitySync('system:search', 'search', [query], {
            requestContext, target: query
        }).slice(0, limit).map(hit => {
            const metadata = this.invokeCapabilitySync('system:data-hub', 'getMetadata', [hit.id], {
                requestContext, target: hit.id
            });
            return {
                ...hit,
                title: metadata?.data?.title || metadata?.data?.name || '',
                record: metadata?.data || null
            };
        });
    },

    getRecordDetail(id, options = {}) {
        if (typeof id !== 'string' || !id.trim()) return Promise.resolve(null);
        const requestContext = options.requestContext || this.createRequestContext(id);
        return this.invokeCapability('system:data-hub', 'getDetail', [id, options], {
            requestContext, target: id
        });
    },

    /**
     * Mộc là chủ thể duy nhất được phép gọi adapter mô hình cục bộ của Ngọc Thanh.
     * Không tự tải model, không chấp nhận URL/API từ xa và mặc định không có model.
     */
    attachLocalModelRuntime(adapter) {
        if (adapter === null || adapter === undefined) {
            localModelRuntime = null;
            return { ok: true, connected: false };
        }
        if (!adapter || typeof adapter !== 'object' || Array.isArray(adapter)
            || adapter.kind !== 'local'
            || adapter.product !== 'ngoc-thanh'
            || typeof adapter.modelId !== 'string' || !adapter.modelId.trim()
            || (adapter.contextWindow !== undefined && adapter.contextWindow !== null
                && (!Number.isInteger(adapter.contextWindow) || adapter.contextWindow < 128 || adapter.contextWindow > 131072))
            || typeof adapter.infer !== 'function') {
            return {
                ok: false,
                connected: false,
                reason: 'invalid-local-ngoc-thanh-model-adapter'
            };
        }
        localModelRuntime = adapter;
        return { ok: true, connected: true, modelId: adapter.modelId };
    },

    getModelRuntimeStatus() {
        return localModelRuntime
            ? {
                connected: true,
                kind: 'local',
                product: 'ngoc-thanh',
                modelId: localModelRuntime.modelId,
                ...(Number.isInteger(localModelRuntime.contextWindow) ? { contextWindow: localModelRuntime.contextWindow } : {})
            }
            : { connected: false, kind: 'local', product: 'ngoc-thanh', modelId: null };
    },

    async invokeLocalModel(task, input, options = {}) {
        if (!localModelRuntime) {
            return { status: 'unavailable', reason: 'no-local-ngoc-thanh-model-connected' };
        }
        if (typeof task !== 'string' || !task.trim()) {
            return { status: 'invalid-request', reason: 'task-required' };
        }
        if (options?.signal?.aborted) {
            return { status: 'cancelled', reason: 'request-aborted' };
        }
        try {
            const result = await localModelRuntime.infer({
                task: task.trim(),
                input,
                signal: options.signal
            });
            if (!result || typeof result !== 'object' || Array.isArray(result)) {
                return { status: 'invalid-output', modelId: localModelRuntime.modelId };
            }
            return { status: 'ok', modelId: localModelRuntime.modelId, result };
        } catch (error) {
            if (options?.signal?.aborted || error?.name === 'AbortError') {
                return { status: 'cancelled', modelId: localModelRuntime.modelId };
            }
            return {
                status: 'error',
                modelId: localModelRuntime.modelId,
                reason: String(error?.message || 'local-model-inference-failed')
            };
        }
    },


    /**
     * Phân tích input — trả về kết quả từ SmartInputParser.
     *
     * @param {string} input
     * @returns {Object}
     */
    getRagEngine() {
        if (!sharedRagEngine) sharedRagEngine = new RagEngine();
        return sharedRagEngine;
    },

    getRequestServices(requestContext = null) {
        const context = requestContext || this.createRequestContext('moc-service-request');
        return createMocServiceContext(context);
    },

    getInputService() {
        return mocInputService;
    },

    // Single Mộc-owned entrypoint for the native cross-domain skill registry.
    listSkills() {
        return SkillEngine.listNativeSkills();
    },

    getSkillInfo(skillId) {
        return getNativeSkillInfo(skillId);
    },

    invokeSkill(skillId, input = {}) {
        return runNativeSkill(skillId, input);
    },

    // Backward-compatible names; all routes terminate at the same Mộc registry.
    listNativeSkills() {
        return this.listSkills();
    },

    getNativeSkillInfo(skillId) {
        return this.getSkillInfo(skillId);
    },

    runNativeSkill(skillId, input = {}) {
        return this.invokeSkill(skillId, input);
    },

    listCoreCapabilities() {
        return SkillEngine.listCapabilities();
    },

    runCoreCapability(capabilityId, input = {}) {
        if (!SkillEngine.listCapabilities().includes(capabilityId)) {
            return { ok: false, status: "unavailable", code: "MOC_CORE_CAPABILITY_NOT_FOUND" };
        }
        return runCoreCapability(capabilityId, input);
    },

    parseIntent(input, options = {}) {
        return this.invokeCapabilitySync('system:moc-input', 'parse', [input, options], {
            target: String(input ?? '')
        });
    },

    analyzeInput(input, options = {}) {
        return this.invokeCapabilitySync('system:moc-input', 'analyze', [input, options], {
            target: String(input ?? '')
        });
    },

    clearConversationMemory() {
        return this.invokeCapabilitySync('system:moc-memory', 'clear', [], {
            target: 'conversation-memory'
        });
    },

    /**
     * Mộc điều phối các góc nhìn cho bài thơ người dùng nhập.
     * UI không gọi trực tiếp các năng lực; mọi yêu cầu đi qua Mộc.
     */
    async analyzePoem(input, options = {}) {
        const text = typeof input === 'string' ? input.trim() : '';
        if (!text) {
            return {
                praiseCommentary: '',
                goiMoCommentary: '',
                contemplativeQuestions: [],
                report: null
            };
        }
        const title = typeof options.title === 'string' && options.title.trim()
            ? options.title.trim()
            : 'Bài thơ của Bạn';
        const focus = typeof options.focus === 'string' ? options.focus : 'general';
        const requestContext = options.requestContext || this.createRequestContext(text, {
            signal: options.signal || null
        });
        const prompts = options.prompts && typeof options.prompts === 'object' && !Array.isArray(options.prompts)
            ? options.prompts
            : {};
        const childCapabilityResults = new Map();
        const analysisOptions = {
            focus,
            question: typeof options.question === 'string' && options.question.trim() ? options.question : text,
            includePoemReport: true,
            runCapabilityOnce: async (capabilityId, methodName, target, execute) => {
                const result = await runMocSyncTaskOnce(
                    { requestContext, signal: requestContext.signal },
                    capabilityId,
                    methodName,
                    target,
                    execute
                );
                // Retain the resolved child result, not its pending Promise.
                childCapabilityResults.set(capabilityId, result);
                return result;
            }
        };

        const [analysis, symbols, contemplativeQuestions] = await Promise.all([
            this.invokeCapability('analysis', 'analyze', [{
                title,
                content: text
            }, analysisOptions], {
                requestContext,
                target: [title, text].join('|')
            }).catch(error => {
                console.warn('[MOC] Năng lực phân tích thơ chưa hoàn tất:', error);
                return null;
            }),
            this.invokeCapability('poetics', 'extractSymbols', [text, 8], {
                requestContext,
                target: text
            }).catch(error => {
                console.warn('[MOC] Tra cứu biểu tượng trong bài thơ chưa hoàn tất:', error);
                return [];
            }),
            this.invokeCapability('system:contemplative', 'generate', [text, prompts], {
                requestContext,
                target: text
            }).catch(error => {
                console.info('[MOC] ContemplativeEngine chưa sẵn sàng:', error);
                return [];
            })
        ]);

        // Read both child results back through the same gateway. If the composite
        // Analysis capability already ran them, the request ledger returns its
        // cached values; otherwise this safely completes the missing child calls.
        const childTarget = [title, focus].join('|');
        const [praise, goiMo] = await Promise.all([
            this.invokeCapability('khuc-tan-thuong', 'analyze', [text, title, { focus }], {
                requestContext,
                target: childTarget
            }).catch(error => {
                console.warn('[MOC] Khúc Tán Thưởng chưa hoàn tất:', error);
                return childCapabilityResults.get('khuc-tan-thuong') || null;
            }),
            this.invokeCapability('goi-mo', 'analyze', [text, title, { focus }], {
                requestContext,
                target: childTarget
            }).catch(error => {
                console.warn('[MOC] Lời Gợi Mở chưa hoàn tất:', error);
                return childCapabilityResults.get('goi-mo') || null;
            })
        ]);
        const raw = analysis?._raw && typeof analysis._raw === 'object' ? analysis._raw : {};
        const praiseCommentary = typeof raw.praiseCommentary === 'string' && raw.praiseCommentary.trim()
            ? raw.praiseCommentary
            : (typeof praise?.commentary === 'string' && praise.commentary.trim()
                ? praise.commentary
                : 'Cần thêm thời gian để cảm nhận trọn vẹn vẻ đẹp của bài thơ.');
        const goiMoCommentary = typeof raw.goiMoCommentary === 'string' && raw.goiMoCommentary.trim()
            ? raw.goiMoCommentary
            : (typeof goiMo?.commentary === 'string' && goiMo.commentary.trim()
                ? goiMo.commentary
                : 'Có một chiều sâu ta muốn cùng Bạn đào thêm, nhưng cần đọc chậm hơn.');
        const safeSymbols = Array.isArray(symbols) ? symbols : [];
        const report = raw.poemReport && typeof raw.poemReport === 'object'
            ? { ...raw.poemReport, symbols: safeSymbols }
            : null;
        return {
            praiseCommentary,
            goiMoCommentary,
            contemplativeQuestions: Array.isArray(contemplativeQuestions) ? contemplativeQuestions : [],
            report
        };
    },

    /** Mộc là cổng duy nhất cho phân tích tác phẩm dùng trong giao diện. */
    async analyzeWork(work, options = {}) {
        const capability = MocCapabilityMap.analysis;
        if (!capability || typeof capability.analyze !== 'function') {
            return { themes: [], commentaryText: 'Chưa có đủ dữ liệu để phân tích.', evidence: {}, strength: 'Yếu' };
        }
        const result = await this.invokeCapability('analysis', 'analyze', [work, options], {
            requestContext: options.requestContext || this.createRequestContext(work?.id || work?.title || ''),
            target: work?.id || work?.title || 'global'
        });
        return result?._raw && typeof result._raw === 'object' ? result._raw : result;
    },

    calculateFortune() {
        try {
            return calculateFortuneValue();
        } catch (error) {
            errorLog('Không thể chọn tâm thế chiêm nghiệm:', error);
            return 'binh-hoa';
        }
    },

    synthesizeFortune(work, fortuneKey, analysisResult = null, options = {}) {
        const requestContext = options.requestContext
            || this.createRequestContext(work?.id || work?.title || 'fortune');
        return synthesizeDynamicFortune(work, fortuneKey, analysisResult, {
            invokeCapabilitySync: (capabilityId, methodName, args, target) =>
                this.invokeCapabilitySync(capabilityId, methodName, args, {
                    requestContext, target: target || work?.id || work?.title || 'fortune'
                })
        });
    },

    /**
     * Dispatch — nhận input (string hoặc parsed object) và trả về kết quả.
     *
     * @param {string} rawQuery
     * @returns {Promise<Object>}
     */
    /**
     * Cổng xử lý duy nhất: Mộc lập kế hoạch, thực thi, kiểm chứng và ghi nhớ.
     * Chỉ lặp lại một lần khi đầu ra vi phạm hợp đồng cấu trúc; không giả
     * định việc chạy lại tự động có thể sửa một thiếu hụt bằng chứng.
     */
    async dispatch(rawQuery, options = {}) {
        const query = String(rawQuery ?? '');
        const requestContext = options?.requestContext || createMocRequestContext(query, { signal: options?.signal });
        if (options?.signal && !requestContext.signal) requestContext.signal = options.signal;
        const maxAttempts = 2;
        let result = null;
        let verification = null;

        for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
            if (options?.signal?.aborted
                || (typeof options?.isCurrent === 'function' && !options.isCurrent())) {
                requestContext.stage = 'cancelled';
                requestContext.trace.push({ stage: 'dispatch', status: 'cancelled', attempt });
                return { answer: '', source: 'moc-rag-cancelled', meta: [] };
            }

            requestContext.attempt = attempt;
            requestContext.stage = attempt === 1 ? 'planning' : 'replanning';
            requestContext.trace.push({
                stage: attempt === 1 ? 'execution' : 're-execution',
                status: 'started',
                owner: 'moc',
                attempt
            });

            try {
                result = await internalHandle(query, {
                    ...options,
                    requestContext,
                    deferMemoryWrite: true
                });

                // Pin factual output to a uniquely identified catalogue record.
                const nonCatalogReplies = new Set([
                    'dialogue-social', 'dialogue-empathy', 'dialogue-clarification',
                    'out-of-domain', 'moc-input-out-of-domain', 'creative-boundary',
                    'context-update', 'moc-rag-cancelled', 'moc-answer-unavailable'
                ]);
                if (!nonCatalogReplies.has(result?.source)
                    && (!Array.isArray(result?.meta) || result.meta.length <= 1)) {
                    const target = await this.invokeCapability(
                        'system:data-hub', 'resolveIdFromQuery', [query],
                        { requestContext, target: query }
                    ).catch(() => null);
                    if (target?.id && target?.group) {
                        const currentEvidence = Array.isArray(result?.meta) ? result.meta : [];
                        const hasTargetEvidence = currentEvidence.some(item => item?.id === target.id);
                        if (!hasTargetEvidence) {
                            const metadata = await this.invokeCapability(
                                'system:data-hub', 'getMetadata', [target.id],
                                { requestContext, target: target.id }
                            ).catch(() => null);
                            const detail = ['tinh-hoa', 'ky-tai'].includes(target.group)
                                ? await this.invokeCapability(
                                    'system:data-hub', 'getDetail', [target.id],
                                    { requestContext, target: target.id }
                                ).catch(() => null)
                                : null;
                            const sourceRecord = metadata?.data && typeof metadata.data === 'object'
                                ? { ...metadata.data, ...(detail && typeof detail === 'object' ? detail : {}) }
                                : null;
                            if (sourceRecord) {
                                result = {
                                    answer: buildCatalogGroundedAnswer(sourceRecord),
                                    detail: 'Đã thay kết quả không khớp bằng dữ kiện của bản ghi được định danh trực tiếp trong kho.',
                                    source: 'moc-catalog-grounded',
                                    meta: [{ ...sourceRecord, id: target.id, _group: target.group }]
                                };
                            }
                        } else {
                            result = {
                                ...result,
                                meta: currentEvidence.filter(item => item?.id === target.id)
                            };
                        }
                    }
                }
            } catch (err) {
                if (options?.signal?.aborted || err?.name === 'AbortError') {
                    requestContext.stage = 'cancelled';
                    requestContext.trace.push({ stage: 'dispatch', status: 'cancelled', attempt });
                    return { answer: '', source: 'moc-rag-cancelled', meta: [] };
                }
                errorLog('Lỗi điều phối câu hỏi:', err);
                result = {
                    answer: 'Hệ thống chưa thể xử lý câu hỏi này do một thành phần nội bộ gặp lỗi.',
                    detail: 'Có thể thử lại sau khi tải lại trang. Nội dung câu hỏi không bị thay thế bằng một đáp án suy đoán.',
                    source: 'error',
                    meta: []
                };
            }

            // Local LLM chỉ diễn đạt bằng chứng đã có. Một RequestContext chỉ được
            // cấp đúng một lượt suy luận, kể cả khi dispatch phải chạy lại bước kiểm chứng.
            const modelStatus = this.getModelRuntimeStatus();
            const contextWindowReady = !Number.isInteger(modelStatus.contextWindow)
                || modelStatus.contextWindow >= 2048;
            const nonGenerativeSources = new Set([
                'dialogue-social', 'dialogue-empathy', 'dialogue-clarification', 'out-of-domain',
                'moc-input-out-of-domain', 'creative-boundary', 'context-update',
                'moc-rag-cancelled', 'moc-answer-unavailable', 'error', 'moc-rag-empty', 'moc-rag-error'
            ]);
            if (modelStatus.connected && contextWindowReady
                && Array.isArray(result?.meta) && result.meta.length
                && !nonGenerativeSources.has(result.source)
                && !options?.signal?.aborted) {
                if (!claimSingleGeneration(requestContext)) {
                    requestContext.trace.push({
                        stage: 'om0-generation',
                        status: 'skipped',
                        reason: 'single-generation-already-claimed',
                        modelId: modelStatus.modelId
                    });
                } else {
                    try {
                        const generationInput = buildLocalGenerationRequest({
                            query,
                            result,
                            requestContext,
                            plan: requestContext.agenticPlan,
                            contextWindow: modelStatus.contextWindow
                        });
                        const generated = await this.invokeLocalModel(
                            'moc-response',
                            generationInput,
                            { signal: options?.signal }
                        );
                        const generatedText = generated?.status === 'ok'
                            ? (generated.result?.text ?? generated.result?.content)
                            : null;
                        const validText = typeof generatedText === 'string'
                            && generatedText.trim()
                            && generatedText.length <= 8000
                            && preservesEvidenceCitations(generatedText, result.answer, result.meta);
                        if (validText) {
                            const candidate = {
                                ...result,
                                answer: generatedText.trim(),
                                source: 'moc-om0-grounded',
                                detail: [
                                    result.detail,
                                    'Diễn đạt bằng mô hình Mộc Native Model cục bộ trên bằng chứng của pipeline.'
                                ].filter(Boolean).join(' ')
                            };
                            const consistency = verifyMocAnswerAgainstRequest(candidate, query, requestContext);
                            if (consistency.ok) {
                                result = candidate;
                                requestContext.trace.push({
                                    stage: 'om0-generation',
                                    status: 'completed',
                                    modelId: modelStatus.modelId,
                                    evidenceCount: result.meta.length,
                                    calls: 1
                                });
                            } else {
                                requestContext.trace.push({
                                    stage: 'om0-generation',
                                    status: 'rejected',
                                    reason: consistency.reason,
                                    fallback: 'pipeline-answer-retained',
                                    modelId: modelStatus.modelId,
                                    calls: 1
                                });
                            }
                        } else {
                            requestContext.trace.push({
                                stage: 'om0-generation',
                                status: generated?.status || 'empty-invalid-or-uncited-output',
                                modelId: modelStatus.modelId,
                                fallback: 'pipeline-answer-retained',
                                calls: 1
                            });
                        }
                    } catch (error) {
                        if (options?.signal?.aborted || error?.name === 'AbortError') {
                            requestContext.stage = 'cancelled';
                            requestContext.trace.push({ stage: 'om0-generation', status: 'cancelled', calls: 1 });
                            return { answer: '', source: 'moc-rag-cancelled', meta: [] };
                        }
                        requestContext.trace.push({
                            stage: 'om0-generation',
                            status: 'failed',
                            modelId: modelStatus.modelId,
                            fallback: 'pipeline-answer-retained',
                            calls: 1,
                            reason: String(error?.message || 'om0-inference-failed').slice(0, 240)
                        });
                    }
                }
            } else if (modelStatus.connected && Number.isInteger(modelStatus.contextWindow)
                && modelStatus.contextWindow < 2048
                && Array.isArray(result?.meta) && result.meta.length) {
                requestContext.trace.push({
                    stage: 'om0-generation',
                    status: 'skipped',
                    reason: 'context-window-too-small-for-grounded-prompt',
                    contextWindow: modelStatus.contextWindow,
                    minimumContextWindow: 2048
                });
            }

            if (options?.signal?.aborted
                || (typeof options?.isCurrent === 'function' && !options.isCurrent())
                || result?.source === 'moc-rag-cancelled') {
                requestContext.stage = 'cancelled';
                requestContext.trace.push({ stage: 'dispatch', status: 'cancelled', attempt });
                return { answer: '', source: 'moc-rag-cancelled', meta: [] };
            }

            const answerConsistency = verifyMocAnswerAgainstRequest(result, query, requestContext);
            requestContext.outputValidation = answerConsistency;
            requestContext.trace.push({
                stage: 'answer-reconciliation',
                status: answerConsistency.ok ? 'passed' : 'fallback',
                reason: answerConsistency.reason
            });
            if (!answerConsistency.ok) result = makeUnanswerableMocResult(query);

            verification = verifyMocResult(result);
            requestContext.verification = verification;
            requestContext.trace.push({
                stage: 'verification',
                status: verification.ok ? 'passed' : 'failed',
                verificationStatus: verification.status,
                issues: [...verification.issues],
                evidenceCount: verification.evidenceIds.length,
                attempt
            });

            if (verification.ok) {
                requestContext.stage = 'verified';
                if (query.trim() && !NON_PERSISTABLE_SOURCES.has(result.source)) {
                    const persisted = await this.invokeCapability('system:moc-memory', 'saveTurn', [
                        query,
                        result,
                        requestContext.activeEntity?.id ? { targetEntity: requestContext.activeEntity } : {}
                    ], {
                        requestContext, target: query
                    });
                    requestContext.trace.push({
                        stage: 'memory',
                        status: persisted ? 'saved' : 'unavailable',
                        attempt
                    });
                }
                requestContext.stage = 'completed';
                requestContext.trace.push({ stage: 'dispatch', status: 'completed', attempt });
                return result;
            }

            if (attempt < maxAttempts) {
                // Không tái sử dụng promise lỗi của lượt trước.
                requestContext.capabilityLedger?.clear?.();
                requestContext.trace.push({
                    stage: 'replanning',
                    status: 'retrying',
                    reason: verification.issues.join(', '),
                    attempt
                });
            }
        }

        requestContext.stage = 'rejected';
        requestContext.trace.push({ stage: 'dispatch', status: 'rejected', attempts: maxAttempts });
        return {
            answer: 'Mộc chưa thể xác nhận kết quả nội bộ đạt yêu cầu. Hệ thống không hiển thị nội dung chưa vượt qua kiểm tra cấu trúc.',
            detail: verification?.issues?.join(', ') || 'verification-failed',
            source: 'moc-verification-fallback',
            meta: []
        };
    },

    verifyResult(result) {
        return verifyMocResult(result);
    },

    getArchitectureStatus() {
        const capabilityValidation = MocCapabilityRegistry.validate();
        const modules = [...systemModules.values()].map(record => ({
            id: record.id,
            path: record.path,
            layer: record.layer,
            status: record.status,
            dependencies: [...record.dependencies],
            methods: [...record.methods]
        }));
        const systemServices = modules.filter(module => module.methods.length > 0);
        return {
            ok: capabilityValidation.invalid.length === 0,
            orchestrator: 'moc',
            orchestratorCount: 1,
            capabilityOwner: 'moc',
            capabilityCount: capabilityValidation.totalCapabilities,
            invalidCapabilities: [...capabilityValidation.invalid],
            invocationGateway: {
                name: 'MocAI.invokeCapability',
                requestScoped: true,
                sharesInFlightPromises: true,
                syncCounterpart: 'MocAI.invokeCapabilitySync',
                specialistCapabilityCount: capabilityValidation.totalCapabilities,
                systemServiceCount: systemServices.length,
                systemMethodCount: systemServices.reduce((total, module) => total + module.methods.length, 0)
            },
            systemModuleCount: modules.length,
            systemModules: modules
        };
    },

    /**
     * Xử lý câu hỏi từ input element + render vào container.
     * Được gọi từ UI (VD: ask-dao.js).
     *
     * @param {HTMLInputElement} inputElement
     * @param {HTMLElement} container
     * @returns {Promise<{ type: string }>}
     */
    cancelPendingQuery(container) {
        if (!container || (typeof container !== 'object' && typeof container !== 'function')) return false;
        requestVersions.set(container, (requestVersions.get(container) || 0) + 1);
        const controller = requestControllers.get(container);
        if (controller) {
            controller.abort();
            requestControllers.delete(container);
        }
        return true;
    },

    async processQuery(inputElement, container) {
        if (!inputElement || typeof inputElement.value !== 'string') return { type: 'empty' };
        const text = inputElement.value.trim();
        if (!text) return { type: 'empty' };

        // UI requests and direct API requests share the exact same dispatcher.
        const canTrackRequest = container && typeof container === 'object';
        const previousController = canTrackRequest ? requestControllers.get(container) : null;
        if (previousController) previousController.abort();
        const controller = canTrackRequest ? new AbortController() : null;
        const requestId = canTrackRequest ? (requestVersions.get(container) || 0) + 1 : 0;
        if (canTrackRequest) {
            requestVersions.set(container, requestId);
            requestControllers.set(container, controller);
        }

        const requestContext = this.createRequestContext(text, { signal: controller?.signal || null });
        const mocServices = createMocServiceContext(requestContext);
        const inputOptions = {
            requestContext,
            mocServices,
            memoryData: mocServices.memory.getData()
        };
        const parsed = this.invokeCapabilitySync('system:moc-input', 'parse', [text, inputOptions], {
            requestContext, target: text
        });
        const understanding = parsed.understanding || this.invokeCapabilitySync(
            'system:moc-input', 'analyze', [text, inputOptions], { requestContext, target: text }
        );
        const needsRagProgress = RagEngine.isQuestion(text, parsed)
            || understanding.intent === 'SOURCE_VERIFICATION';
        let progress = null;
        if (container && typeof document !== 'undefined' && needsRagProgress) {
            const root = document.createElement('div');
            root.className = 'ask-result ask-rag-live';
            const source = document.createElement('div');
            source.className = 'ask-source';
            source.textContent = 'Văn Hiến · Mộc';
            const query = document.createElement('div');
            query.className = 'ask-query';
            query.textContent = 'Hỏi: "' + text + '"';
            progress = document.createElement('div');
            progress.className = 'ask-intro';
            progress.textContent = 'Đang tra cứu và đối chiếu dữ liệu...';
            root.append(source, query, progress);
            container.replaceChildren(root);
        } else if (container) {
            try { await this.invokeCapability('system:moc-output', 'renderLoading', [container], { requestContext, target: 'loading:' + text }); }
            catch (error) { errorLog('Lỗi render Loading:', error); }
        }

        let result;
        try {
            result = await this.dispatch(text, {
                parsedInput: parsed,
                understanding,
                requestContext,
                signal: controller?.signal,
                isCurrent: () => !canTrackRequest || requestVersions.get(container) === requestId,
                onProgress: state => {
                    if (progress && typeof state?.message === 'string') progress.textContent = state.message;
                }
            });
        } finally {
            if (canTrackRequest && requestControllers.get(container) === controller
                && requestVersions.get(container) === requestId) {
                requestControllers.delete(container);
            }
        }

        if (canTrackRequest && requestVersions.get(container) !== requestId) return { type: 'superseded' };

        // Preserve the legacy catalogue-search contract. Search results are
        // rendered by the catalogue controller, not as an AI answer card.
        if (result?.source === 'agent-guided-search' && Array.isArray(result.meta) && result.meta.length > 0) {
            return { type: 'search' };
        }

        if (container) {
            try { await this.invokeCapability('system:moc-output', 'render', [container, result, text, { requestContext, mocServices: createMocServiceContext(requestContext) }], { requestContext, target: 'render:' + text }); }
            catch (error) {
                errorLog('Lỗi render kết quả:', error);
                const fallback = document.createElement('div');
                fallback.className = 'ask-result ask-error';
                const answer = document.createElement('div');
                answer.className = 'ask-answer';
                answer.textContent = result?.answer || 'Đã xảy ra lỗi.';
                fallback.appendChild(answer);
                container.replaceChildren(fallback);
            }
        }
        return { type: 'answered' };
    },

    /**
     * Validate registry — kiểm tra tính toàn vẹn của MocCapabilityRegistry.
     *
     * @returns {{ ok: boolean, version: string, totalCapabilities: number, errors: string[] }}
     */
    validate() {
        const errors = [];
        const keys = MocCapabilityRegistry && typeof MocCapabilityRegistry.getAllCapabilityIds === 'function'
            ? MocCapabilityRegistry.getAllCapabilityIds()
            : [];
        let capabilityRegistry = null;

        if (!Array.isArray(keys) || keys.length === 0) {
            errors.push('Mộc chưa đăng ký năng lực nào.');
        } else if (typeof MocCapabilityRegistry.validate === 'function') {
            try {
                capabilityRegistry = MocCapabilityRegistry.validate();
                if (!capabilityRegistry || !Array.isArray(capabilityRegistry.invalid)) {
                    errors.push('MocCapabilityRegistry trả về kết quả kiểm định không hợp lệ.');
                } else {
                    for (const key of capabilityRegistry.invalid) {
                        const reason = capabilityRegistry.reasons?.[key] || 'Không rõ nguyên nhân.';
                        errors.push(`Năng lực "${key}": ${reason}`);
                    }
                }
            } catch (err) {
                errors.push(`Không thể kiểm định MocCapabilityRegistry: ${err?.message || 'lỗi không xác định'}`);
            }
        } else {
            errors.push('MocCapabilityRegistry không cung cấp hàm validate().');
        }

        const skillRegistry = validateCapabilitySkillRegistry(Array.isArray(keys) ? keys : []);
        if (!skillRegistry.ok) {
            errors.push('Capability skill registry không khớp MocCapabilityRegistry hiện tại: '
                + 'missing=' + skillRegistry.missingProfiles.join(',')
                + '; stale=' + skillRegistry.staleProfiles.join(','));
        }

        const systemModuleRegistry = this.validateSystemModules();
        if (!systemModuleRegistry.ok) {
            for (const issue of systemModuleRegistry.errors) {
                errors.push('System module registry: ' + issue);
            }
        }

        return {
            ok: errors.length === 0,
            version: MASTER_VERSION,
            skillRegistry,
            capabilityRegistry,
            systemModuleRegistry,
            totalCapabilities: capabilityRegistry?.totalCapabilities || 0,
            errors
        };
    }
};


/*
 * Mộc là root duy nhất. Các nhóm bên dưới là ranh giới năng lực ứng dụng,
 * không phải mô hình ngôn ngữ độc lập. AI Điều phối chỉ nhận kế hoạch từ Mộc.
 */
const invokeCapabilityDirect = MocAI.invokeCapability.bind(MocAI);
const invokeCapabilitySyncDirect = MocAI.invokeCapabilitySync.bind(MocAI);
const invokeLocalModelDirect = MocAI.invokeLocalModel.bind(MocAI);

const mocGameDataHub = Object.freeze({
    getAllWorks: () => invokeCapabilitySyncDirect('system:data-hub', 'getAllWorks', [], { target: 'literature-game-works' }),
    getMetadata: id => invokeCapabilitySyncDirect('system:data-hub', 'getMetadata', [id], { target: id }),
    resolveIdFromQuery: query => invokeCapabilitySyncDirect('system:data-hub', 'resolveIdFromQuery', [query], { target: query }),
    getDetail: (id, options = {}) => invokeCapabilityDirect('system:data-hub', 'getDetail', [id, options], { target: id })
});
const mocGamesAPI = createMocLiteratureGamesCapability({
    dataHub: mocGameDataHub,
    respondWithMoc: (query, options = {}) => MocAI.dispatch(query, options)
});

const mocEcosystem = createMocEcosystem({
    capabilityRegistry: MocCapabilityRegistry,
    invokeCapability: (...args) => invokeCapabilityDirect(...args),
    invokeCapabilitySync: (...args) => invokeCapabilitySyncDirect(...args),
    verifyResult: result => MocAI.verifyResult(result),
    getGovernanceSnapshot: () => ({
        root: 'moc',
        validation: MocAI.validate(),
        ecosystem: mocEcosystem.getStatus()
    }),
    internalModuleHandlers: {
        inference: {
            infer: async (args, options = {}) => {
                const [task, input] = args;
                const allowedTasks = new Set(['moc-response', 'literary-analysis', 'reasoning', 'analysis', 'compare', 'summarize', 'classify', 'extract-claims', 'check-consistency']);
                if (typeof task !== 'string' || !allowedTasks.has(task)) return { status: 'denied', reason: 'unsupported-inference-task' };
                return invokeLocalModelDirect(task, input, options);
            },
            getStatus: () => MocAI.getModelRuntimeStatus()
        },
        games: {
            getModes: args => mocGamesAPI.getModes(...args),
            start: args => mocGamesAPI.start(...args),
            next: args => mocGamesAPI.next(...args),
            submit: args => mocGamesAPI.submit(...args),
            respond: args => mocGamesAPI.respond(...args),
            finish: args => mocGamesAPI.finish(...args),
            getSession: args => mocGamesAPI.getSession(...args)
        },
        'data-extraction': {
            getDatasetSummary: () => invokeCapabilitySyncDirect('system:data-hub', 'getExtractionDatasetSummary', [], { target: 'extraction-datasets' }),
            extractRecords: args => invokeCapabilitySyncDirect('system:data-hub', 'extractRecords', args, { target: args?.[0] || 'extraction' }),
            extractRecordById: args => invokeCapabilitySyncDirect('system:data-hub', 'extractRecordById', args, { target: args?.[1] || 'extraction' }),
            extractDetailById: args => invokeCapabilityDirect('system:data-hub', 'extractDetailById', args, { target: args?.[0] || 'extraction' }),
            validateExtractedRecords: args => invokeCapabilitySyncDirect('system:data-hub', 'validateExtractedRecords', args, { target: 'extraction-validation' })
        }
    }
});

function unwrapMocSpecialistResult(response) {
    if (response?.ok) return response.result;
    const code = response?.code || 'SPECIALIST_DELEGATION_FAILED';
    const target = [response?.moduleId, response?.method].filter(Boolean).join('.');
    const message = code === 'METHOD_NOT_REGISTERED'
        ? 'Năng lực hoặc method chưa được Mộc đăng ký' + (target ? ': ' + target : '.')
        : (response?.error || code);
    const error = new Error(message);
    error.code = code;
    error.status = response?.status || 'failed';
    throw error;
}
MocAI.invokeCapability = async (capabilityId, methodName, args = [], options = {}) => {
    const specialist = mocEcosystem.findSpecialistForModule(capabilityId);
    if (!specialist) return invokeCapabilityDirect(capabilityId, methodName, args, options);
    return unwrapMocSpecialistResult(await mocEcosystem.delegateFromMoc(specialist.agentId, capabilityId, methodName, args, options));
};
MocAI.invokeCapabilitySync = (capabilityId, methodName, args = [], options = {}) => {
    const specialist = mocEcosystem.findSpecialistForModule(capabilityId);
    if (!specialist) return invokeCapabilitySyncDirect(capabilityId, methodName, args, options);
    return unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc(specialist.agentId, capabilityId, methodName, args, options));
};
MocAI.invokeLocalModel = async (task, input, options = {}) => unwrapMocSpecialistResult(
    await mocEcosystem.delegateFromMoc('suy-luan', 'inference', 'infer', [task, input], options)
);
MocAI.games = Object.freeze({
    getModes: (...args) => unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc('game', 'games', 'getModes', args)),
    start: async (...args) => unwrapMocSpecialistResult(await mocEcosystem.delegateFromMoc('game', 'games', 'start', args)),
    next: async (...args) => unwrapMocSpecialistResult(await mocEcosystem.delegateFromMoc('game', 'games', 'next', args)),
    submit: async (...args) => unwrapMocSpecialistResult(await mocEcosystem.delegateFromMoc('game', 'games', 'submit', args)),
    respond: async (...args) => unwrapMocSpecialistResult(await mocEcosystem.delegateFromMoc('game', 'games', 'respond', args)),
    finish: (...args) => unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc('game', 'games', 'finish', args)),
    getSession: (...args) => unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc('game', 'games', 'getSession', args))
});
MocAI.ecosystem = mocEcosystem;
MocAI.masterTruong = mocEcosystem.masterTruong;
MocAI.listSpecialistAIs = () => mocEcosystem.listAgents();
MocAI.getSpecialistAI = agentId => mocEcosystem.getAgent(agentId);
MocAI.getSpecialistMaster = agentId => mocEcosystem.getMaster(agentId);
MocAI.getEcosystemStatus = () => mocEcosystem.getStatus();
MocAI.getEcosystemAuditLog = () => mocEcosystem.getAuditLog();
MocAI.aiCoordinator = Object.freeze({
    id: 'ai-dieu-phoi', name: 'AI Điều phối', role: 'moc-owned-inter-agent-communication-broker',
    reportsTo: 'moc',
    coordinate: plan => mocEcosystem.coordinateFromMoc(plan),
    relayMessage: message => mocEcosystem.sendMessageFromMoc(message),
    getInbox: agentId => mocEcosystem.getMessagesForAgent(agentId)
});
MocAI.coordinateSpecialists = plan => mocEcosystem.coordinateFromMoc(plan);
MocAI.relaySpecialistMessage = message => mocEcosystem.sendMessageFromMoc(message);
MocAI.getSpecialistInbox = agentId => mocEcosystem.getMessagesForAgent(agentId);
MocAI.delegateToAI = (agentId, moduleId, methodName, args = [], options = {}) => mocEcosystem.delegateFromMoc(agentId, moduleId, methodName, args, options);
MocAI.dataExtraction = Object.freeze({
    getDatasetSummary: () => unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc('trich-xuat', 'data-extraction', 'getDatasetSummary', [])),
    extractRecords: (dataset, options = {}) => unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc('trich-xuat', 'data-extraction', 'extractRecords', [dataset, options])),
    extractRecordById: (dataset, id, options = {}) => unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc('trich-xuat', 'data-extraction', 'extractRecordById', [dataset, id, options])),
    extractDetailById: async (id, fields = [], options = {}) => unwrapMocSpecialistResult(await mocEcosystem.delegateFromMoc('trich-xuat', 'data-extraction', 'extractDetailById', [id, fields, options])),
    validateRecords: records => unwrapMocSpecialistResult(mocEcosystem.delegateSyncFromMoc('trich-xuat', 'data-extraction', 'validateExtractedRecords', [records]))
});
MocAI.getFullModuleCatalog = () => ({
    capabilities: MocCapabilityRegistry.getAllCapabilityIds().map(id => {
        const info = MocCapabilityRegistry.getCapabilityInfo(id);
        return { id, name: info?.name || id, methods: Object.keys(info?.methods || {}) };
    }),
    specialistGroups: mocEcosystem.listAgents(),
    modules: mocEcosystem.listAgents().flatMap(agent => agent.modules.map(module => ({ ...module, agentId: agent.id, masterId: agent.master.id }))),
    masterTruong: { id: mocEcosystem.masterTruong.id, name: mocEcosystem.masterTruong.name },
    coordinator: { id: MocAI.aiCoordinator.id, name: MocAI.aiCoordinator.name, reportsTo: 'moc' }
});
const validateMocWithoutEcosystem = MocAI.validate.bind(MocAI);
MocAI.validate = () => ({ ...validateMocWithoutEcosystem(), ecosystemStatus: mocEcosystem.getStatus() });
const architectureStatusWithoutEcosystem = MocAI.getArchitectureStatus.bind(MocAI);
MocAI.getArchitectureStatus = () => ({
    ...architectureStatusWithoutEcosystem(),
    specialistGroups: mocEcosystem.getStatus(),
    coordinator: { id: MocAI.aiCoordinator.id, reportsTo: 'moc' }
});

// Legacy names resolve to this exact Mộc object.
export const MasterAI = MocAI;
export const AIDispatcher = MocAI;

// =====================================================================
// PHẦN 8: LOG KHỞI TẠO
// =====================================================================
if (typeof console !== 'undefined' && console.log) {
    const capabilityCount = MocCapabilityRegistry.getAllCapabilityIds().length;
    console.log(
        `%c[MASTER] Văn Hiến Mộc v${MOC_VERSION} (Native Orchestrator) sẵn sàng. `
        + `Sở hữu và điều phối ${capabilityCount} năng lực.`,
        'color: #2e8b57; font-weight: bold;'
    );
    console.log(
        `%c[TRIẾT LÝ] Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng.`,
        'color: #c9a96e; font-style: italic;'
    );
}

// =====================================================================
// GHI CHÚ CHO NGƯỜI BẢO TRÌ
// =====================================================================
/**
 * SAU KHI DÙNG master.js v0.0.0:
 *
 * 1. Lớp tương thích cũ được ánh xạ vào các năng lực của Mộc:
 *    - `MocCapabilityMap['praiser']` → `MocCapabilityMap['khuc-tan-thuong']`
 *    - `MocCapabilityMap['critic']`  → `MocCapabilityMap['goi-mo']`
 *    - `MocCapabilityMap['praiser'].getQuickHighlight` → `MocCapabilityMap['khuc-tan-thuong'].getQuickComment`
 *
 * 2. Đã đổi label trong báo cáo pipeline:
 *    - "Vẻ đẹp Tán thưởng"  → "Khúc Tán Thưởng"
 *    - "Góc nhìn Phản biện" → "Lời Gợi Mở"
 *
 * 3. Đã thêm fallback graceful:
 *    - Mỗi năng lực có fallback riêng do Mộc quản lý.
 *    - Không để lỗi một năng lực làm sập toàn bộ luồng.
 *
 * 4. KHÔNG có trường điểm số trong file này.
 *
 * 5. Tương thích ngược:
 *    - Giữ nguyên signature `MasterAI.dispatch`, `MasterAI.processQuery`.
 *    - Giữ nguyên export `AIDispatcher`.
 */
