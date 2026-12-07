/**
 * AGENT CONTEXT PROVIDER — Huy động đủ 11 Agent, chạy song song có ngữ cảnh ngữ nghĩa
 */
import { MocCapabilityMap } from './capabilities/index.js';
import { InputUnderstanding } from './input-understanding.js';
import { cleanPlainText } from './capabilities/agent-semantics.js';

export async function enrichContextWithAgents(records, question, options = {}) {
    if (!Array.isArray(records) || records.length === 0) return '';

    const safeQuestion = typeof question === 'string' ? question : String(question ?? '');
    const understanding = options?.understanding || InputUnderstanding.analyze(safeQuestion);
    const validRecords = records.filter(record =>
        record && typeof record === 'object' && !Array.isArray(record)
        && typeof record.id === 'string' && record.id.trim()
    );
    if (validRecords.length === 0) return '';
    const topRecord = validRecords[0];
    const topRecordContent = typeof topRecord.content === 'string' ? topRecord.content : '';
    const topRecordTitle = typeof topRecord.title === 'string' ? topRecord.title : '';
    const agentContext = {
        understanding,
        originalQuery: safeQuestion,
        activeEntity: topRecord
    };

    const enrichments = [];
    const topRecords = validRecords.slice(0, 3);
    const adaptedNorm = understanding?.adaptedText || safeQuestion.toLowerCase();

    const tasks = [
        // 1. LiteratureAgent
        (async () => {
            try {
                const agent = MocCapabilityMap['literature'];
                if (agent?.findAuthor) {
                    const result = await agent.findAuthor(safeQuestion, agentContext);
                    if (result?.answer && !result.answer.startsWith('Không tìm thấy')) {
                        return `[Văn học]: ${cleanPlainText(result.answer, 240)}`;
                    }
                }
            } catch (e) {}
            return null;
        })(),

        // 2. PoeticsAgent — trích xuất biểu tượng thật trong văn bản
        (async () => {
            try {
                const agent = MocCapabilityMap['poetics'];
                if (agent?.extractSymbols && topRecordContent.trim()) {
                    const symbols = await agent.extractSymbols(topRecordContent, 3);
                    if (symbols?.length) {
                        return `[Biểu tượng]: ${symbols.slice(0, 3).map(s => s.keyword || s).join(', ')}`;
                    }
                }
            } catch (e) {}
            return null;
        })(),

        // 3. KnowledgeAgent — luôn đi qua Agent để lấy đồ thị quan hệ
        (async () => {
            try {
                const agent = MocCapabilityMap['knowledge'];
                if (agent?.getRelationGraph) {
                    const graph = await agent.getRelationGraph(topRecord.id);
                    if (graph) {
                        const parts = [];
                        if (graph.author) parts.push(`tác giả ${graph.author.title || graph.author.name}`);
                        if (graph.relatedWorks?.length) parts.push(`cùng thể loại: ${graph.relatedWorks.slice(0, 2).map(w => w.title).join(', ')}`);
                        if (parts.length) return `[Quan hệ]: ${parts.join('; ')}`;
                    }
                }
            } catch (e) {}
            return null;
        })(),

        // 4. HistoryAgent — gọi khi có tín hiệu thời kỳ/bối cảnh lịch sử
        (async () => {
            try {
                const agent = MocCapabilityMap['history'];
                const needsHistory = Boolean(
                    understanding?.entities?.eras?.length
                    || /\b(thoi|trieu dai|the ky|lich su|boi canh|hoan canh|nam nao)\b/i.test(adaptedNorm)
                );
                if (agent?.analyze && needsHistory) {
                    if (!needsHistory && understanding?.intent === 'CATALOG_SEARCH') return null;
                    const result = await agent.analyze(safeQuestion, agentContext);
                    if (result?.answer && !result.answer.startsWith('Không tìm thấy')) {
                        return `[Lịch sử]: ${cleanPlainText(result.answer, 220)}`;
                    }
                }
            } catch (e) {}
            return null;
        })(),

        // 5. CharacterAgent — kích hoạt khi câu hỏi chạm tới nhân vật/tâm lý
        (async () => {
            try {
                const agent = MocCapabilityMap['character'];
                const hasCharCue = Boolean(
                    understanding?.entities?.characters?.length
                    || /\b(nhan vat|tam ly|so phan|tinh cach|bi kich)\b/i.test(adaptedNorm)
                );
                if (agent?.analyze && hasCharCue) {
                    const result = await agent.analyze(safeQuestion, agentContext);
                    if (result?.answer && result.meta?.length > 0) {
                        return `[Nhân vật]: ${cleanPlainText(result.answer, 200)}`;
                    }
                } else if (agent?.analyze && !understanding?.intent) {
                    const result = await agent.analyze(safeQuestion, agentContext);
                    if (result?.answer && result.answer.length > 10 && result.meta?.length > 0) {
                        return `[Nhân vật]: ${cleanPlainText(result.answer, 150)}`;
                    }
                }
            } catch (e) {}
            return null;
        })(),

        // 6. AnalysisAgent — phân tích cấu trúc khi bản ghi có nội dung
        (async () => {
            try {
                const agent = MocCapabilityMap['analysis'];
                if (agent?.analyze && topRecordContent.trim()) {
                    const result = await agent.analyze(
                        {
                            title: topRecord.title,
                            author: topRecord.author,
                            desc: topRecord.desc,
                            the_loai: topRecord.the_loai,
                            cam_xuc: topRecord.cam_xuc,
                            era: topRecord.era,
                            content: topRecordContent
                        },
                        { question: safeQuestion, understanding }
                    );
                    if (result?.answer) return `[Phân tích]: ${cleanPlainText(result.answer, 240)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 7. ComparisonAgent — kích hoạt qua tín hiệu so sánh / đối chiếu
        (async () => {
            try {
                const isCompare = understanding?.intent === 'COMPARISON_ARGUMENT'
                    || /\b(so sanh|giong|khac|doi chieu|versus|vs)\b/i.test(adaptedNorm);
                if (!isCompare || topRecords.length < 2) return null;
                const agent = MocCapabilityMap['comparison'];
                const method = agent?.compare || agent?.analyze;
                if (typeof method === 'function') {
                    const result = await method.call(agent, safeQuestion, agentContext);
                    if (result?.answer) return `[So sánh]: ${cleanPlainText(result.answer, 260)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 8. TranslationAgent — chỉ khi có yêu cầu dịch / Hán Nôm
        (async () => {
            try {
                if (!/\b(han|chu nho|phien am|dich|chuyen ngu|translate)\b|漢/i.test(adaptedNorm)) return null;
                const agent = MocCapabilityMap['translation'];
                const method = agent?.translate || agent?.analyze;
                if (typeof method === 'function') {
                    const result = await method.call(agent, safeQuestion);
                    if (result?.answer) return `[Dịch]: ${cleanPlainText(result.answer, 160)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 9. KhucTanThuongAgent — khi có yêu cầu tán thưởng / cảm nhận
        (async () => {
            try {
                if (!/\b(dep|hay|tan thuong|cam nhan|phan tich tho)\b/i.test(adaptedNorm) || !topRecordContent.trim()) return null;
                const agent = MocCapabilityMap['khuc-tan-thuong'];
                if (agent?.analyze) {
                    const result = await agent.analyze(topRecordContent, topRecordTitle);
                    if (result?.commentary) return `[Tán thưởng]: ${cleanPlainText(result.commentary, 220)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 10. GoiMoAgent — khi cần gợi mở / chiêm nghiệm
        (async () => {
            try {
                if (!/\b(goi mo|chiem nghiem|sau|y nghia)\b/i.test(adaptedNorm) || !topRecord.content) return null;
                const agent = MocCapabilityMap['goi-mo'];
                if (agent?.analyze) {
                    const result = await agent.analyze(topRecord.content, topRecord.title);
                    if (result?.commentary) return `[Gợi mở]: ${cleanPlainText(result.commentary, 220)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 11. FortuneAgent — khi hỏi vận khí / lời khuyên
        (async () => {
            try {
                if (!/\b(van khi|boi|gieo que|loi khuyen|may man)\b/i.test(adaptedNorm)) return null;
                const agent = MocCapabilityMap['fortune'];
                const method = agent?.getFortune || agent?.analyze;
                if (typeof method === 'function') {
                    const result = await method.call(agent, safeQuestion);
                    if (result?.answer) return `[Vận khí]: ${cleanPlainText(result.answer, 160)}`;
                }
            } catch (e) {}
            return null;
        })()
    ];

    const results = await Promise.allSettled(tasks);
    for (const r of results) {
        if (r.status === 'fulfilled' && r.value) enrichments.push(r.value);
    }

    if (enrichments.length === 0) return '';

    const MAX_AGENT_CONTEXT_CHARS = 900;
    const selected = [];
    let selectedLength = 0;

    for (const enrichment of enrichments) {
        const separatorLength = selected.length ? 1 : 0;
        if (selectedLength + separatorLength + enrichment.length > MAX_AGENT_CONTEXT_CHARS) continue;
        selected.push(enrichment);
        selectedLength += separatorLength + enrichment.length;
    }

    if (selected.length === 0) return '';
    return `\n\n=== NGỮ CẢNH TỪ CÁC AGENT ===\n${selected.join('\n')}`;
}
