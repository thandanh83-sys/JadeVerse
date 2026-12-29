/**
 * MỘC — DIALOGUE ENGINE
 * Lớp biểu đạt hội thoại; không tạo nhân cách hay bộ điều phối thứ hai.
 */
import { Identity } from './identity.js';
import { MemoryEngine } from './memory-engine.js';

const FAILED_SOURCES = new Set([
    'error', 'empty', 'moc-input-invalid',
    'moc-rag-empty', 'moc-rag-error', 'moc-rag-degraded', 'moc-rag-cancelled',
    'moc-verification-fallback', 'moc-answer-unavailable'
]);

export const DialogueEngine = {
    generateIntro() {
        // Không chèn lời dẫn theo khuôn; để câu trả lời bắt đầu tự nhiên.
        return '';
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
