/**
 * MỘC — DIALOGUE ENGINE
 * Lớp biểu đạt hội thoại; không tạo nhân cách hay bộ điều phối thứ hai.
 */
import { Identity } from './identity.js';
import { MemoryEngine } from './memory-engine.js';

const FAILED_SOURCES = new Set([
    'error', 'moc-rag-empty', 'moc-rag-error', 'moc-rag-cancelled',
    'moc-verification-fallback', 'moc-answer-unavailable'
]);

export const DialogueEngine = {
    generateIntro(source, hasContext) {
        if (hasContext) return 'Tiếp nối mạch văn đang trao đổi:';
        const intros = {
            dictionary: 'Về khái niệm này:',
            analysis: 'Có thể phân tích vấn đề qua các luận điểm sau:',
            'master-pipeline': 'Mộc tổng hợp các góc nhìn có căn cứ như sau:',
            'local-data': 'Theo dữ liệu hiện có:',
            'moc-native-grounded': 'Dựa trên thông tin đã đối chiếu:',
            default: 'Mộc trả lời như sau:'
        };
        return intros[source] || intros.default;
    },

    generateFollowUp(result, options = {}) {
        if (!result || typeof result !== 'object' || Array.isArray(result)) return '';
        if (FAILED_SOURCES.has(result.source)) return '';
        const suggested = typeof result.suggestedQuestion === 'string' ? result.suggestedQuestion.trim() : '';
        if (!options.includeFollowUp && !suggested) return '';
        const question = suggested || Identity.getSocraticQuestion(options.contextType || 'default');
        if (!question) return '';
        return `
            <div class="moc-follow-up" role="note">
                <span class="moc-follow-up-label">Câu hỏi gợi mở:</span>
                <span>${question}</span>
            </div>
        `;
    },

    generateOutro() {
        return '';
    },

    processConversation(query, result, options = {}) {
        const safeQuery = typeof query === 'string' ? query : String(query ?? '');
        const safeResult = result && typeof result === 'object' && !Array.isArray(result)
            ? result
            : { source: 'error', answer: '' };
        const memory = options?.mocServices?.memory || MemoryEngine;
        const context = memory.resolveContext(safeQuery, { excludeLatest: true });
        const answer = typeof safeResult.answer === 'string' ? safeResult.answer : '';

        if (FAILED_SOURCES.has(safeResult.source)
            || (safeResult.source === 'search-engine' && answer.includes('Không tìm thấy'))
            || (safeResult.source === 'agent-guided-search' && answer.includes('Chưa tìm thấy'))) {
            memory.logKnowledgeGap(safeQuery);
        }

        return {
            intro: this.generateIntro(safeResult.source, Boolean(context)),
            followUp: this.generateFollowUp(safeResult, options),
            outro: this.generateOutro()
        };
    }
};
