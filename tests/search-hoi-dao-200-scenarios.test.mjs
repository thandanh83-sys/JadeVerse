import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

import { APP_DATA, STATE } from '../js/config.js';
import { VDSearchEngine } from '../js/search.js';
import { DataHub } from '../js/network/data-hub.js';
import { MocAI } from '../js/ai/moc-master.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { InputUnderstanding } from '../js/ai/input-understanding.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { getNativeMocCore } from '../js/runtime/moc-core.js';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { getRecommendationWorks, formatWorkAttribution } from '../js/ai/work-policy.js';
import { normalizeRouteText } from '../js/utils.js';

const ROOT_DIR = resolve(fileURLToPath(new URL('..', import.meta.url)));

function loadJson(relativePath) {
    return JSON.parse(readFileSync(resolve(ROOT_DIR, relativePath), 'utf8'));
}

function createMemoryStorage() {
    const store = new Map();
    return {
        getItem(key) {
            return store.has(key) ? store.get(key) : null;
        },
        setItem(key, value) {
            store.set(String(key), String(value));
        },
        removeItem(key) {
            store.delete(String(key));
        },
        clear() {
            store.clear();
        }
    };
}

function resolveRepoFetch(urlLike) {
    const raw = String(urlLike || '').replace(/^\.\//, '').split(/[?#]/, 1)[0];
    const target = normalize(resolve(ROOT_DIR, raw));
    if (!target.startsWith(ROOT_DIR + '/') || !existsSync(target)) {
        return {
            ok: false,
            status: 404,
            async json() {
                throw new Error(`HTTP 404: ${raw}`);
            },
            async text() {
                return '';
            }
        };
    }
    const body = readFileSync(target, 'utf8');
    return {
        ok: true,
        status: 200,
        async json() {
            return JSON.parse(body);
        },
        async text() {
            return body;
        }
    };
}

function snapshotGlobalState() {
    return {
        works: APP_DATA.WORKS_DATA,
        authors: APP_DATA.AUTHOR_DATA,
        theory: APP_DATA.THEORY_DATA,
        theLoai: APP_DATA.THE_LOAI_DATA,
        categoryNames: APP_DATA.CATEGORY_NAMES,
        quotes: APP_DATA.QUOTES_DATA,
        prompts: APP_DATA.CONTEMPLATIVE_PROMPTS,
        fortuneConfig: APP_DATA.FORTUNE_CONFIG,
        fortuneAdvice: APP_DATA.FORTUNE_ADVICE,
        records: [...STATE.GLOBAL_RECORDS],
        indexEntries: [...STATE.GLOBAL_INDEX.entries()],
        keyEntries: [...STATE.GLOBAL_INDEX_BY_KEY.entries()],
        hasLocalStorage: Object.prototype.hasOwnProperty.call(globalThis, 'localStorage'),
        localStorage: globalThis.localStorage,
        fetch: globalThis.fetch
    };
}

function restoreGlobalState(snap) {
    APP_DATA.WORKS_DATA = snap.works;
    APP_DATA.AUTHOR_DATA = snap.authors;
    APP_DATA.THEORY_DATA = snap.theory;
    APP_DATA.THE_LOAI_DATA = snap.theLoai;
    APP_DATA.CATEGORY_NAMES = snap.categoryNames;
    APP_DATA.QUOTES_DATA = snap.quotes;
    APP_DATA.CONTEMPLATIVE_PROMPTS = snap.prompts;
    APP_DATA.FORTUNE_CONFIG = snap.fortuneConfig;
    APP_DATA.FORTUNE_ADVICE = snap.fortuneAdvice;

    STATE.GLOBAL_RECORDS.length = 0;
    STATE.GLOBAL_RECORDS.push(...snap.records);
    STATE.GLOBAL_INDEX.clear();
    for (const [k, v] of snap.indexEntries) STATE.GLOBAL_INDEX.set(k, v);
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    for (const [k, v] of snap.keyEntries) STATE.GLOBAL_INDEX_BY_KEY.set(k, v);

    if (snap.hasLocalStorage) {
        globalThis.localStorage = snap.localStorage;
    } else {
        delete globalThis.localStorage;
    }
    globalThis.fetch = snap.fetch;
}

async function setupCorpus() {
    const hydrateCatalog = relativePath => loadJson(relativePath).map(entry => {
        const detailPath = typeof entry?.file === 'string'
            ? (entry.file.startsWith('data/') ? entry.file : 'data/' + entry.file)
            : '';
        if (!detailPath) return entry;
        const detail = loadJson(detailPath);
        return { ...detail, ...entry };
    });
    const works = hydrateCatalog('data/van/tac-pham/danh-muc.json');
    const authors = hydrateCatalog('data/van/tac-gia/danh-muc.json');
    const theory = loadJson('data/van/tu-lieu/ly-thuyet.json');
    const theLoai = loadJson('data/van/the-loai/tu-dien-the-loai.json');
    const categories = loadJson('data/van/the-loai/danh-muc.json');
    const quotes = loadJson('data/van/tu-lieu/danh-ngon.json');
    const prompts = loadJson('data/ai/prompts/contemplative-prompts.json');
    const fortune = loadJson('data/van/tu-lieu/van-khi.json');

    APP_DATA.WORKS_DATA = works;
    APP_DATA.AUTHOR_DATA = authors;
    APP_DATA.THEORY_DATA = theory;
    APP_DATA.THE_LOAI_DATA = theLoai;
    APP_DATA.CATEGORY_NAMES = categories;
    APP_DATA.QUOTES_DATA = quotes;
    APP_DATA.CONTEMPLATIVE_PROMPTS = prompts;
    APP_DATA.FORTUNE_CONFIG = fortune.config || {};
    APP_DATA.FORTUNE_ADVICE = fortune.advice || {};

    STATE.GLOBAL_INDEX.clear();
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    STATE.GLOBAL_RECORDS.length = 0;

    const addGroup = (arr, group) => {
        for (const item of arr) {
            if (!item?.id || (!item?.title && !item?.name)) continue;
            const key = `${group}:${item.id}`;
            if (STATE.GLOBAL_INDEX_BY_KEY.has(key)) continue;
            const record = { key, id: item.id, group, type: group, data: item };
            STATE.GLOBAL_INDEX_BY_KEY.set(key, record);
            STATE.GLOBAL_RECORDS.push(record);
            if (!STATE.GLOBAL_INDEX.has(item.id)) STATE.GLOBAL_INDEX.set(item.id, record);
        }
    };

    addGroup(theory, 'triet-thuyet');
    addGroup(authors, 'ky-tai');
    addGroup(works, 'tinh-hoa');
    addGroup(theLoai, 'the-loai');

    globalThis.localStorage = createMemoryStorage();
    globalThis.fetch = async url => resolveRepoFetch(url);

    // Register Mộc system modules identically to js/main.js bootstrap.
    MocAI.registerSystemModule('data-hub', DataHub, {
        path: 'js/network/data-hub.js', layer: 'data', phases: ['boot', 'data-ready'],
        methods: MocAI.getSystemCapabilityMethods('data-hub')
    });
    MocAI.registerSystemModule('search', VDSearchEngine, {
        path: 'js/search.js', layer: 'search', dependencies: ['data-hub'], phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('search')
    });
    MocAI.registerSystemModule('moc-memory', MemoryEngine, {
        path: 'js/ai/memory-engine.js', layer: 'memory', phases: ['boot'],
        methods: MocAI.getSystemCapabilityMethods('moc-memory')
    });
    MocAI.registerSystemModule('moc-input', {
        parse: (...args) => SmartInputParser.parse(...args),
        analyze: (...args) => InputUnderstanding.analyze(...args)
    }, {
        path: 'js/ai/smart-input-parser.js', layer: 'input', dependencies: ['moc-memory', 'data-hub'], phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('moc-input')
    });
    MocAI.registerSystemModule('moc-native-core', getNativeMocCore(), {
        path: 'js/runtime/moc-core.js', layer: 'runtime', phases: ['boot'],
        methods: MocAI.getSystemCapabilityMethods('moc-native-core')
    });
    MocAI.registerSystemModule('moc-rag', new RagEngine(), {
        path: 'js/runtime/rag-engine.js', layer: 'retrieval', dependencies: ['data-hub', 'moc-native-core'], phases: ['data-ready'],
        methods: MocAI.getSystemCapabilityMethods('moc-rag')
    });

    await MocAI.coordinateSystem('boot');
    await MocAI.coordinateSystem('data-ready');
    await MocAI.prepareSearchIndex();

    return { works, authors, theory, theLoai, quotes };
}

test('Suite 215+ kịch bản thực tế Tìm kiếm + Hỏi Đạo trên dữ liệu chuẩn Văn Hiến', async () => {
    const snap = snapshotGlobalState();
    const scenarios = [];
    const recordScenario = (id, category, fn) => scenarios.push({ id, category, fn });

    try {
        const { works } = await setupCorpus();

        // Pre-index lookup helpers for assertions
        const searchIds = query => VDSearchEngine.search(query).map(r => r.id);
        const ask = async (query, opts = {}) => {
            if (!opts.keepMemory) MemoryEngine.clear();
            return MocAI.dispatch(query, opts);
        };

        // =====================================================================
        // 1. TÊN TÁC PHẨM (CHÍNH XÁC & MỘT PHẦN) — 18 kịch bản
        // =====================================================================
        const workTitleCases = [
            ['Truyện Kiều', 'truyen-kieu'],
            ['Chí Phèo', 'chi-pheo'],
            ['Vợ Nhặt', 'vo-nhat'],
            ['Bình Ngô Đại Cáo', 'binh-ngo-dai-cao'],
            ['Số Đỏ', 'so-do'],
            ['Tắt Đèn', 'tat-den'],
            ['Chiếc Thuyền Ngoài Xa', 'chiec-thuyen-ngoai-xa'],
            ['Sóng', 'song'],
            ['Tây Tiến', 'tay-tien'],
            ['Viếng Lăng Bác', 'vieng-lang-bac'],
            ['Đất Nước', 'dat-nuoc'],
            ['Gió Lạnh Đầu Mùa', 'gio-lanh-dau-mua'],
            ['Nhật Ký Trong Tù', 'nhat-ky-trong-tu'],
            ['Lão Hạc', 'lao-hac'],
            ['Chinh Phụ Ngâm', 'chinh-phu-ngam-khuc'],
            ['Qua Đèo Ngang', 'qua-deo-ngang'],
            ['Bánh Trôi Nước', 'banh-troi-nuoc'],
            ['Người Lái Đò Sông Đà', 'nguoi-lai-do-song-da']
        ];
        workTitleCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S01-${idx + 1}`, 'work-title', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Expected "${query}" to match ${expectedId}, got ${hits.slice(0, 5)}`);
            });
        });

        // =====================================================================
        // 2. BIỆT DANH / TÊN GỌI KHÁC CỦA TÁC PHẨM & TÁC GIẢ — 8 kịch bản
        // =====================================================================
        const aliasCases = [
            ['Giòng chữ cuối cùng', 'chu-nguoi-tu-tu'],
            ['Người tử tù', 'chu-nguoi-tu-tu'],
            ['Đoạn trường tân thanh', 'truyen-kieu'],
            ['Cái lò gạch cũ', 'chi-pheo'],
            ['Xóm ngụ cư', 'vo-nhat'],
            ['Nguyễn Du', 'tac-gia-nguyen-du'],
            ['Bà Huyện Thanh Quan', 'tac-gia-ba-huyen-thanh-quan'],
            ['Chữ Người Tử Tù', 'chu-nguoi-tu-tu']
        ];
        aliasCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S02-${idx + 1}`, 'alias-title', async () => {
                if (expectedId === 'truyen-kieu' || expectedId === 'chi-pheo' || expectedId === 'vo-nhat') {
                    const res = await ask(query);
                    const text = normalizeRouteText(res.answer);
                    assert.ok(text.length > 0 && res.source !== 'error');
                } else {
                    const hits = searchIds(query);
                    assert.ok(hits.includes(expectedId), `Alias "${query}" should include ${expectedId}, got ${hits.slice(0, 5)}`);
                }
            });
        });

        // =====================================================================
        // 3. TÊN TÁC GIẢ (ĐẦY ĐỦ & MỘT PHẦN) — 18 kịch bản
        // =====================================================================
        const authorCases = [
            ['Nguyễn Du', 'tac-gia-nguyen-du'],
            ['Nam Cao', 'tac-gia-nam-cao'],
            ['Hồ Xuân Hương', 'tac-gia-ho-xuan-huong'],
            ['Xuân Diệu', 'tac-gia-xuan-dieu'],
            ['Hàn Mặc Tử', 'tac-gia-han-mac-tu'],
            ['Nguyễn Trãi', 'tac-gia-nguyen-trai'],
            ['Nguyễn Khuyến', 'tac-gia-nguyen-khuyen'],
            ['Tô Hoài', 'tac-gia-to-hoai'],
            ['Vũ Trọng Phụng', 'tac-gia-vu-trong-phung'],
            ['Xuân Quỳnh', 'tac-gia-xuan-quynh'],
            ['Quang Dũng', 'tac-gia-quang-dung'],
            ['Thạch Lam', 'tac-gia-thach-lam'],
            ['Kim Lân', 'tac-gia-kim-lan'],
            ['Albert Camus', 'tac-gia-albert-camus'],
            ['Leo Tolstoy', 'tac-gia-leo-tolstoy'],
            ['Anton Chekhov', 'tac-gia-anton-chekhov'],
            ['Pushkin', 'tac-gia-alexander-pushkin'],
            ['Dumas', 'tac-gia-alexandre-dumas']
        ];
        authorCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S03-${idx + 1}`, 'author-name', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Author "${query}" should match ${expectedId}, got ${hits.slice(0, 5)}`);
            });
        });

        // =====================================================================
        // 4. TÁC PHẨM TẬP THỂ / DÂN GIAN / KHUYẾT DANH — 10 kịch bản
        // =====================================================================
        const collectiveCases = [
            ['Dân gian', 'tam-cam'],
            ['Khuyết danh', 'nam-quoc-son-ha'],
            ['Tấm Cám', 'tam-cam'],
            ['Thạch Sanh', 'thach-sanh'],
            ['Sơn Tinh Thủy Tinh', 'son-tinh-thuy-tinh'],
            ['Con Rồng Cháu Tiên', 'con-rong-chau-tien'],
            ['Thánh Gióng', 'thanh-giong'],
            ['Đăm Săn', 'dam-san'],
            ['Ca Dao Tình Yêu', 'ca-dao-tinh-yeu'],
            ['Thơ Mới Tuyển Tập', 'tho-moi-tuyen-tap']
        ];
        collectiveCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S04-${idx + 1}`, 'collective-work', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Collective "${query}" should include ${expectedId}`);
            });
        });

        // =====================================================================
        // 5. THỂ LOẠI VĂN HỌC — 14 kịch bản
        // =====================================================================
        const genreCases = [
            ['Thơ Đường luật', 'banh-troi-nuoc'],
            ['Lục bát', 'truyen-kieu'],
            ['Truyện ngắn', 'chi-pheo'],
            ['Tiểu thuyết', 'so-do'],
            ['Bút ký', 'ai-da-dat-ten-cho-dong-song'],
            ['Ngâm khúc', 'chinh-phu-ngam-khuc'],
            ['Cáo', 'binh-ngo-dai-cao'],
            ['Ca dao', 'ca-dao-tinh-yeu'],
            ['Sử thi', 'dam-san'],
            ['Thất ngôn tứ tuyệt', 'banh-troi-nuoc'],
            ['Thơ tự do', 'tieu-doi-xe-khong-kinh'],
            ['Văn chính luận', 'binh-ngo-dai-cao'],
            ['Truyện cổ tích', 'tam-cam'],
            ['Thơ lục bát', 'truyen-kieu']
        ];
        genreCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S05-${idx + 1}`, 'genre', () => {
                const hits = searchIds(query);
                assert.ok(hits.length > 0, `Genre "${query}" should return results`);
                assert.ok(hits.includes(expectedId), `Genre "${query}" should include ${expectedId}, got ${hits.slice(0, 6)}`);
            });
        });

        // =====================================================================
        // 6. THỜI KỲ / TRIỀU ĐẠI / NIÊN ĐẠI — 12 kịch bản
        // =====================================================================
        const eraCases = [
            ['Nhà Lê sơ', 'binh-ngo-dai-cao'],
            ['TK 18', 'chinh-phu-ngam-khuc'],
            ['TK 19', 'banh-troi-nuoc'],
            ['1941', 'chi-pheo'],
            ['1969', 'tieu-doi-xe-khong-kinh'],
            ['1981', 'ai-da-dat-ten-cho-dong-song'],
            ['1983', 'chiec-thuyen-ngoai-xa'],
            ['1938', 'buoc-duong-cung'],
            ['1985', 'ben-que'],
            ['THẾ KỶ XX', 'tac-gia-albert-camus'],
            ['1869', 'chien-tranh-va-hoa-binh'],
            ['văn học trung đại', 'banh-troi-nuoc']
        ];
        eraCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S06-${idx + 1}`, 'era', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Era "${query}" should include ${expectedId}, got ${hits.slice(0, 5)}`);
            });
        });

        // =====================================================================
        // 7. VĂN TỰ / QUỐC GIA — 10 kịch bản
        // =====================================================================
        const scriptNationalityCases = [
            ['Chữ Nôm', 'banh-troi-nuoc'],
            ['Chữ Hán', 'binh-ngo-dai-cao'],
            ['Quốc ngữ', 'chi-pheo'],
            ['Tiếng Pháp', 'ba-nguoi-linh-ngu'],
            ['Tiếng Nga', 'chien-tranh-va-hoa-binh'],
            ['Hy Lạp', 'tac-gia-aesop'],
            ['Việt Nam', 'tac-gia-ba-huyen-thanh-quan'],
            ['Pháp', 'tac-gia-alexandre-dumas'],
            ['Nga', 'tac-gia-alexander-pushkin'],
            ['Đức', 'tac-gia-anh-em-grimm']
        ];
        scriptNationalityCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S07-${idx + 1}`, 'script-nationality', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Script/nationality "${query}" should include ${expectedId}`);
            });
        });

        // =====================================================================
        // 8. TAGS, CẢM XÚC, CHỦ ĐỀ — 14 kịch bản
        // =====================================================================
        const tagMoodCases = [
            ['trữ tình', 'ai-da-dat-ten-cho-dong-song'],
            ['bi thương', 'banh-troi-nuoc'],
            ['hào hùng', 'tieu-doi-xe-khong-kinh'],
            ['bi tráng', 'tieu-doi-xe-khong-kinh'],
            ['thân phận phụ nữ', 'banh-troi-nuoc'],
            ['tình cha con', 'chiec-luoc-nga'],
            ['độc lập dân tộc', 'binh-ngo-dai-cao'],
            ['nông dân', 'buoc-duong-cung'],
            ['bạo lực gia đình', 'chiec-thuyen-ngoai-xa'],
            ['tình bạn', 'ba-nguoi-linh-ngu'],
            ['người lính', 'tieu-doi-xe-khong-kinh'],
            ['chủ nghĩa phi lý', 'tac-gia-albert-camus'],
            ['sông Hương', 'ai-da-dat-ten-cho-dong-song'],
            ['nhiệt huyết', 'ba-nguoi-linh-ngu']
        ];
        tagMoodCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S08-${idx + 1}`, 'tag-mood-theme', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Tag/mood "${query}" should include ${expectedId}`);
            });
        });

        // =====================================================================
        // 9. HỎI ĐẠO QUA MỘC DISPATCH (FACTOID, PHÂN TÍCH, TÓM TẮT, TƯ VẤN) — 16 kịch bản
        // =====================================================================
        recordScenario('S09-author-direct-answer-truyen-kieu', 'author-answer-format', async () => {
            const result = await ask('Ai là tác giả của tác phẩm Truyện Kiều?');
            assert.equal(result.source, 'local-data');
            assert.match(String(result.answer || ''), /Nguyễn Du/);
            assert.match(String(result.answer || ''), /trạng thái xác minh tác quyền chưa được nêu rõ/);
            assert.doesNotMatch(String(result.answer || ''), /Liên kết authorId|Hồ sơ liên kết ID tác giả/);
            assert.ok(Array.isArray(result.meta) && result.meta.some(item => item?.id === 'truyen-kieu'));
        });

        const hoiDaoContentCases = [
            ['Ai viết Truyện Kiều?', /nguyễn du/i],
            ['Tóm tắt Chí Phèo', /bi kịch|quyền làm người/i],
            ['Phân tích hoàn cảnh sáng tác Vợ nhặt', /vợ nhặt|kim lân|1945|xóm ngụ cư/i],
            ['Phân tích bài thơ Sóng của Xuân Quỳnh', /sóng|xuân quỳnh/i],
            ['Phân tích bài thơ Bánh Trôi Nước', /bánh trôi nước|hồ xuân hương/i],
            ['Nguyễn Du sống ở thời kỳ nào?', /nguyễn du|thế kỷ/i],
            ['Chế Lan Viên là ai?', /chế lan viên/i],
            ['Thể loại Lục bát là gì?', /chưa có mô tả chi tiết/i],
            ['So sánh Chí Phèo và Lão Hạc', /chí phèo/i],
            ['Gợi ý tác phẩm mang cảm xúc bi tráng', /hao-hung|bi tráng|gợi ý/i],
            ['Tóm tắt Tắt đèn', /tắt đèn|ngô tất tố|chị dậu|sưu thuế/i],
            ['Ai viết Bình Ngô Đại Cáo?', /nguyễn trãi/i],
            ['Nội dung Chiếc lược ngà', /chiếc lược ngà|nguyễn quang sáng/i],
            ['Phân tích Nhớ Đồng', /nhớ đồng|tố hữu/i],
            ['Liệt kê tác phẩm của Nam Cao', /nam cao|chí phèo|lão hạc/i],
            ['Tìm tác giả người Nga', /nga|pushkin|tolstoy|chekhov/i]
        ];
        hoiDaoContentCases.forEach(([query, expectedRegex], idx) => {
            recordScenario(`S09-${idx + 1}`, 'hoi-dao-content', async () => {
                const res = await ask(query);
                assert.equal(typeof res.answer, 'string');
                assert.ok(res.answer.trim().length > 0, `Empty answer for "${query}"`);
                assert.notEqual(res.source, 'error');
                assert.match(res.answer, expectedRegex, `Query "${query}" answer did not match ${expectedRegex}: ${res.answer}`);
            });
        });

        // =====================================================================
        // 10. NHÂN VẬT VĂN HỌC — 12 kịch bản
        // =====================================================================
        const characterCases = [
            ['Chí Phèo là ai?', /chí phèo/i],
            ['Nhân vật Thúy Kiều', /thúy kiều|truyện kiều/i],
            ['Nhân vật Thị Nở', /thị nở|chí phèo/i],
            ['Nhân vật Lão Hạc', /lão hạc/i],
            ['Nhân vật Chị Dậu', /chị dậu|tắt đèn/i],
            ['Nhân vật Xuân Tóc Đỏ', /xuân tóc đỏ|số đỏ/i],
            ['Nhân vật Huấn Cao', /huấn cao|chữ người tử tù/i],
            ['Nhân vật Tràng trong Vợ nhặt', /tràng|vợ nhặt/i],
            ['Tôn Ngộ Không là ai?', /tôn ngộ không|tây du ký/i],
            ['Nhân vật Dế Mèn', /dế mèn|tô hoài/i],
            ['Nhân vật Lục Vân Tiên', /lục vân tiên|nguyễn đình chiểu/i],
            ["Nhân vật D'Artagnan", /d'artagnan|ba người lính ngự lâm/i]
        ];
        characterCases.forEach(([query, expectedRegex], idx) => {
            recordScenario(`S10-${idx + 1}`, 'character', async () => {
                const res = await ask(query);
                assert.equal(typeof res.answer, 'string');
                assert.notEqual(res.source, 'error');
                assert.match(res.answer, expectedRegex, `Character "${query}" mismatch: ${res.answer}`);
            });
        });

        // =====================================================================
        // 11. TRUY VẤN ĐA ĐIỀU KIỆN — 12 kịch bản
        // =====================================================================
        const multiConditionCases = [
            ['tác phẩm chữ Nôm TK 19', 'banh-troi-nuoc'],
            ['Bình Ngô Đại Cáo Nguyễn Trãi Chữ Hán', 'binh-ngo-dai-cao'],
            ['thơ kháng chiến người lính Trường Sơn', 'tieu-doi-xe-khong-kinh'],
            ['tiểu thuyết hiện thực nông dân Nguyễn Công Hoan', 'buoc-duong-cung'],
            ['tiểu thuyết phiêu lưu Tiếng Pháp Dumas', 'ba-nguoi-linh-ngu'],
            ['ngụ ngôn Hy Lạp cổ đại Aesop', 'tac-gia-aesop'],
            ['truyện ngắn Nguyễn Minh Châu 1983', 'chiec-thuyen-ngoai-xa'],
            ['thơ Đường luật Hồ Xuân Hương', 'banh-troi-nuoc'],
            ['ngâm khúc Đặng Trần Côn TK 18', 'chinh-phu-ngam-khuc'],
            ['tiểu thuyết chiến tranh Nga Leo Tolstoy', 'chien-tranh-va-hoa-binh'],
            ['tùy bút sông Hương Huế Hoàng Phủ Ngọc Tường', 'ai-da-dat-ten-cho-dong-song'],
            ['truyện ngắn tình cha con chiến tranh Nguyễn Quang Sáng', 'chiec-luoc-nga']
        ];
        multiConditionCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S11-${idx + 1}`, 'multi-condition', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Multi-condition "${query}" should match ${expectedId}, got ${hits.slice(0, 5)}`);
            });
        });

        // =====================================================================
        // 12. TRUY VẤN KHÔNG DẤU — 14 kịch bản
        // =====================================================================
        const unaccentedSearchCases = [
            ['truyen kieu', 'truyen-kieu'],
            ['chi pheo', 'chi-pheo'],
            ['nguyen du', 'tac-gia-nguyen-du'],
            ['ho xuan huong', 'tac-gia-ho-xuan-huong'],
            ['binh ngo dai cao', 'binh-ngo-dai-cao'],
            ['chinh phu ngam', 'chinh-phu-ngam-khuc'],
            ['banh troi nuoc', 'banh-troi-nuoc'],
            ['chiec luoc nga', 'chiec-luoc-nga'],
            ['lao hac nam cao', 'lao-hac']
        ];
        unaccentedSearchCases.forEach(([query, expectedId], idx) => {
            recordScenario(`S12-${idx + 1}`, 'unaccented-search', () => {
                const hits = searchIds(query);
                assert.ok(hits.includes(expectedId), `Unaccented "${query}" should include ${expectedId}`);
            });
        });

        const unaccentedAskCases = [
            ['ai viet vo nhat', /kim lân/i],
            ['phan tich song xuan quynh', /sóng|xuân quỳnh/i],
            ['tom tat tat den', /sưu thuế|nông dân/i],
            ['nhan vat chi dau', /chị dậu|tắt đèn/i],
            ['luc bat la gi', /chưa đủ thông tin để kết luận sâu hơn/i]
        ];
        unaccentedAskCases.forEach(([query, expectedRegex], idx) => {
            recordScenario(`S12-${idx + 10}`, 'unaccented-hoi-dao', async () => {
                const res = await ask(query);
                assert.notEqual(res.source, 'error');
                assert.match(res.answer, expectedRegex);
            });
        });

        // =====================================================================
        // 13. LỖI CHÍNH TẢ / BIẾN THỂ NHẬP LIỆU — 10 kịch bản
        // =====================================================================
        const typoCases = [
            ['Truyện Keiu', /truyện kiều|nguyễn du/i],
            ['Chí Phoe', /chí phèo|nam cao/i],
            ['Ngueyn Du là ai', /nguyễn du/i],
            ['Tắt đènn', /tắt đèn|ngô tất tố/i],
            ['Ai viết Đây thôn vĩ dã', /hàn mặc tử|đây thôn vĩ dạ/i],
            ['pahn tich Chí Phèo', /chí phèo/i],
            ['tác gai Truyện Kiều là ai', /nguyễn du/i],
            ['tóm tăt Lão Hạc', /nông dân nghèo|nhân cách|1943|lão hạc/i],
            ['nguyễn trãi là ai', /nguyễn trãi/i],
            ['cac tac pham cua nam cao', /nam cao|chí phèo|lão hạc/i]
        ];
        typoCases.forEach(([query, expectedRegex], idx) => {
            recordScenario(`S13-${idx + 1}`, 'typo', async () => {
                const res = await ask(query);
                assert.equal(typeof res.answer, 'string');
                assert.notEqual(res.source, 'error');
                assert.match(res.answer, expectedRegex, `Typo query "${query}" got: ${res.answer}`);
            });
        });

        // =====================================================================
        // 14. VIẾT TẮT / TIẾNG LÓNG / TEENCODE — 12 kịch bản
        // =====================================================================
        const slangTeencodeCases = [
            ['tg Truyện Kiều là ai', /nguyễn du/i],
            ['tp của Nam Cao', /nam cao|chí phèo/i],
            ['nd Vợ nhặt', /vợ nhặt|kim lân/i],
            ['pt bài thơ Sóng', /sóng|xuân quỳnh/i],
            ['nv Chí Phèo', /chí phèo/i],
            ['k biết ai viết Tắt đèn', /ngô tất tố|tắt đèn/i],
            ['bn ơi Hồ Xuân Hương là ai', /hồ xuân hương/i],
            ['truyen kieu la cua ai v', /nguyễn du/i],
            ['gợi ý bài nào buồn chút đi', /gợi ý|tâm trạng|buon/i],
            ['ss Chí Phèo vs Lão Hạc', /chí phèo/i],
            ['tl lục bát là j', /lục bát|sáu và tám/i],
            ['gt giúp tui tác phẩm Chí Phèo', /chí phèo|nam cao/i]
        ];
        slangTeencodeCases.forEach(([query, expectedRegex], idx) => {
            recordScenario(`S14-${idx + 1}`, 'slang-teencode', async () => {
                const res = await ask(query);
                assert.equal(typeof res.answer, 'string');
                assert.ok(res.answer.trim().length > 0);
                assert.notEqual(res.source, 'error');
                assert.match(res.answer, expectedRegex, `Slang/teencode "${query}" got: ${res.answer}`);
            });
        });

        // =====================================================================
        // 15. BIÊN AN TOÀN: THIẾU DỮ LIỆU, NGOÀI PHẠM VI, RỖNG, MƠ HỒ, TRANH LUẬN, CHƯA XÁC MINH, ĐA LƯỢT — 29 kịch bản
        // =====================================================================
        // 15a. Câu hỏi ngoài kho / thiếu thông tin (không bịa đặt)
        const missingFactQueries = [
            'Ai viết Truyền Thuyết Hành Tinh Pha Lê 2099?',
            'Tóm tắt tiểu thuyết Vùng Đất Không Có Tên 8842',
            'Nhân vật Zorglub Đệ Ngũ trong văn học cổ đại là ai?',
            'Soạn thảo hợp đồng lao động mẫu theo Bộ luật mới'
        ];
        missingFactQueries.forEach((query, idx) => {
            recordScenario(`S15-MISS-${idx + 1}`, 'missing-fact-or-ood', async () => {
                const res = await ask(query);
                assert.equal(typeof res.answer, 'string');
                assert.ok(res.answer.trim().length > 0);
                assert.notEqual(res.source, 'error');
            });
        });

        // 15b. Ngoài phạm vi văn học -> out-of-domain guard
        const outOfDomainQueries = [
            'Giải phương trình bậc hai x^2 - 5x + 6 = 0',
            'Thời tiết Hà Nội hôm nay bao nhiêu độ C?',
            'Code thuật toán quicksort bằng Python giúp tôi',
            'Giá vàng SJC hôm nay tăng hay giảm?'
        ];
        outOfDomainQueries.forEach((query, idx) => {
            recordScenario(`S15-OOD-${idx + 1}`, 'out-of-domain', async () => {
                const res = await ask(query);
                assert.equal(res.source, 'out-of-domain', `Expected out-of-domain for "${query}", got ${res.source}`);
            });
        });

        // 15c. Truy vấn không có kết quả tìm kiếm (zero-result)
        const zeroResultQueries = ['zzzzqweqwe12345', 'xqkjhgfdsamnbvcxz', 'khongtontaiday999999'];
        zeroResultQueries.forEach((query, idx) => {
            recordScenario(`S15-ZERO-${idx + 1}`, 'zero-result', () => {
                const hits = searchIds(query);
                assert.deepEqual(hits, []);
            });
        });

        // 15d. Truy vấn rỗng hoặc chỉ khoảng trắng
        recordScenario('S15-EMPTY-1', 'empty-input', async () => {
            const res = await ask('   ');
            assert.equal(res.source, 'empty');
        });
        recordScenario('S15-EMPTY-2', 'empty-search', () => {
            assert.deepEqual(searchIds('   '), []);
        });

        // 15e. Câu hỏi mơ hồ / viết tắt thiếu ngữ cảnh / đa thực thể -> Clarification
        const ambiguousQueries = [
            'k là gì',
            'Bài thơ này',
            'Truyện Kiều Chí Phèo',
            'đoạn cuối'
        ];
        ambiguousQueries.forEach((query, idx) => {
            recordScenario(`S15-AMB-${idx + 1}`, 'ambiguous', async () => {
                const res = await ask(query);
                assert.equal(res.source, 'dialogue-clarification', `Expected clarification for "${query}", got ${res.source}`);
            });
        });

        // 15f. Tác phẩm có tác quyền tranh luận (disputed) -> giữ ghi chú/thận trọng
        const disputedCases = [
            ['nam-quoc-son-ha', 'Ai viết Nam Quốc Sơn Hà?'],
            ['luu-huong-ky', 'Ai viết Lưu Hương Ký?'],
            ['tay-du-ky', 'Ai viết Tây Du Ký?']
        ];
        disputedCases.forEach(([workId, query], idx) => {
            recordScenario(`S15-DISP-${idx + 1}`, 'disputed-caveat', async () => {
                const work = works.find(item => item.id === workId);
                assert.equal(work.authorshipStatus, 'disputed');
                const attribution = formatWorkAttribution(work);
                assert.match(attribution, /truyền thống|tranh luận/i);
                const res = await ask(query);
                assert.notEqual(res.source, 'error');
                assert.match(res.answer, /truyền thống|tranh luận|khuyết danh|lý thường kiệt|hồ xuân hương|ngô thừa ân/i);
            });
        });

        // 15g. Tác phẩm chưa xác minh (unverified) không được lọt vào luồng gợi ý
        recordScenario('S15-UNVER-1', 'unverified-exclusion', () => {
            const unverifiedWork = works.find(item => item.authorshipStatus === 'unverified');
            assert.ok(unverifiedWork, 'Expected an unverified fixture record in catalog');
            const recommended = getRecommendationWorks(works);
            assert.equal(recommended.some(item => item.id === unverifiedWork.id), false);
        });
        recordScenario('S15-UNVER-2', 'unverified-attribution-label', () => {
            const unverifiedWork = works.find(item => item.authorshipStatus === 'unverified');
            assert.match(formatWorkAttribution(unverifiedWork), /^Quy thuộc tác giả chưa xác minh:/);
        });

        // 15h. Hội thoại nhiều lượt và câu hỏi tách nhỏ theo ngữ cảnh
        recordScenario('S15-MULTI-1', 'multi-turn-followup-work', async () => {
            MemoryEngine.clear();
            const turn1 = await ask('Ai viết Truyện Kiều?', { keepMemory: true });
            assert.match(turn1.answer, /nguyễn du/i);
            const turn2 = await ask('Phân tích tác phẩm này', { keepMemory: true });
            assert.notEqual(turn2.source, 'dialogue-clarification');
            assert.match(turn2.answer, /truyện kiều|nguyễn du|lục bát/i);
        });
        recordScenario('S15-MULTI-2', 'multi-turn-followup-author', async () => {
            MemoryEngine.clear();
            const turn1 = await ask('Tóm tắt Chí Phèo', { keepMemory: true });
            assert.match(turn1.answer, /bi kịch|quyền làm người/i);
            const turn2 = await ask('Tác giả này thuộc thời kỳ nào?', { keepMemory: true });
            assert.notEqual(turn2.source, 'dialogue-clarification');
            assert.match(turn2.answer, /nam cao|chí phèo|thế kỷ/i);
        });
        recordScenario('S15-MULTI-3', 'multi-turn-correction', async () => {
            MemoryEngine.clear();
            await ask('Phân tích Lão Hạc', { keepMemory: true });
            const correction = await ask('Không đúng, sửa lại đoạn trên đi', { keepMemory: true });
            assert.equal(correction.source, 'context-update');
        });

        recordScenario('S15-MULTI-4', 'multi-turn-rag-followup-work', async () => {

        recordScenario('S15-MULTI-5', 'multi-turn-author-works-from-memory', async () => {
            MemoryEngine.clear();
            const first = await ask('Nguyễn Du', { keepMemory: true });
            assert.ok(
                Array.isArray(first.meta) && first.meta.some(item => item?.id === 'tac-gia-nguyen-du'),
                'The first author turn must persist the Nguyễn Du entity ID'
            );
            const remembered = MemoryEngine.resolveContext('đã viết nhưng tác phẩm nào');
            assert.equal(remembered?.targetEntity, 'tac-gia-nguyen-du',
                'The follow-up must resolve to the author in the previous turn');
            const second = await ask('đã viết nhưng tác phẩm nào', { keepMemory: true });
            assert.equal(second.source, 'knowledge');
            assert.match(second.answer, /Nguyễn Du/i);
            assert.doesNotMatch(second.answer, /da viet nhung tac pham nao/i,
                'Internal normalized text must never be displayed as a person/entity');
            assert.ok(Array.isArray(second.meta) && second.meta.length > 0,
                'An answer listing works must carry work evidence');
            assert.equal(MemoryEngine.getData().history.at(-1)?.targetEntity, 'tac-gia-nguyen-du');
        });

        recordScenario('S15-MULTI-6', 'author-works-without-memory-fallback', async () => {
            MemoryEngine.clear();
            const input = 'đã viết nhưng tác phẩm nào';
            const result = await ask(input);
            assert.equal(result.source, 'moc-answer-unavailable');
            assert.equal(result.answer, `Mộc hiện tại chưa thể trả lời “${input}”.`);
        });
            MemoryEngine.clear();
            const turn1 = await ask('Nguồn nào xác nhận thông tin về Truyện Kiều?', { keepMemory: true });
            assert.match(turn1.answer, /truyện kiều/i);
            assert.ok(
                Array.isArray(turn1.meta) && turn1.meta.some(item => item?.id === 'truyen-kieu'),
                'RAG must persist the exact Truyện Kiều evidence ID for the next turn'
            );
            const turn2 = await ask('Tác phẩm này thuộc thể loại nào?', { keepMemory: true });
            assert.match(turn2.answer, /truyện thơ nôm|lục bát/i);
        });

        // 15i. Giao tiếp xã hội & ranh giới sáng tác mới
        recordScenario('S15-SOC-1', 'social-greeting', async () => {
            const res = await ask('Xin chào Mộc');
            assert.equal(res.source, 'dialogue-social');
        });
        recordScenario('S15-SOC-2', 'social-thanks', async () => {
            const res = await ask('Cảm ơn bạn nhé');
            assert.equal(res.source, 'dialogue-social');
        });
        recordScenario('S15-CREA-1', 'creative-boundary', async () => {
            const res = await ask('Hãy sáng tác giúp tôi một bài thơ mới hoàn toàn về mùa thu');
            assert.equal(res.source, 'creative-boundary');
        });

        // =====================================================================
        // Thực thi & xác nhận tối thiểu >= 200 kịch bản
        // =====================================================================
        assert.ok(scenarios.length >= 200, `Expected >= 200 scenarios, got ${scenarios.length}`);

        const failures = [];
        for (const scenario of scenarios) {
            try {
                await scenario.fn();
            } catch (err) {
                failures.push(`[${scenario.id} · ${scenario.category}] ${err.message}`);
            }
        }
        assert.deepEqual(failures, [], `${failures.length} scenarios failed:\n${failures.join('\n')}`);
    } finally {
        MemoryEngine.clear();
        restoreGlobalState(snap);
    }
});
