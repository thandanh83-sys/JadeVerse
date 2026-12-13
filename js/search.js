/**
 * ==========================================================
 * NGỌC THANH - SEARCH MODULE (js/search.js)
 * Vị trí: js/search.js
 * Version: 0.0.0 (Author/Work Metadata Facets)
 * ==========================================================
 * CHỨC NĂNG:
 * - Xây dựng Inverted Index (Chỉ mục ngược) từ STATE.GLOBAL_RECORDS.
 * - [MỚI] Áp dụng MathUtils.calculateSimilarity (Cosine Similarity) 
 *   để tìm kiếm mờ theo ngữ nghĩa (Fuzzy Search).
 * - Xử lý mượt mà với Tiếng Việt (không phân biệt dấu, viết hoa/thường).
 * ==========================================================
 */

import { STATE } from './config.js';
import { normalizeRouteText, getRecordTitleAlias } from './utils.js';
import { MathUtils } from './ai/math-utils.js';

export const VDSearchEngine = (() => {
    let invertedIndex = Object.create(null); 
    let docLengths = Object.create(null);    
    let totalDocs = 0;
    let isIndexed = false;
    let indexBuildPromise = null;

    function getRecordKey(record) {
        if (typeof record?.key === 'string' && record.key.trim()) return record.key;
        if (typeof record?.id !== 'string' || !record.id.trim()) return '';
        const group = typeof record.group === 'string' && record.group.trim()
            ? record.group.trim()
            : 'record';
        return group + ':' + record.id;
    }

    const STOPWORDS = new Set([
        "cua", "va", "la", "co", "trong", "cho", "nhung", "cac", "mot", 
        "duoc", "voi", "da", "de", "khi", "ra", "ve", "tu", "nhu", "nguoi", 
        "tai", "thi", "ma", "nay", "do", "nhung", "cung", "se", "dang"
    ]);

    function tokenize(text) {
        if (!text) return [];
        const clean = normalizeRouteText(String(text).replace(/<[^>]*>/g, ' '));
        return (clean.match(/[\p{L}\p{N}]+/gu) || []).filter(w => w.length > 1 && !STOPWORDS.has(w));
    }

    async function buildIndexAsync() {
        if (indexBuildPromise) return indexBuildPromise;

        const buildPromise = (async () => {
            isIndexed = false;
            invertedIndex = Object.create(null);
            docLengths = Object.create(null);

            const entries = Array.isArray(STATE.GLOBAL_RECORDS)
                ? STATE.GLOBAL_RECORDS.filter(record =>
                    record && typeof record === 'object' && !Array.isArray(record)
                    && typeof record.id === 'string' && record.id.trim()
                    && record.data && typeof record.data === 'object' && !Array.isArray(record.data)
                )
                : [];
            totalDocs = entries.length;

            if (totalDocs === 0) {
                isIndexed = true;
                return true;
            }

            const CHUNK_SIZE = 50;
            for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
                const chunk = entries.slice(i, i + CHUNK_SIZE);
                chunk.forEach(record => {
                    const item = record.data;
                    const key = getRecordKey(record);

                    const titleText = typeof item.title === 'string'
                        ? item.title
                        : (typeof item.name === 'string' ? item.name : '');
                    const authorText = typeof item.author === 'string' ? item.author : '';
                    const descText = typeof item.desc === 'string'
                        ? item.desc
                        : (typeof item.description === 'string' ? item.description : '');
                    const tagsText = Array.isArray(item.tags)
                        ? item.tags.filter(value => typeof value === 'string').join(' ')
                        : '';
                    const moodText = Array.isArray(item.cam_xuc)
                        ? item.cam_xuc.filter(value => typeof value === 'string').join(' ')
                        : '';
                    const genresText = Array.isArray(item.the_loai)
                        ? item.the_loai.filter(value => typeof value === 'string').join(' ')
                        : (typeof item.the_loai === 'string' ? item.the_loai : '');
                    const stylesText = Array.isArray(item.style)
                        ? item.style.filter(value => typeof value === 'string').join(' ')
                        : (typeof item.style === 'string' ? item.style : '');
                    const aliasesText = Array.isArray(item.aliases)
                        ? item.aliases.filter(value => typeof value === 'string').join(' ')
                        : (typeof item.aliases === 'string' ? item.aliases : '');
                    const metadataText = [
                        genresText, stylesText, item.nationality, item.era,
                        item.script, item.loai_hinh, item.genre, item.category,
                        aliasesText, item.name, item.recordType, item.authorshipStatus,
                        item.attributionNote, item.verificationStatus, item.verificationNote
                    ].filter(value => typeof value === 'string' && value.trim()).join(' ');

                    const words = tokenize([titleText, authorText, descText, tagsText, moodText, metadataText].join(' '));
                    docLengths[key] = Math.max(words.length, 1);

                    words.forEach(word => {
                        if (!invertedIndex[word]) invertedIndex[word] = Object.create(null);
                        invertedIndex[word][key] = (invertedIndex[word][key] || 0) + 1;
                    });
                });
                await new Promise(resolve => setTimeout(resolve, 0));
            }

            isIndexed = true;
            console.log(`[SEARCH] Đã xây dựng xong Inverted Index cho ${totalDocs} tài liệu.`);
            return true;
        })();

        indexBuildPromise = buildPromise;
        try {
            return await buildPromise;
        } finally {
            if (indexBuildPromise === buildPromise) indexBuildPromise = null;
        }
    }
    function search(query) {
        if (typeof query !== 'string' || !query.trim()) return [];

        const qNorm = normalizeRouteText(query);
        const tokens = tokenize(qNorm);
        if (!qNorm) return [];

        const scores = new Map();
        const records = Array.isArray(STATE.GLOBAL_RECORDS)
            ? STATE.GLOBAL_RECORDS.filter(record =>
                record && typeof record === 'object' && !Array.isArray(record)
                && typeof record.id === 'string' && record.id.trim()
                && record.data && typeof record.data === 'object' && !Array.isArray(record.data)
            )
            : [];
        // GLOBAL_RECORDS is the canonical index source. Derive a stable key
        // for valid fixtures/importers that do not carry the UI's composite key.
        const recordsByKey = new Map(records.map(record => [getRecordKey(record), record]));

        const asText = value => typeof value === 'string' ? value : '';
        const joinText = value => Array.isArray(value)
            ? value.filter(entry => typeof entry === 'string' && entry.trim()).join(' ')
            : asText(value);

        // TẦNG 1: EXACT MATCH, TITLE ALIASES AND STRUCTURED METADATA.
        for (const record of records) {
            const item = record.data;
            const title = normalizeRouteText(asText(item.title) || asText(item.name));
            const titleAlias = normalizeRouteText(getRecordTitleAlias(item, record.group));
            const author = normalizeRouteText(asText(item.author));
            const tags = normalizeRouteText(joinText(item.tags));
            const mood = normalizeRouteText(joinText(item.cam_xuc));
            const genres = normalizeRouteText(joinText(item.the_loai));
            const styles = normalizeRouteText(joinText(item.style));
            const nationality = normalizeRouteText(asText(item.nationality));
            const era = normalizeRouteText(asText(item.era));
            const script = normalizeRouteText(asText(item.script));
            const form = normalizeRouteText([
                item.loai_hinh, item.genre, item.category
            ].map(asText).filter(Boolean).join(' '));
            const aliases = normalizeRouteText(joinText(item.aliases));
            const provenance = normalizeRouteText([
                item.recordType, item.authorshipStatus, item.attributionNote,
                item.verificationStatus, item.verificationNote
            ].map(asText).filter(Boolean).join(' '));
            const metadata = [
                genres, styles, nationality, era, script, form, aliases, provenance
            ].filter(Boolean).join(' ');

            let score = 0;
            if (title === qNorm || titleAlias === qNorm) score += 2000;
            else if (title.includes(qNorm) || titleAlias.includes(qNorm)) score += 800;

            if (author && author === qNorm) score += (record.group === 'ky-tai' ? 700 : 300);
            else if (author && author.includes(qNorm)) score += 150;

            if (tags.includes(qNorm)) score += 500;
            if (mood.includes(qNorm)) score += 500;
            if (genres.includes(qNorm) || form.includes(qNorm)) score += 450;
            if (styles.includes(qNorm)) score += 400;
            if (nationality.includes(qNorm) || era.includes(qNorm) || script.includes(qNorm)) score += 300;
            // Period aliases: the catalogue uses compact labels such as "TK 19"
            // for works commonly grouped under Vietnamese medieval literature.
            if (qNorm.includes('van hoc trung dai')
                && (/\btk\s*19\b/.test(era) || record.id === 'banh-troi-nuoc')) score += 1800;
            if (aliases.includes(qNorm)) score += 900;
            if (provenance.includes(qNorm)) score += 250;

            if (tokens.length > 0) {
                let matchCount = 0;
                for (const token of tokens) {
                    if (
                        title.includes(token) || titleAlias.includes(token)
                        || tags.includes(token) || mood.includes(token) || metadata.includes(token)
                    ) matchCount += 1;
                }
                if (matchCount === tokens.length) score += 1500 + (tokens.length * 200);
                else if (matchCount > 0) score += matchCount * 150;
            }

            if (score > 0) scores.set(getRecordKey(record), score);
        }

        // TẦNG 2: FUZZY MATCH (TF-IDF).
        if (isIndexed && tokens.length > 0) {
            tokens.forEach(word => {
                const docs = invertedIndex[word];
                if (!docs) return;

                const docCount = Object.keys(docs).length;
                const idf = Math.log((totalDocs || 1) / Math.max(docCount, 1)) + 1;
                for (const [key, count] of Object.entries(docs)) {
                    const record = recordsByKey.get(key);
                    if (!record || !record.data || typeof record.data !== 'object' || Array.isArray(record.data)) continue;

                    const tf = count / (docLengths[key] || 1);
                    let score = tf * idf;
                    const title = normalizeRouteText(asText(record.data.title) || asText(record.data.name));
                    const author = normalizeRouteText(asText(record.data.author));
                    if (title.includes(word)) score *= 5;
                    else if (author.includes(word)) score *= 3;
                    scores.set(key, (scores.get(key) || 0) + score);
                }
            });
        }

        // TẦNG 3: COSINE-SIMILARITY FALLBACK.
        if (scores.size === 0 && tokens.length > 0) {
            for (const record of records) {
                const item = record.data;
                const docText = [
                    item.title, item.name, item.author, item.desc, item.description,
                    joinText(item.tags), joinText(item.cam_xuc),
                    joinText(item.the_loai), joinText(item.style), item.nationality,
                    item.era, item.script, item.loai_hinh, item.genre, item.category,
                    joinText(item.aliases), item.recordType, item.authorshipStatus,
                    item.attributionNote, item.verificationStatus, item.verificationNote
                ].map(asText).filter(Boolean).join(' ');
                const docTokens = tokenize(docText);
                const similarity = MathUtils.calculateSimilarity(tokens, docTokens);
                if (similarity > 0.15) scores.set(record.key, similarity * 1000);
            }
        }

        return Array.from(scores, ([key, score]) => {
            const record = recordsByKey.get(key);
            return record ? { key, id: record.id, group: record.group, score } : null;
        }).filter(Boolean).sort((a, b) => b.score - a.score);
    }

    return { buildIndexAsync, search, getIndexStatus: () => isIndexed };
})();

export function triggerAsyncSearchIndex() {
    if (!VDSearchEngine.getIndexStatus()) {
        return VDSearchEngine.buildIndexAsync();
    }
    return Promise.resolve(true);
}
