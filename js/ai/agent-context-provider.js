/**
 * ==========================================================
 * AGENT CONTEXT PROVIDER — CHEN 11 AGENT VÀO RAG
 * Vị trí: js/ai/agent-context-provider.js
 * Version: 1.0.0
 * ==========================================================
 * Khi RAG cần trả lời, nó gọi file này để:
 * - LiteratureAgent: trích tác giả, tác phẩm, thể loại
 * - PoeticsAgent: biểu tượng, điển tích
 * - KnowledgeAgent: graph quan hệ (tác giả ↔ tác phẩm)
 * - HistoryAgent: bối cảnh lịch sử
 * - CharacterAgent: nhân vật trong tác phẩm
 * - AnalysisAgent: phân tích thi pháp
 * 
 * Tất cả context này được GHÉP vào prompt trước khi gửi Mộc.
 * ==========================================================
 */

import { AgentMap } from './agents/index.js';
import { DataHub } from '../network/data-hub.js';

/**
 * Lấy context giàu từ tất cả Agent liên quan.
 * @param {Array} records - Kết quả từ DataHub.search()
 * @param {string} question - Câu hỏi gốc
 * @returns {Promise<string>} Context đã được làm giàu
 */
export async function enrichContextWithAgents(records, question) {
    if (!Array.isArray(records) || records.length === 0) return '';

    const enrichments = [];

    // 1. LiteratureAgent: Trích tác giả, tác phẩm
    try {
        const litAgent = AgentMap['literature'];
        if (litAgent) {
            for (const record of records.slice(0, 3)) {
                if (record.type === 'tinh-hoa' && record.author) {
                    enrichments.push(`[Tác giả của "${record.title}"]: ${record.author}`);
                }
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] Literature lỗi:', e); }

    // 2. PoeticsAgent: Biểu tượng trong câu hỏi
    try {
        const poeticsAgent = AgentMap['poetics'];
        if (poeticsAgent && poeticsAgent.extractSymbols) {
            for (const record of records.slice(0, 2)) {
                const symbols = await poeticsAgent.extractSymbols(record.content || '');
                if (symbols?.length) {
                    enrichments.push(`[Biểu tượng trong "${record.title}"]: ${symbols.slice(0, 3).map(s => s.keyword).join(', ')}`);
                }
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] Poetics lỗi:', e); }

    // 3. KnowledgeAgent: Graph quan hệ (CHEN GRAPH VÀO RAG)
    try {
        for (const record of records.slice(0, 2)) {
            const graph = DataHub.getGraph?.(record.id);
            if (graph) {
                if (graph.author) {
                    enrichments.push(`[Quan hệ] "${record.title}" được viết bởi ${graph.author.title || graph.author.name}`);
                }
                if (graph.relatedWorks?.length) {
                    enrichments.push(`[Tác phẩm cùng thể loại]: ${graph.relatedWorks.slice(0, 3).map(w => w.title).join(', ')}`);
                }
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] Knowledge lỗi:', e); }

    // 4. HistoryAgent: Bối cảnh lịch sử
    try {
        const historyAgent = AgentMap['history'];
        if (historyAgent?.analyze) {
            const historyResult = await historyAgent.analyze(question);
            if (historyResult?.answer) {
                enrichments.push(`[Bối cảnh lịch sử]: ${historyResult.answer.slice(0, 300)}`);
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] History lỗi:', e); }

    // 5. CharacterAgent: Nhân vật (nếu có)
    try {
        const characterAgent = AgentMap['character'];
        if (characterAgent?.analyze) {
            const charResult = await characterAgent.analyze(question);
            if (charResult?.answer) {
                enrichments.push(`[Nhân vật]: ${charResult.answer.slice(0, 200)}`);
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] Character lỗi:', e); }

    // 6. AnalysisAgent: Phân tích thi pháp (nếu là tác phẩm)
    try {
        const analysisAgent = AgentMap['analysis'];
        if (analysisAgent?.analyze) {
            const analysisResult = await analysisAgent.analyze({
                title: records[0].title,
                content: records[0].content
            });
            if (analysisResult?.answer) {
                enrichments.push(`[Phân tích]: ${analysisResult.answer.slice(0, 250)}`);
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] Analysis lỗi:', e); }

    // 7. TranslationAgent: Dịch Hán Việt (nếu có)
    try {
        const translationAgent = AgentMap['translation'];
        if (translationAgent?.analyze && /Hán|chữ nho|漢/.test(question)) {
            const transResult = await translationAgent.analyze(question);
            if (transResult?.answer) {
                enrichments.push(`[Dịch Hán Việt]: ${transResult.answer.slice(0, 200)}`);
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] Translation lỗi:', e); }

    // 8. ComparisonAgent: So sánh (nếu hỏi so sánh)
    try {
        const comparisonAgent = AgentMap['comparison'];
        if (comparisonAgent?.analyze && /so sánh|giống|khác/.test(question) && records.length >= 2) {
            const compResult = await comparisonAgent.analyze(question);
            if (compResult?.answer) {
                enrichments.push(`[So sánh]: ${compResult.answer.slice(0, 300)}`);
            }
        }
    } catch (e) { console.warn('[AGENT-CTX] Comparison lỗi:', e); }

    if (enrichments.length === 0) return '';

    return `\n\n=== NGỮ CẢNH BỔ SUNG TỪ CÁC AGENT ===\n${enrichments.join('\n')}`;
}
