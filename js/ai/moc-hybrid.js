/**
 * ==========================================================
 * MỘC HYBRID — 3 TẦNG: Template → deterministic Agent/data routing → Native RAG + Mộc Core
 * Vị trí: js/ai/moc-hybrid.js
 * Version: 1.0.0
 * ==========================================================
 */

import { DataHub } from '../network/data-hub.js';
import { RagEngine } from '../runtime/rag-engine.js';
import { SmartInputParser } from './smart-input-parser.js';

const answerCache = new Map();
const CACHE_LIMIT = 200;

// TẦNG 1: Templates cho câu hỏi phổ biến.
const TEMPLATES = [
    {
        pattern: /^(.*?)\s+(là ai|la ai)\s*\??$/i,
        handler: async (m) => {
            const name = m[1].trim();
            const resolved = DataHub.resolveIdFromQuery?.(name);
            if (!resolved?.id) return null;
            const record = DataHub.getMetadata?.(resolved.id);
            const data = record?.data;
            if (!data || !record.id) return null;
            return {
                answer: `${data.title} là ${data.nationality || 'một danh nhân'}${data.era ? `, sống ở ${data.era}` : ''}. ${data.bio || data.description || ''}`,
                meta: [record]
            };
        }
    },
    {
        pattern: /(?:tác phẩm|tac pham)\s+(?:của|cua)\s+(.*?)\s*\??$/i,
        handler: async (m) => {
            const works = DataHub.getWorksByAuthor?.(m[1].trim());
            if (!works?.length) return null;
            const selected = works.slice(0, 10);
            return {
                answer: `Tác phẩm của ${m[1].trim()}:\n\n${selected.map(w => `• ${w.title}`).join('\n')}`,
                meta: selected
            };
        }
    },
    {
        pattern: /^(.*?)\s+(thuộc thể loại|the loai|thể loại gì)\s*\??$/i,
        handler: async (m) => {
            const resolved = DataHub.resolveIdFromQuery?.(m[1].trim());
            if (!resolved?.id) return null;
            const record = DataHub.getMetadata?.(resolved.id);
            const data = record?.data;
            if (!data || !record.id) return null;
            const genres = Array.isArray(data.the_loai) ? data.the_loai : (data.the_loai ? [data.the_loai] : []);
            if (!genres.length) return null;
            return {
                answer: `${data.title} thuộc thể loại: ${genres.join(', ')}.`,
                meta: [record]
            };
        }
    },
    {
        pattern: /^(xin chào|xin chao|chào|chao|hello|hi)\b.*$/i,
        handler: async () => `Chào Bạn! Ta là Mộc, sẵn sàng cùng Bạn chiêm nghiệm văn chương. Bạn muốn hỏi gì hôm nay?`
    },
    {
        pattern: /^(cảm ơn|cam on|thank)\b.*$/i,
        handler: async () => `Không có gì, Bạn. Đạo văn chương là đạo của sự đồng hành.`
    }
];

function normalizeMeta(meta) {
    return Array.isArray(meta)
        ? meta.filter(item => item && typeof item === 'object' && !Array.isArray(item) && item.id != null).slice(0, 30)
        : [];
}

function normalizeCachedResult(value) {
    // Accept legacy string cache entries while storing new entries as structured records.
    if (typeof value === 'string') return { answer: value, meta: [], tier: 1 };
    if (!value || typeof value !== 'object' || typeof value.answer !== 'string') return null;
    return {
        answer: value.answer,
        meta: normalizeMeta(value.meta),
        tier: Number.isInteger(value.tier) && value.tier >= 1 && value.tier <= 3 ? value.tier : 1
    };
}

async function tryInstantResponse(question) {
    const q = String(question || '').trim();
    if (answerCache.has(q)) {
        const cached = normalizeCachedResult(answerCache.get(q));
        if (cached) return { ...cached, source: 'cache', latency: 0 };
        answerCache.delete(q);
    }
    for (const tpl of TEMPLATES) {
        const match = q.match(tpl.pattern);
        if (match) {
            try {
                const response = await tpl.handler(match);
                const answer = typeof response === 'string' ? response : response?.answer;
                if (typeof answer === 'string' && answer.trim()) {
                    const result = {
                        answer,
                        meta: normalizeMeta(response && typeof response === 'object' ? response.meta : []),
                        tier: 1
                    };
                    cacheAnswer(q, result);
                    return { ...result, source: 'template', latency: 5 };
                }
            } catch (e) {}
        }
    }
    return null;
}

// TẦNG 2: Agent/data logic cho các ý định đã được nhận diện.
async function tryAgentResponse(question) {
    const parsed = SmartInputParser.parse(question);
    try {
        if (parsed.intent === 'find-authors-by-nationality') {
            const authors = DataHub.getAuthorsByNationality?.(parsed.facetQuery || parsed.coreKeyword);
            if (authors?.length) {
                return {
                    answer: `Các tác giả người ${parsed.facetQuery}:\n\n${authors.slice(0, 10).map(a => `• ${a.title}`).join('\n')}`,
                    meta: authors.slice(0, 10),
                    source: 'agent-nationality', tier: 2, latency: 100
                };
            }
        }
        if (parsed.intent === 'list-author-works') {
            const works = DataHub.getWorksByAuthor?.(parsed.coreKeyword);
            if (works?.length) {
                return {
                    answer: `Tác phẩm của ${parsed.coreKeyword}:\n\n${works.slice(0, 10).map(w => `• ${w.title}`).join('\n')}`,
                    meta: works.slice(0, 10),
                    source: 'agent-works', tier: 2, latency: 80
                };
            }
        }
        if (parsed.mood) {
            const works = DataHub.getWorksByMood?.(parsed.mood);
            if (works?.length) {
                return {
                    answer: `Những tác phẩm mang âm hưởng ${parsed.mood}:\n\n${works.slice(0, 8).map(w => `• ${w.title}`).join('\n')}`,
                    meta: works.slice(0, 8),
                    source: 'agent-mood', tier: 2, latency: 60
                };
            }
        }
    } catch (e) {}
    return null;
}

function cacheAnswer(q, data) {
    if (answerCache.size >= CACHE_LIMIT) answerCache.delete(answerCache.keys().next().value);
    const normalized = normalizeCachedResult(data);
    if (normalized) answerCache.set(q, normalized);
}

// TẦNG 3: RAG + Mộc
let ragEngine = null;
async function callMoc(question, callbacks) {
    if (!ragEngine) ragEngine = new RagEngine();
    const start = performance.now();
    const result = await ragEngine.ask(question, callbacks);
    const latency = performance.now() - start;
    
    if (result?.answer && !result.source?.includes('error')) {
        cacheAnswer(question, {
            answer: result.answer,
            meta: result.meta || [],
            tier: 3
        });
    }
    return { ...result, tier: 3, latency: Math.round(latency) };
}

// HÀM CHÍNH
export async function askHybrid(question, callbacks = {}) {
    const q = String(question || '').trim();
    if (!q) return { answer: 'Hãy nhập câu hỏi.', tier: 0, latency: 0 };

    // Tầng 1
    const instant = await tryInstantResponse(q);
    if (instant) {
        console.log(`[HYBRID] ✓ Tầng 1 (${instant.source}) — ${instant.latency}ms`);
        return instant;
    }

    // Tầng 2
    const agent = await tryAgentResponse(q);
    if (agent) {
        console.log(`[HYBRID] ✓ Tầng 2 (${agent.source}) — ${agent.latency}ms`);
        return agent;
    }

    // Tầng 3
    console.log(`[HYBRID] ⏳ Tầng 3 (RAG+Mộc)`);
    return await callMoc(q, callbacks);
}

export function clearHybridCache() { answerCache.clear(); }
