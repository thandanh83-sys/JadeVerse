/**
 * AGENT CONTEXT PROVIDER — Huy động đủ 11 Agent, chạy song song
 */
import { AgentMap } from './agents/index.js';
import { DataHub } from '../network/data-hub.js';

export async function enrichContextWithAgents(records, question) {
    if (!Array.isArray(records) || records.length === 0) return '';

    const enrichments = [];
    const topRecord = records[0];
    const topRecords = records.slice(0, 3);

    // Chạy song song 7 agent có thể chạy độc lập
    const tasks = [
        // 1. LiteratureAgent — gọi phương thức thật
        (async () => {
            try {
                const agent = AgentMap['literature'];
                if (agent?.findAuthor) {
                    const result = await agent.findAuthor(question);
                    if (result?.answer) return `[Văn học]: ${result.answer.slice(0, 250)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 2. PoeticsAgent
        (async () => {
            try {
                const agent = AgentMap['poetics'];
                if (agent?.extractSymbols && topRecord.content) {
                    const symbols = await agent.extractSymbols(topRecord.content);
                    if (symbols?.length) return `[Biểu tượng]: ${symbols.slice(0, 3).map(s => s.keyword || s).join(', ')}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 3. KnowledgeAgent — GỌI AGENT, không dùng DataHub trực tiếp
        (async () => {
            try {
                const agent = AgentMap['knowledge'];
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

        // 4. HistoryAgent
        (async () => {
            try {
                const agent = AgentMap['history'];
                if (agent?.analyze) {
                    const result = await agent.analyze(question);
                    if (result?.answer) return `[Lịch sử]: ${result.answer.slice(0, 200)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 5. CharacterAgent — LUÔN thử (không chỉ khi có nhân vật)
        (async () => {
            try {
                const agent = AgentMap['character'];
                if (agent?.analyze) {
                    const result = await agent.analyze(question);
                    if (result?.answer && result.answer.length > 10) return `[Nhân vật]: ${result.answer.slice(0, 150)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 6. AnalysisAgent — LUÔN gọi nếu có record
        (async () => {
            try {
                const agent = AgentMap['analysis'];
                if (agent?.analyze && topRecord.content) {
                    const result = await agent.analyze({ title: topRecord.title, content: topRecord.content });
                    if (result?.answer) return `[Phân tích]: ${result.answer.slice(0, 200)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 7. ComparisonAgent — chỉ khi so sánh
        (async () => {
            try {
                if (!/so sánh|giống|khác|versus|vs/i.test(question) || topRecords.length < 2) return null;
                const agent = AgentMap['comparison'];
                if (agent?.analyze) {
                    const result = await agent.analyze(question);
                    if (result?.answer) return `[So sánh]: ${result.answer.slice(0, 250)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 8. TranslationAgent — chỉ khi có Hán
        (async () => {
            try {
                if (!/Hán|chữ nho|漢|phiên âm/i.test(question)) return null;
                const agent = AgentMap['translation'];
                if (agent?.analyze) {
                    const result = await agent.analyze(question);
                    if (result?.answer) return `[Dịch]: ${result.answer.slice(0, 150)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 9. KhucTanThuongAgent — chỉ khi cần tán thưởng
        (async () => {
            try {
                if (!/đẹp|hay|tán thưởng|cảm nhận|phân tích thơ/i.test(question) || !topRecord.content) return null;
                const agent = AgentMap['khuc-tan-thuong'];
                if (agent?.analyze) {
                    const result = await agent.analyze(topRecord.content, topRecord.title);
                    if (result?.commentary) return `[Tán thưởng]: ${result.commentary.slice(0, 200)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 10. GoiMoAgent — chỉ khi cần gợi mở
        (async () => {
            try {
                if (!/gợi mở|chiêm nghiệm|sâu|ý nghĩa/i.test(question) || !topRecord.content) return null;
                const agent = AgentMap['goi-mo'];
                if (agent?.analyze) {
                    const result = await agent.analyze(topRecord.content, topRecord.title);
                    if (result?.commentary) return `[Gợi mở]: ${result.commentary.slice(0, 200)}`;
                }
            } catch (e) {}
            return null;
        })(),

        // 11. FortuneAgent — chỉ khi hỏi vận khí
        (async () => {
            try {
                if (!/vận khí|bói|lời khuyên|may mắn/i.test(question)) return null;
                const agent = AgentMap['fortune'];
                if (agent?.analyze) {
                    const result = await agent.analyze(question);
                    if (result?.answer) return `[Vận khí]: ${result.answer.slice(0, 150)}`;
                }
            } catch (e) {}
            return null;
        })()
    ];

    // Chạy TẤT CẢ song song (không tuần tự)
    const results = await Promise.allSettled(tasks);
    for (const r of results) {
        if (r.status === 'fulfilled' && r.value) enrichments.push(r.value);
    }

    if (enrichments.length === 0) return '';

    // Tất cả Agent vẫn được gọi song song; chỉ giới hạn phần tóm tắt đưa vào prompt.
    // Giữ nguyên thứ tự ưu tiên của tasks và chỉ thêm trọn nhận định, không cắt giữa câu.
    const MAX_AGENT_CONTEXT_CHARS = 360;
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
