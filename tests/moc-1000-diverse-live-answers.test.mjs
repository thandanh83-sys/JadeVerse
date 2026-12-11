import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_DATA, STATE } from '../js/config.js';
import { VDSearchEngine } from '../js/search.js';
import { DataHub } from '../js/network/data-hub.js';
import { MocAI } from '../js/ai/moc-master.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { getNativeMocCore } from '../js/runtime/moc-core.js';
import { RagEngine } from '../js/runtime/rag-engine.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const readJson = path => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

function memoryStorage() {
    const values = new Map();
    return {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(String(key), String(value)),
        removeItem: key => values.delete(key),
        clear: () => values.clear()
    };
}

function repoFetch(url) {
    const raw = String(url || '').replace(/^\.\//, '').split(/[?#]/, 1)[0];
    const target = normalize(resolve(ROOT, raw));
    if (!target.startsWith(ROOT + '/') || !existsSync(target)) {
        return {
            ok: false,
            status: 404,
            async json() { throw new Error('404 ' + raw); },
            async text() { return ''; }
        };
    }
    const body = readFileSync(target, 'utf8');
    return {
        ok: true,
        status: 200,
        async json() { return JSON.parse(body); },
        async text() { return body; }
    };
}

function snapshot() {
    return {
        works: APP_DATA.WORKS_DATA,
        authors: APP_DATA.AUTHOR_DATA,
        theory: APP_DATA.THEORY_DATA,
        genres: APP_DATA.THE_LOAI_DATA,
        cats: APP_DATA.CATEGORY_NAMES,
        quotes: APP_DATA.QUOTES_DATA,
        prompts: APP_DATA.CONTEMPLATIVE_PROMPTS,
        fortune: APP_DATA.FORTUNE_CONFIG,
        advice: APP_DATA.FORTUNE_ADVICE,
        records: [...STATE.GLOBAL_RECORDS],
        index: [...STATE.GLOBAL_INDEX],
        keys: [...STATE.GLOBAL_INDEX_BY_KEY],
        hasLocalStorage: Object.hasOwn(globalThis, 'localStorage'),
        localStorage: globalThis.localStorage,
        fetch: globalThis.fetch
    };
}

function restore(state) {
    APP_DATA.WORKS_DATA = state.works;
    APP_DATA.AUTHOR_DATA = state.authors;
    APP_DATA.THEORY_DATA = state.theory;
    APP_DATA.THE_LOAI_DATA = state.genres;
    APP_DATA.CATEGORY_NAMES = state.cats;
    APP_DATA.QUOTES_DATA = state.quotes;
    APP_DATA.CONTEMPLATIVE_PROMPTS = state.prompts;
    APP_DATA.FORTUNE_CONFIG = state.fortune;
    APP_DATA.FORTUNE_ADVICE = state.advice;

    STATE.GLOBAL_RECORDS.length = 0;
    STATE.GLOBAL_RECORDS.push(...state.records);
    STATE.GLOBAL_INDEX.clear();
    for (const entry of state.index) STATE.GLOBAL_INDEX.set(...entry);
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    for (const entry of state.keys) STATE.GLOBAL_INDEX_BY_KEY.set(...entry);

    if (state.hasLocalStorage) globalThis.localStorage = state.localStorage;
    else delete globalThis.localStorage;
    globalThis.fetch = state.fetch;
}

async function boot() {
    const works = readJson('data/data-tac-pham.json');
    const authors = readJson('data/data-tac-gia.json');
    const theory = readJson('data/data-ly-thuyet.json');
    const genres = readJson('data/data-tu-dien-the-loai.json');
    const categories = readJson('data/data-the-loai.json');
    const quotes = readJson('data/data-danh-ngon.json');
    const prompts = readJson('data/contemplative-prompts.json');
    const fortune = readJson('data/data-van-khi.json');

    Object.assign(APP_DATA, {
        WORKS_DATA: works,
        AUTHOR_DATA: authors,
        THEORY_DATA: theory,
        THE_LOAI_DATA: genres,
        CATEGORY_NAMES: categories,
        QUOTES_DATA: quotes,
        CONTEMPLATIVE_PROMPTS: prompts,
        FORTUNE_CONFIG: fortune.config || {},
        FORTUNE_ADVICE: fortune.advice || {}
    });

    STATE.GLOBAL_INDEX.clear();
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    STATE.GLOBAL_RECORDS.length = 0;

    const addRecords = (items, group) => {
        for (const item of items) {
            if (!item?.id || (!item.title && !item.name)) continue;
            const key = group + ':' + item.id;
            if (STATE.GLOBAL_INDEX_BY_KEY.has(key)) continue;
            const record = { key, id: item.id, group, type: group, data: item };
            STATE.GLOBAL_INDEX_BY_KEY.set(key, record);
            STATE.GLOBAL_RECORDS.push(record);
            if (!STATE.GLOBAL_INDEX.has(item.id)) STATE.GLOBAL_INDEX.set(item.id, record);
        }
    };

    addRecords(theory, 'triet-thuyet');
    addRecords(authors, 'ky-tai');
    addRecords(works, 'tinh-hoa');
    addRecords(genres, 'the-loai');

    globalThis.localStorage = memoryStorage();
    globalThis.fetch = async url => repoFetch(url);

    MocAI.registerSystemModule('data-hub', DataHub, {
        path: 'js/network/data-hub.js',
        layer: 'data',
        phases: ['boot', 'data-ready'],
        methods: MocAI.getSystemCapabilityMethods('data-hub')
    });
    MocAI.registerSystemModule('search', VDSearchEngine, {
        path: 'js/search.js',
        layer: 'search',
        dependencies: ['data-hub'],
        phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('search')
    });
    MocAI.registerSystemModule('moc-memory', MemoryEngine, {
        path: 'js/ai/memory-engine.js',
        layer: 'memory',
        phases: ['boot'],
        methods: MocAI.getSystemCapabilityMethods('moc-memory')
    });
    MocAI.registerSystemModule('moc-input', {
        parse: (...args) => SmartInputParser.parse(...args),
        analyze: (...args) => import('../js/ai/input-understanding.js').then(module => module.InputUnderstanding.analyze(...args))
    }, {
        path: 'js/ai/smart-input-parser.js',
        layer: 'input',
        dependencies: ['moc-memory', 'data-hub'],
        phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('moc-input')
    });
    MocAI.registerSystemModule('moc-native-core', getNativeMocCore(), {
        path: 'js/runtime/moc-core.js',
        layer: 'runtime',
        phases: ['boot'],
        methods: MocAI.getSystemCapabilityMethods('moc-native-core')
    });
    MocAI.registerSystemModule('moc-rag', new RagEngine(), {
        path: 'js/runtime/rag-engine.js',
        layer: 'retrieval',
        dependencies: ['data-hub', 'moc-native-core'],
        phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('moc-rag')
    });

    await MocAI.coordinateSystem('boot');
    await MocAI.coordinateSystem('data-ready');
    await MocAI.prepareSearchIndex();
    return { works, authors, theory, genres };
}

function cleanAuthorName(record) {
    return String(record?.title || record?.name || '')
        .replace(/^Chân Dung Tác Giả:\s*/i, '')
        .trim();
}

function makeQuestion(question, category, targetIds, targetNames, variant) {
    return {
        question,
        category,
        targetIds: [...targetIds],
        targetNames: [...targetNames],
        variant
    };
}

function buildQuestionBank(data) {
    const questions = [];

    const workTemplates = [
        (name) => 'Tra cứu bản ghi "' + name + '": tác giả hoặc trạng thái quy thuộc được ghi chính xác thế nào?',
        (name) => 'Tóm lược có căn cứ văn bản về "' + name + '"; tách ý chính khỏi chi tiết chưa được hồ sơ xác nhận.',
        (name) => 'Bản ghi "' + name + '" xếp tác phẩm vào thể loại, thể thơ và loại hình nào?',
        (name) => 'Phân tích "' + name + '" theo hai mục riêng: giá trị nội dung và phương thức nghệ thuật.'
    ];
    for (const work of data.works) {
        const name = String(work.title || work.name || '').trim();
        for (let i = 0; i < workTemplates.length; i += 1) {
            questions.push(makeQuestion(
                workTemplates[i](name),
                'work-' + ['attribution', 'summary', 'classification', 'analysis'][i],
                [work.id],
                [name],
                i + 1
            ));
        }
    }

    const authorTemplates = [
        (name) => 'Lập chân dung ngắn về ' + name + ' từ hồ sơ tác giả: tiểu sử, thời kỳ và quốc tịch nếu có.',
        (name) => 'Hồ sơ ghi nhận những nét phong cách và mối quan tâm sáng tác nào ở ' + name + '?',
        (name) => 'Liệt kê các tác phẩm đang liên kết với ' + name + ', đồng thời phân biệt tuyển tập hoặc đồng tác giả nếu có.',
        (name) => 'Đâu là dữ kiện có căn cứ và đâu là điểm không nên khẳng định về ' + name + ' theo hồ sơ?'
    ];
    for (const author of data.authors) {
        const name = cleanAuthorName(author);
        for (let i = 0; i < authorTemplates.length; i += 1) {
            questions.push(makeQuestion(
                authorTemplates[i](name),
                'author-' + ['biography', 'style', 'bibliography', 'verification'][i],
                [author.id],
                [name],
                i + 1
            ));
        }
    }

    const genreTemplates = [
        (name) => 'Giải nghĩa "' + name + '" trong từ điển thể loại của Văn Hiến và nêu nhóm cha được ghi nhận.',
        (name) => 'Kho từ điển xếp "' + name + '" vào nhánh phân loại nào?',
        (name) => 'Thông tin lưu trữ về "' + name + '" cho biết những thuộc tính phân loại nào?',
        (name) => 'Khi tra cứu "' + name + '", cần phân biệt tên thể loại này với thể thơ hoặc loại hình nào?'
    ];
    for (const genre of data.genres) {
        const name = String(genre.name || genre.title || '').trim();
        for (let i = 0; i < genreTemplates.length; i += 1) {
            questions.push(makeQuestion(
                genreTemplates[i](name),
                'genre-' + ['definition', 'hierarchy', 'metadata', 'distinction'][i],
                [genre.id],
                [name],
                i + 1
            ));
        }
    }

    const theoryTemplates = [
        (name) => 'Tra cứu tài liệu "' + name + '": trình bày các luận điểm và mục chính được ghi nhận.',
        (name) => 'Theo bản ghi "' + name + '", những khái niệm trọng tâm được giải thích thế nào?',
        (name) => 'Tóm tắt có cấu trúc nội dung và phạm vi của "' + name + '", không thêm tri thức bên ngoài.',
        (name) => '"' + name + '" là tài liệu phương pháp do dự án biên soạn hay tài liệu bên ngoài? Nêu căn cứ trong bản ghi.'
    ];
    for (const item of data.theory) {
        const name = String(item.title || item.name || '').trim();
        for (let i = 0; i < theoryTemplates.length; i += 1) {
            questions.push(makeQuestion(
                theoryTemplates[i](name),
                'theory-' + ['overview', 'concepts', 'structured-summary', 'provenance'][i],
                [item.id],
                [name],
                i + 1
            ));
        }
    }

    const pairs = data.works.slice(0, 64).map((work, index) => ({
        left: work,
        right: data.works[(index + 37) % data.works.length]
    }));
    const comparisonTemplates = [
        (left, right) => 'Đối chiếu hồ sơ "' + left.title + '" và "' + right.title + '" theo tác giả, thể loại, niên đại; chỉ nêu quan hệ được dữ liệu xác nhận.',
        (left, right) => 'So sánh metadata của "' + left.title + '" với "' + right.title + '", đồng thời chỉ rõ điểm nào chưa đủ dữ liệu để kết luận về phong cách hoặc nội dung.'
    ];
    for (const pair of pairs) {
        for (let i = 0; i < comparisonTemplates.length; i += 1) {
            questions.push(makeQuestion(
                comparisonTemplates[i](pair.left, pair.right),
                'comparison-' + ['metadata', 'evidence-limits'][i],
                [pair.left.id, pair.right.id],
                [pair.left.title, pair.right.title],
                i + 1
            ));
        }
    }

    return questions;
}

function summarizeResult(result) {
    const answer = typeof result?.answer === 'string' ? result.answer.trim() : '';
    const evidence = Array.isArray(result?.meta)
        ? result.meta.map(item => ({
            id: String(item?.id || ''),
            title: String(item?.title || item?.name || '')
        })).filter(item => item.id)
        : [];
    const citations = [...answer.matchAll(/\[([^\]]+)\]/g)].map(match => match[1].trim());
    return {
        answer,
        source: String(result?.source || ''),
        detail: String(result?.detail || ''),
        evidence,
        evidenceIds: [...new Set(evidence.map(item => item.id))],
        citations: [...new Set(citations)]
    };
}

function assessAnswer(question, first, second, verification) {
    const issues = [];
    const answer = first.answer;
    const expected = question.targetIds;
    const evidenceIds = first.evidenceIds;
    const citations = first.citations;

    if (answer.length < 70) issues.push('answer-too-short');
    if (!first.source) issues.push('missing-source');
    if (!verification?.ok) issues.push('moc-contract-verification-failed');
    if (expected.some(id => !evidenceIds.includes(id))) issues.push('missing-target-evidence');
    if (expected.some(id => !citations.includes(id))) issues.push('missing-target-citation');
    if (citations.some(id => !evidenceIds.includes(id))) issues.push('citation-not-in-evidence');

    const hasParagraphBreak = /\n\s*\n/.test(answer);
    const hasStructuredItem = /(?:^|\n)\s*(?:\d+[.)]|[-*])\s+\S/m.test(answer)
        || /(?:^|\n)\s*(?:Tác giả|Nội dung|Tóm lược|Thể loại|Giá trị nội dung|Đặc điểm nghệ thuật|Đối chiếu metadata|Nguồn|Phạm vi)\s*:/im.test(answer);
    if (!hasParagraphBreak || !hasStructuredItem) issues.push('answer-not-clearly-structured');

    if (/moc-catalog-grounded/i.test(first.source)) issues.push('catalog-fallback-used');
    if (/^(?:error|moc-rag-error|moc-rag-empty|moc-native-empty|moc-native-invalid|moc-verification-fallback|moc-input-clarification|moc-rag-cancelled)$/i.test(first.source)) {
        issues.push('non-answer-or-failure-route');
    }
    if (/(Chưa tìm thấy bản ghi đủ liên quan|chưa thể hoàn tất việc đối chiếu|chưa thể xác nhận kết quả nội bộ|Hệ thống chưa thể xử lý câu hỏi|Các bản ghi tìm được chưa cung cấp đủ căn cứ)/i.test(answer)) {
        issues.push('explicit-insufficient-answer');
    }

    const stable = Boolean(second)
        && first.answer === second.answer
        && first.source === second.source
        && JSON.stringify(first.evidenceIds) === JSON.stringify(second.evidenceIds)
        && JSON.stringify(first.citations) === JSON.stringify(second.citations);
    if (!stable) issues.push('unstable-on-repeat');

    return {
        publishable: issues.length === 0,
        issues: [...new Set(issues)],
        stable,
        structurallyClear: hasParagraphBreak && hasStructuredItem,
        evidenceComplete: expected.every(id => evidenceIds.includes(id)),
        citationsComplete: expected.every(id => citations.includes(id)),
        contractValid: Boolean(verification?.ok)
    };
}

test('Mộc — 1000 câu hỏi mới, đa dạng; lưu nguyên văn câu trả lời và khóa xuất bản theo cấu trúc/bằng chứng/độ ổn định', async () => {
    const previousState = snapshot();
    try {
        const data = await boot();
        const questions = buildQuestionBank(data);
        assert.equal(data.works.length, 94, 'Benchmark scope changed: verify the work catalogue.');
        assert.equal(data.authors.length, 82, 'Benchmark scope changed: verify the author catalogue.');
        assert.equal(data.genres.length, 24, 'Benchmark scope changed: verify the genre dictionary.');
        assert.equal(data.theory.length, 18, 'Benchmark scope changed: verify the theory catalogue.');
        assert.equal(questions.length, 1000, 'The new benchmark must contain exactly 1000 questions.');
        assert.equal(new Set(questions.map(item => item.question)).size, 1000, 'Every question must be unique.');

        const rawResults = [];
        const batchSize = 500;
        const batchCount = Math.ceil(questions.length / batchSize);
        for (let batchIndex = 0; batchIndex < batchCount; batchIndex += 1) {
            const batchStart = batchIndex * batchSize;
            const batchEnd = Math.min(batchStart + batchSize, questions.length);
            for (let index = batchStart; index < batchEnd; index += 1) {
            const item = questions[index];
            MemoryEngine.clear();

            let firstResult;
            try {
                firstResult = await MocAI.dispatch(item.question);
            } catch (error) {
                firstResult = {
                    answer: '',
                    source: 'dispatch-error',
                    detail: String(error),
                    meta: []
                };
            }
            const first = summarizeResult(firstResult);

            MemoryEngine.clear();
            let secondResult;
            try {
                secondResult = await MocAI.dispatch(item.question);
            } catch (error) {
                secondResult = {
                    answer: '',
                    source: 'dispatch-error',
                    detail: String(error),
                    meta: []
                };
            }
            const second = summarizeResult(secondResult);
            const verification = typeof MocAI.verifyResult === 'function'
                ? MocAI.verifyResult(firstResult)
                : { ok: false, reason: 'verifyResult-unavailable' };
            const assessment = assessAnswer(item, first, second, verification);

            rawResults.push({
                number: index + 1,
                category: item.category,
                variant: item.variant,
                question: item.question,
                targetIds: item.targetIds,
                targetNames: item.targetNames,
                answer: first.answer,
                source: first.source,
                detail: first.detail,
                evidence: first.evidence,
                citedIds: first.citations,
                repeat: {
                    answer: second.answer,
                    source: second.source,
                    evidenceIds: second.evidenceIds,
                    identical: assessment.stable
                },
                quality: assessment,
                publicationStatus: assessment.publishable ? 'approved-for-review' : 'needs-repair'
            });
            }

            const batchResults = rawResults.slice(batchStart, batchEnd);
            const batchSummary = {
                batch: batchIndex + 1,
                batchCount,
                startQuestion: batchStart + 1,
                endQuestion: batchEnd,
                totalQuestions: batchResults.length,
                repeatedDispatches: batchResults.length * 2,
                stableCount: batchResults.filter(item => item.quality.stable).length,
                needsRepairCount: batchResults.filter(item => !item.quality.publishable).length
            };
            writeFileSync(
                resolve(ROOT, 'MOC-1000-DIVERSE-ANSWERS-BATCH-' + (batchIndex + 1) + '.json'),
                JSON.stringify({
                    benchmark: 'MocAI — 1000 diverse live answers',
                    ...batchSummary,
                    generatedAt: new Date().toISOString(),
                    allResults: batchResults
                }, null, 2),
                'utf8'
            );
            console.log('[MOC-1000-DIVERSE-BATCH-' + (batchIndex + 1) + '-SUMMARY]' + JSON.stringify(batchSummary));
        }

        const categoryCounts = {};
        const issueCounts = {};
        const sourceCounts = {};
        for (const item of rawResults) {
            categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
            sourceCounts[item.source || 'unknown'] = (sourceCounts[item.source || 'unknown'] || 0) + 1;
            for (const issue of item.quality.issues) {
                issueCounts[issue] = (issueCounts[issue] || 0) + 1;
            }
        }

        const publishableAnswers = rawResults.filter(item => item.quality.publishable);
        const needsRepair = rawResults.filter(item => !item.quality.publishable);
        const summary = {
            totalQuestions: rawResults.length,
            uniqueQuestions: new Set(rawResults.map(item => item.question)).size,
            authorProfilesCovered: data.authors.length,
            workRecordsCovered: data.works.length,
            genreEntriesCovered: data.genres.length,
            theoryEntriesCovered: data.theory.length,
            questionCategories: categoryCounts,
            publishableCount: publishableAnswers.length,
            needsRepairCount: needsRepair.length,
            stableCount: rawResults.filter(item => item.quality.stable).length,
            structurallyClearCount: rawResults.filter(item => item.quality.structurallyClear).length,
            evidenceCompleteCount: rawResults.filter(item => item.quality.evidenceComplete).length,
            citationsCompleteCount: rawResults.filter(item => item.quality.citationsComplete).length,
            contractValidCount: rawResults.filter(item => item.quality.contractValid).length,
            sourceCounts,
            issueCounts
        };

        const report = {
            benchmark: 'MocAI — 1000 diverse live answers',
            generatedAt: new Date().toISOString(),
            commit: process.env.GITHUB_SHA || null,
            policy: {
                publicationRequires: [
                    'non-empty, clearly structured answer',
                    'MocAI result contract passes',
                    'all expected source IDs are present',
                    'all expected source IDs are cited',
                    'citations are contained in returned evidence',
                    'two independent dispatches after memory reset return identical output',
                    'no fallback/error/insufficient-answer route'
                ],
                note: 'approved-for-review is a benchmark gate, not an automatic public-site publication.'
            },
            summary,
            publishableAnswers,
            needsRepair,
            allResults: rawResults
        };

        writeFileSync(
            resolve(ROOT, 'MOC-1000-DIVERSE-ANSWERS.json'),
            JSON.stringify(report, null, 2),
            'utf8'
        );
        console.log('[MOC-1000-DIVERSE-SUMMARY]' + JSON.stringify(summary));

        assert.equal(rawResults.length, 1000);
        assert.equal(publishableAnswers.length, 1000,
            'Publication gate blocked: inspect MOC-1000-DIVERSE-ANSWERS.json; first failures: ' +
            needsRepair.slice(0, 20).map(item => item.number + ':' + item.category + ':' + item.quality.issues.join(',')).join(' | ')
        );
    } finally {
        restore(previousState);
    }
});
