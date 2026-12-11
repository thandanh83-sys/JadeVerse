/**
 * RAG ENGINE — truy xuất bằng DataHub, tổng hợp bằng Native Mộc Core.
 * Không tải mô hình, không dùng Web Worker suy luận và không gọi dịch vụ AI ngoài.
 */
import { DataHub } from '../network/data-hub.js';
import { SmartInputParser } from '../ai/smart-input-parser.js';
import { getNativeMocCore } from './moc-core.js';
import { stripHtml } from '../utils.js';
import { recordMocTrace } from '../ai/request-trace.js';

export class RagEngine {
    constructor() {
        this.moc = getNativeMocCore();
    }

    static isQuestion(input, parsedInput = null) {
        const text = String(input || '').trim();
        if (!text) return false;
        const opening = /^(?:xin\s+chào|xin\s+chao|chào|chao|hello|hi|cảm\s+ơn|cam\s+on|thank)(?=$|[\s,!.?;:…])/i.test(text);
        if (opening) return true;
        // Mộc has already parsed this request before deciding whether it belongs
        // to RAG. Reuse that result to keep routing consistent and avoid parsing twice.
        const parsed = parsedInput && typeof parsedInput === 'object'
            && !Array.isArray(parsedInput) && typeof parsedInput.intent === 'string'
            ? parsedInput
            : SmartInputParser.parse(text);
        const specialist = new Set([
            'find-works-by-era', 'find-authors-by-era', 'get-historical-context',
            'translate-work', 'get-character-info', 'fortune'
        ]);
        if (parsed.isFactoid || parsed.isDeepQuery || specialist.has(parsed.intent)) return false;
        return parsed.intent !== 'search';
    }

    cleanText(value) {
        return stripHtml(typeof value === 'string' ? value : '');
    }

    async retrieve(question, { signal, invokeCapability, requestContext } = {}) {
        const retrievalStartedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
        recordMocTrace(requestContext, 'rag-retrieval', 'started');
        if (signal?.aborted) throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });

        // Production calls are delegated back to Mộc's one invocation gateway.
        // Direct DataHub access remains only as a compatibility path for isolated
        // consumers/tests that instantiate RagEngine without the Mộc adapter.
        const invokeDataHub = (method, args, target) => typeof invokeCapability === 'function'
            ? invokeCapability('system:data-hub', method, args, { requestContext, target })
            : DataHub[method](...args);

        // A failed retrieval is not equivalent to a successful search with
        // zero matches. Let ask() classify infrastructure failures separately.
        const searchOptions = typeof invokeCapability === 'function'
            ? { requestContext, ...(signal ? { signal } : {}) }
            : (signal ? { signal } : {});
        // Prefer a uniquely resolved catalogue entity embedded in the
        // natural-language question; do not let generic tokens select another work.
        let resolved = null;
        const resolveStartedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
        recordMocTrace(requestContext, 'rag-entity-resolution', 'started');
        try {
            // DataHub's compatibility resolver is synchronous, while the
            // Mộc invocation gateway may return a Promise. Await supports both.
            resolved = await invokeDataHub('resolveIdFromQuery', [question], question);
        } catch {
            resolved = null;
        }
        const resolveEndedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
        recordMocTrace(requestContext, 'rag-entity-resolution', resolved?.id ? 'matched' : 'not-found', {
            durationMs: Math.max(0, Math.round(resolveEndedAt - resolveStartedAt))
        });
        let found = [];
        if (resolved?.id && resolved?.group) {
            const metadata = await invokeDataHub('getMetadata', [resolved.id], resolved.id);
            if (metadata?.data && typeof metadata.data === 'object') {
                found = [{
                    id: resolved.id,
                    title: metadata.data.title || metadata.data.name || '',
                    author: metadata.data.author || '',
                    type: resolved.group,
                    data: metadata.data
                }];
            }
        }
        if (!found.length) {
            const searchStartedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
            recordMocTrace(requestContext, 'rag-datahub-search', 'started');
            const response = await invokeDataHub('search', [question, searchOptions], question);
            found = Array.isArray(response) ? response : [];
            const searchEndedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
            recordMocTrace(requestContext, 'rag-datahub-search', 'completed', {
                durationMs: Math.max(0, Math.round(searchEndedAt - searchStartedAt)),
                candidateCount: found.length
            });
        } else {
            recordMocTrace(requestContext, 'rag-datahub-search', 'skipped', { candidateCount: found.length });
        }

        const candidates = found.filter(record =>
            record && typeof record === 'object' && !Array.isArray(record)
            && typeof record.id === 'string' && record.id.trim()
        ).slice(0, 5);

        const detailStartedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
        recordMocTrace(requestContext, 'rag-record-details', 'started', { candidateCount: candidates.length });
        const records = await Promise.all(candidates.map(async record => {
            const metadata = await invokeDataHub('getMetadata', [record.id], record.id);
            const base = metadata?.data && typeof metadata.data === 'object' && !Array.isArray(metadata.data)
                ? metadata.data : {};
            let detail = {};
            if (record.type === 'tinh-hoa' || record.type === 'ky-tai') {
                try {
                    const result = await invokeDataHub('getDetail', [record.id, { signal }], record.id);
                    if (result && typeof result === 'object' && !Array.isArray(result)) detail = result;
                } catch (error) {
                    if (signal?.aborted || error?.name === 'AbortError') throw error;
                    console.warn('[RAG] Không tải được hồ sơ chi tiết:', record.id, error);
                }
            }
            const data = { ...base, ...detail };
            // Prefer the full detail/metadata text over the short search excerpt.
            const content = detail.content || data.content || record.content || data.desc || data.description || data.bio || '';
            return {
                ...record,
                title: record.title || data.title || data.name || '',
                author: record.author || data.author || '',
                type: record.type || metadata?.group || '',
                data,
                content: this.cleanText(content)
            };
        }));
        const detailEndedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
        recordMocTrace(requestContext, 'rag-record-details', 'completed', {
            durationMs: Math.max(0, Math.round(detailEndedAt - detailStartedAt)),
            recordCount: records.length
        });
        const retrievalEndedAt = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
        recordMocTrace(requestContext, 'rag-retrieval', 'completed', {
            durationMs: Math.max(0, Math.round(retrievalEndedAt - retrievalStartedAt)),
            recordCount: records.length
        });
        return { records };
    }

    async ask(question, { onProgress, onToken, resolveConversationContext, signal, invokeCapability, requestContext } = {}) {
        const text = typeof question === 'string' ? question.trim().slice(0, 5000) : '';
        if (!text) return { answer: 'Hãy nhập câu hỏi trước khi tra cứu.', source: 'empty', meta: [] };
        try {
            const context = typeof resolveConversationContext === 'function' ? await resolveConversationContext() : {};
            if (signal?.aborted) throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
            const retrievalQuery = typeof context?.retrievalQuery === 'string' && context.retrievalQuery.trim()
                ? context.retrievalQuery.trim()
                : text;
            onProgress?.({ stage: 'retrieval', message: 'Đang tra cứu kho dữ liệu Văn Hiến...' });
            const retrieved = await this.retrieve(retrievalQuery, { signal, invokeCapability, requestContext });
            if (signal?.aborted) throw Object.assign(new Error('RAG request was aborted.'), { name: 'AbortError' });
            if (!retrieved.records.length) {
                return {
                    answer: 'Chưa tìm thấy bản ghi đủ liên quan trong dữ liệu Văn Hiến để trả lời câu hỏi này. Mộc không tự bổ sung thông tin ngoài kho dữ liệu.',
                    source: 'moc-rag-empty', meta: []
                };
            }
            onProgress?.({ stage: 'reasoning', message: 'Mộc đang đối chiếu dữ kiện và trạng thái kiểm chứng...' });
            const result = this.moc.answer(text, retrieved.records, context);
            if (!result?.answer) {
                return { answer: 'Các bản ghi tìm được chưa cung cấp đủ căn cứ để trả lời câu hỏi này.', source: 'moc-rag-empty', meta: [] };
            }
            onProgress?.({ stage: 'validation', message: 'Đang kiểm tra ID nguồn...' });
            onToken?.(result.answer);
            return result;
        } catch (error) {
            recordMocTrace(requestContext, 'rag', signal?.aborted || error?.name === 'AbortError' ? 'cancelled' : 'failed', {
                errorCode: String(error?.code || error?.name || 'RAG_ERROR').slice(0, 80)
            });
            if (signal?.aborted || error?.name === 'AbortError') {
                return { answer: '', source: 'moc-rag-cancelled', meta: [] };
            }
            console.error('[RAG] Lỗi xử lý bằng Native Mộc:', error);
            return {
                answer: 'Đã tra cứu dữ liệu nhưng Mộc chưa thể hoàn tất việc đối chiếu. Hãy thử lại sau.',
                detail: error?.message || 'Lỗi runtime nội bộ',
                source: 'moc-rag-error', meta: []
            };
        }
    }
}
