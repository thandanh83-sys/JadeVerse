/**
 * RAG ENGINE — truy xuất bằng DataHub, tổng hợp bằng Native Mộc Core.
 * Không tải mô hình, không dùng Web Worker suy luận và không gọi dịch vụ AI ngoài.
 */
import { DataHub } from '../network/data-hub.js';
import { SmartInputParser } from '../ai/smart-input-parser.js';
import { getNativeMocCore } from './moc-core.js';

export class RagEngine {
    constructor() {
        this.moc = getNativeMocCore();
    }

    static isQuestion(input) {
        const text = String(input || '').trim();
        if (!text) return false;
        const opening = /^(?:xin\s+chào|xin\s+chao|chào|chao|hello|hi|cảm\s+ơn|cam\s+on|thank)(?=$|[\s,!.?;:…])/i.test(text);
        if (opening) return true;
        const parsed = SmartInputParser.parse(text);
        const specialist = new Set([
            'find-works-by-era', 'find-authors-by-era', 'get-historical-context',
            'translate-work', 'get-character-info', 'fortune'
        ]);
        if (parsed.isFactoid || parsed.isDeepQuery || specialist.has(parsed.intent)) return false;
        return parsed.intent !== 'search';
    }

    cleanText(value) {
        return String(value || '')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    async retrieve(question) {
        let found = [];
        try {
            const response = await DataHub.search(question);
            found = Array.isArray(response) ? response : [];
        } catch (error) {
            console.warn('[RAG] Không truy xuất được DataHub:', error);
        }

        const candidates = found.filter(record =>
            record && typeof record === 'object' && !Array.isArray(record)
            && typeof record.id === 'string' && record.id.trim()
        ).slice(0, 5);

        const records = await Promise.all(candidates.map(async record => {
            const metadata = DataHub.getMetadata?.(record.id);
            const base = metadata?.data && typeof metadata.data === 'object' && !Array.isArray(metadata.data)
                ? metadata.data : {};
            let detail = {};
            if (record.type === 'tinh-hoa' || record.type === 'ky-tai') {
                try {
                    const result = await DataHub.getDetail(record.id);
                    if (result && typeof result === 'object' && !Array.isArray(result)) detail = result;
                } catch (error) {
                    console.warn('[RAG] Không tải được hồ sơ chi tiết:', record.id, error);
                }
            }
            const data = { ...base, ...detail };
            const content = detail.content || record.content || data.content || data.desc || data.description || data.bio || '';
            return {
                ...record,
                title: record.title || data.title || data.name || '',
                author: record.author || data.author || '',
                type: record.type || metadata?.group || '',
                data,
                content: this.cleanText(content)
            };
        }));
        return { records };
    }

    async ask(question, { onProgress, onToken, resolveConversationContext } = {}) {
        const text = typeof question === 'string' ? question.trim().slice(0, 5000) : '';
        if (!text) return { answer: 'Hãy nhập câu hỏi trước khi tra cứu.', source: 'empty', meta: [] };
        try {
            const context = typeof resolveConversationContext === 'function' ? await resolveConversationContext() : {};
            const retrievalQuery = typeof context?.retrievalQuery === 'string' && context.retrievalQuery.trim()
                ? context.retrievalQuery.trim()
                : text;
            onProgress?.({ stage: 'retrieval', message: 'Đang tra cứu kho dữ liệu Văn Hiến...' });
            const retrieved = await this.retrieve(retrievalQuery);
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
            console.error('[RAG] Lỗi xử lý bằng Native Mộc:', error);
            return {
                answer: 'Đã tra cứu dữ liệu nhưng Mộc chưa thể hoàn tất việc đối chiếu. Hãy thử lại sau.',
                detail: error?.message || 'Lỗi runtime nội bộ',
                source: 'moc-rag-error', meta: []
            };
        }
    }
}
