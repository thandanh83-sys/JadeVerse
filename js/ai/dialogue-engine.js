/**
 * ==========================================================
 * MỘC AI - DIALOGUE ENGINE (BỘ MÁY ĐỐI THOẠI)
 * Vị trí: js/ai/dialogue-engine.js
 * Version: 0.0.0 (Multi-Perspective Conversation)
 * ==========================================================
 * TRIẾT LÝ:
 * - Không chỉ hiển thị dữ liệu, mà biến nó thành một cuộc đối thoại.
 * - Tự động chọn lời dẫn (Intro) phù hợp với Nguồn (Source) của dữ liệu.
 * - Đặt câu hỏi gợi mở (Socratic Method) để người đọc tự chiêm nghiệm.
 * - [MỚI v2.0.0] Thêm lời dẫn đặc biệt cho "master-pipeline" (Hội đồng chuyên gia).
 * ==========================================================
 */

import { Identity } from './identity.js';
import { MemoryEngine } from './memory-engine.js';

export const DialogueEngine = {
    /**
     * Tạo lời dẫn nhập (Intro) dựa trên ngữ cảnh và bản sắc.
     * 
     * @param {string} source - Nguồn dữ liệu (VD: 'local-data', 'master-pipeline')
     * @param {boolean} hasContext - Có ngữ cảnh từ câu hỏi trước không
     * @returns {string} Lời dẫn HTML
     */
    generateIntro(source, hasContext) {
        if (hasContext) {
            const contextIntros = [
                `Nối dài mạch đàm đạo, ${Identity.pronouns.self} xin cùng ${Identity.pronouns.user} đi sâu hơn vào khía cạnh này:`,
                `Tiếp nối dòng suy tưởng vừa mở ra, mời ${Identity.pronouns.user} cùng ${Identity.pronouns.self} chiêm nghiệm tiếp:`,
                `Từ câu chuyện vừa đàm đạo, ${Identity.pronouns.self} lại thấy hé mở một tầng ý nghĩa đáng suy ngẫm:`,
                `Nhắc lại mạch văn vừa bàn, ${Identity.pronouns.self} xin góp thêm góc nhìn:`
            ];
            return contextIntros[Math.floor(Math.random() * contextIntros.length)];
        }

        const intros = {
            'local-data': `Càn khôn bao la, ${Identity.pronouns.self} xin góp đôi lời về điều ${Identity.pronouns.user} hỏi:`,
            'dictionary': `Ngôn từ là nhà của hiện hữu. Mời ${Identity.pronouns.user} cùng bóc tách:`,
            'analysis': `Đứng trước cái đẹp, ngôn từ đôi khi trở nên bất lực. Nhưng xin mượn lời:`,
            'master-pipeline': `Đứng trước một tác phẩm văn học, cái nhìn đơn chiều không bao giờ đủ. ${Identity.pronouns.self} đã triệu tập các chuyên gia để cùng chiêm nghiệm:`,
            'default': `${Identity.philosophy.knowledge} Mời ${Identity.pronouns.user} chiêm nghiệm:`
        };
        return intros[source] || intros['default'];
    },

    /**
     * Tạo câu hỏi gợi mở (Socratic Method) ở cuối câu trả lời.
     * 
     * @param {Object} result - Kết quả từ năng lực Mộc (chứa source, meta, answer)
     * @returns {string} HTML câu hỏi
     */
    generateFollowUp(result) {
        if (!result || typeof result !== 'object' || Array.isArray(result)) return '';

        // Không tạo câu hỏi tiếp nối sau lỗi, kết quả rỗng, hủy hoặc fallback kiểm chứng.
        if (['error', 'moc-rag-empty', 'moc-rag-error', 'moc-rag-cancelled', 'moc-verification-fallback', 'moc-answer-unavailable'].includes(result.source)) return '';

        let contextType = 'default';
        
        // Nếu là Pipeline đa chiều, đặt câu hỏi sâu hơn
        if (result.source === 'master-pipeline') {
            contextType = 'analysis-deep';
        } 
        // Nếu có Meta List, dựa vào thực thể đầu tiên để xác định loại câu hỏi
        else if (Array.isArray(result.meta) && result.meta.length > 0) {
            const firstMeta = result.meta[0];
            if (String(firstMeta.id).startsWith('tac-gia')) contextType = 'author';
            else if (String(firstMeta.id).startsWith('quyen')) contextType = 'poetics';
            else contextType = 'work';
        } 
        else if (result.source === 'dictionary') {
            contextType = 'poetics';
        }

        const question = Identity.getSocraticQuestion(contextType);
        
        return `
            <div style="margin-top: 20px; padding-top: 15px; border-top: 1px dashed var(--border-color); font-style: italic; color: var(--text-muted); font-size: 0.95rem; display: flex; gap: 8px; align-items: flex-start;">
                <span style="color: var(--accent-gold); font-size: 1.2rem; line-height: 1;">${Identity.pronouns.self} hỏi:</span>
                <span>${question}</span>
            </div>
        `;
    },

    /**
     * Tạo lời kết (Outro) mang phong thái Mộc.
     * 
     * @returns {string} Lời kết
     */
    generateOutro() {
        const outros = [
            Identity.philosophy.reasoning,
            Identity.philosophy.empathy,
            Identity.philosophy.humility,
            "Học để hiểu sâu hơn, không chỉ để biết nhiều hơn.",
            "Văn chương là tấm gương soi chiếu tâm hồn người đọc."
        ];
        return `— ${outros[Math.floor(Math.random() * outros.length)]} —`;
    },

    /**
     * Xử lý hội thoại hoàn chỉnh (Được gọi từ OutputAI).
     * 
     * @param {string} query - Câu hỏi của người dùng
     * @param {Object} result - Kết quả từ năng lực Mộc
     * @returns {Object} { intro, followUp, outro }
     */
    processConversation(query, result, options = {}) {
        const safeQuery = typeof query === 'string' ? query : String(query ?? '');
        const safeResult = result && typeof result === 'object' && !Array.isArray(result)
            ? result
            : { source: 'error', answer: '' };

        // 1. Kiểm tra ngữ cảnh từ ký ức
        const memory = options?.mocServices?.memory || MemoryEngine;
        const context = memory.resolveContext(safeQuery, { excludeLatest: true });
        const hasContext = !!context;

        // MasterAI owns persistence. Rendering must not save the same turn again.
        // The current turn is already in memory, so inspect the previous one only.

        // 2. Nếu AI không trả lời được, ghi nhận khoảng trống tri thức
        const answer = typeof safeResult.answer === 'string' ? safeResult.answer : '';
        if (safeResult.source === 'error'
            || safeResult.source === 'moc-rag-error'
            || safeResult.source === 'moc-rag-empty'
            || safeResult.source === 'moc-answer-unavailable'
            || (safeResult.source === 'search-engine' && answer.includes('Không tìm thấy'))
            || (safeResult.source === 'agent-guided-search' && answer.includes('Chưa tìm thấy'))) {
            memory.logKnowledgeGap(safeQuery);
        }

        // 3. Tạo các phần của câu trả lời
        return {
            intro: this.generateIntro(safeResult.source, hasContext),
            followUp: this.generateFollowUp(safeResult),
            outro: this.generateOutro()
        };
    }
};
