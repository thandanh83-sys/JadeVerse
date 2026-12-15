import test from 'node:test';
import assert from 'node:assert/strict';

import { MocCapabilityMap } from '../js/ai/capabilities/index.js';
import { buildWorkAttributionNote } from '../js/ai/capabilities/semantics.js';
import { MasterAI } from '../js/ai/moc-master.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { OutputAI } from '../js/ai/output-ai.js';
import { LiteraryEngine } from '../js/ai/literary-engine.js';
import { DataHub } from '../js/network/data-hub.js';
import { APP_DATA } from '../js/config.js';
import { invalidateDictionaryIndex } from '../js/ai/core.js';
import { VDSearchEngine } from '../js/search.js';

function replaceMethods(target, replacements) {
    const descriptors = Object.keys(replacements).map(key => [
        key,
        Object.getOwnPropertyDescriptor(target, key)
    ]);
    for (const [key, impl] of Object.entries(replacements)) {
        target[key] = impl;
    }
    return () => {
        for (const [key, desc] of descriptors.reverse()) {
            if (desc) Object.defineProperty(target, key, desc);
            else delete target[key];
        }
    };
}

async function withMemoryStorage(callback) {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const store = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: key => (store.has(key) ? store.get(key) : null),
            setItem: (key, value) => store.set(key, String(value))
        }
    });
    try {
        return await callback(store);
    } finally {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    }
}

function createLiteraryFixture() {
    const authors = {
        'author-nguyen-du': {
            id: 'author-nguyen-du',
            title: 'Nguyễn Du',
            name: 'Nguyễn Du',
            recordType: 'author',
            nationality: 'Việt Nam',
            era: 'Thế kỷ XVIII - XIX',
            style: 'Trữ tình cổ điển, nhân đạo',
            desc: 'Đại thi hào dân tộc, tác giả Truyện Kiều.'
        },
        'author-nam-cao': {
            id: 'author-nam-cao',
            title: 'Nam Cao',
            name: 'Nam Cao',
            recordType: 'author',
            nationality: 'Việt Nam',
            era: 'Thế kỷ XX (Trước Cách mạng tháng Tám)',
            style: 'Hiện thực phê phán, phân tích tâm lý',
            desc: 'Nhà văn hiện thực xuất sắc với đề tài người nông dân và trí thức nghèo.'
        }
    };

    const works = {
        'work-truyen-kieu': {
            id: 'work-truyen-kieu',
            title: 'Truyện Kiều',
            recordType: 'work',
            author: 'Nguyễn Du',
            authorId: 'author-nguyen-du',
            authorshipStatus: 'verified',
            the_loai: ['Truyện thơ Nôm', 'Lục bát'],
            cam_xuc: ['Buồn', 'Thương cảm'],
            era: 'Thế kỷ XVIII - XIX',
            year: 'Đầu thế kỷ XIX',
            desc: 'Kiệt tác truyện thơ lục bát về thân phận người phụ nữ trong xã hội phong kiến.',
            content: [
                'Trăm năm trong cõi người ta,',
                'Chữ tài chữ mệnh khéo là ghét nhau.',
                '',
                'Vầng trăng ai xẻ làm đôi,',
                'Nửa in gối chiếc, nửa soi dặm trường.'
            ].join('\n')
        },
        'work-chi-pheo': {
            id: 'work-chi-pheo',
            title: 'Chí Phèo',
            recordType: 'work',
            author: 'Nam Cao',
            authorId: 'author-nam-cao',
            authorshipStatus: 'verified',
            the_loai: ['Truyện ngắn', 'Hiện thực'],
            cam_xuc: ['Bi thương', 'Thương cảm'],
            era: 'Thế kỷ XX',
            year: '1941',
            desc: 'Bi kịch tha hóa và khát vọng hoàn lương của người nông dân cùng khổ qua hình tượng Chí Phèo và Thị Nở.',
            content: 'Hắn vừa đi vừa chửi. Bát cháo hành của Thị Nở làm hắn nhớ lại tiếng chim hót ngoài kia vui vẻ quá.'
        },
        'work-lao-hac': {
            id: 'work-lao-hac',
            title: 'Lão Hạc',
            recordType: 'work',
            author: 'Nam Cao',
            authorId: 'author-nam-cao',
            authorshipStatus: 'verified',
            the_loai: ['Truyện ngắn', 'Hiện thực'],
            cam_xuc: ['Bi thương', 'Thương cảm'],
            era: 'Thế kỷ XX',
            year: '1943',
            desc: 'Nỗi đau và lòng tự trọng của người nông dân nghèo trước bước đường cùng.',
            content: 'Lão Hạc thổi cơm, nhìn con Vàng mà nước mắt ứa ra.'
        },
        'work-bai-tho-thu-nghiem': {
            id: 'work-bai-tho-thu-nghiem',
            title: 'Trăng Đêm Quan Ải',
            recordType: 'work',
            author: 'Nguyễn Du',
            authorId: 'author-nguyen-du',
            authorshipStatus: 'verified',
            the_loai: ['Thơ lục bát'],
            cam_xuc: ['Buồn', 'Hoài niệm'],
            era: 'Thế kỷ XVIII - XIX',
            year: '1813',
            desc: 'Khúc ngâm về vầng trăng, dòng sông đêm khuya và nỗi nhớ cố hương.',
            content: [
                'Đêm thu gió thổi bên cầu,',
                'Vầng trăng lặng lẽ soi sầu bến sông.',
                '',
                'Ai hay sương sớm mênh mông,',
                'Mà lòng còn nhớ cánh hồng phương xa?'
            ].join('\n')
        },
        'work-khuyet-danh': {
            id: 'work-khuyet-danh',
            title: 'Chinh Phụ Khúc Dị Bản',
            recordType: 'work',
            author: 'Nguyễn Du',
            authorshipStatus: 'unverified',
            the_loai: ['Thơ lục bát'],
            cam_xuc: ['Buồn'],
            era: 'Thế kỷ XVIII - XIX',
            desc: 'Bản chép cổ chưa kiểm chứng rõ người sáng tác.',
            content: 'Gió thu thổi lạnh bên rèm,\nTrăng khuya soi bóng một đêm dài buồn.'
        }
    };

    const allRecords = { ...authors, ...works };
    const workList = Object.values(works);
    const authorList = Object.values(authors);

    const resolveRecord = query => {
        const q = String(query || '').toLowerCase().trim();
        for (const rec of Object.values(allRecords)) {
            if (q === rec.id.toLowerCase() || q.includes(rec.title.toLowerCase()) || rec.title.toLowerCase().includes(q)) {
                return rec;
            }
        }
        if (q.includes('nguyen du') || q.includes('nguyễn du')) return authors['author-nguyen-du'];
        if (q.includes('nam cao')) return authors['author-nam-cao'];
        if (q.includes('truyen kieu') || q.includes('truyện kiều')) return works['work-truyen-kieu'];
        if (q.includes('chi pheo') || q.includes('chí phèo')) return works['work-chi-pheo'];
        if (q.includes('lao hac') || q.includes('lão hạc')) return works['work-lao-hac'];
        if (q.includes('trang dem quan ai') || q.includes('trăng đêm quan ải')) return works['work-bai-tho-thu-nghiem'];
        if (q.includes('chinh phu khuc')) return works['work-khuyet-danh'];
        return null;
    };

    const originals = new Map();
    const origAllWorks = APP_DATA.allWorks;
    const origAllAuthors = APP_DATA.allAuthors;
    const origWorksData = APP_DATA.WORKS_DATA;
    const origAuthorData = APP_DATA.AUTHOR_DATA;
    const origDictData = APP_DATA.DICTIONARY_DATA;

    APP_DATA.allWorks = workList;
    APP_DATA.allAuthors = authorList;
    APP_DATA.WORKS_DATA = workList;
    APP_DATA.AUTHOR_DATA = authorList;
    APP_DATA.DICTIONARY_DATA = {
        ...(origDictData && typeof origDictData === 'object' ? origDictData : {}),
        symbols: {
            ...(origDictData?.symbols || {}),
            'Vầng trăng': {
                mean: 'Biểu tượng của ánh sáng thanh khiết, nỗi cô đơn và tri âm giữa cõi nhân sinh.',
                origin: 'Thi ca cổ điển phương Đông',
                context: 'Thường đi cùng bến sông, đêm khuya để soi chiếu tâm trạng thi nhân.'
            }
        },
        dienTich: {
            ...(origDictData?.dienTich || {}),
            'Dòng sông': {
                mean: 'Biểu tượng của dòng chảy thời gian và nỗi ly biệt.',
                origin: 'Văn học cổ điển'
            }
        }
    };
    invalidateDictionaryIndex();

    const restoreHub = replaceMethods(DataHub, {
        resolveIdFromQuery: query => {
            const rec = resolveRecord(query);
            if (!rec) return null;
            return {
                id: rec.id,
                group: rec.recordType === 'author' ? 'ky-tai' : 'tinh-hoa'
            };
        },
        getMetadata: id => {
            const rec = allRecords[id];
            if (!rec) return null;
            return {
                id: rec.id,
                group: rec.recordType === 'author' ? 'ky-tai' : 'tinh-hoa',
                data: rec
            };
        },
        getDetail: async id => {
            const rec = allRecords[id];
            return rec ? { content: rec.content || '' } : null;
        },
        getWorksByAuthor: authorId => workList.filter(w => w.authorId === authorId),
        getWorksByMood: mood => workList.filter(w => (w.cam_xuc || []).some(c => c.toLowerCase().includes(String(mood).toLowerCase()))),
        getWorksByGenre: genre => workList.filter(w => (w.the_loai || []).some(g => g.toLowerCase().includes(String(genre).toLowerCase()))),
        getAllWorks: () => workList,
        getAllAuthors: () => authorList,
        getGraph: id => {
            const rec = allRecords[id];
            if (!rec) return null;
            if (rec.recordType === 'work') {
                return {
                    author: rec.authorshipStatus === 'unverified' ? null : (authors[rec.authorId] || null),
                    relatedWorks: workList.filter(w => w.id !== rec.id).slice(0, 3)
                };
            }
            return {
                author: rec,
                relatedWorks: workList.filter(w => w.authorId === rec.id)
            };
        }
    });

    const restoreSearch = replaceMethods(VDSearchEngine, {
        search: query => {
            const q = String(query || '').toLowerCase();
            return Object.values(allRecords)
                .filter(rec => (
                    rec.title.toLowerCase().includes(q)
                    || (rec.desc || '').toLowerCase().includes(q)
                    || (rec.content || '').toLowerCase().includes(q)
                    || (q.includes('thị nở') && (rec.content || '').toLowerCase().includes('thị nở'))
                    || (q.includes('chí phèo') && rec.id === 'work-chi-pheo')
                ))
                .map(rec => ({ id: rec.id, score: 800 }));
        }
    });

    return () => {
        restoreSearch();
        restoreHub();
        APP_DATA.allWorks = origAllWorks;
        APP_DATA.allAuthors = origAllAuthors;
        APP_DATA.WORKS_DATA = origWorksData;
        APP_DATA.AUTHOR_DATA = origAuthorData;
        APP_DATA.DICTIONARY_DATA = origDictData;
        invalidateDictionaryIndex();
        originals.clear();
    };
}

test('1. Ngữ nghĩa tiếng Việt: so sánh tự nhiên, giải mã biểu tượng và cảm xúc nhân vật', async () => {
    const cleanup = createLiteraryFixture();
    try {
        await withMemoryStorage(async () => {
            const workComparison = await MasterAI.dispatch('Truyện Kiều khác gì Chí Phèo?');
            assert.equal(workComparison.source, 'comparison');
            assert.equal(workComparison.meta.length, 2);
            assert.match(workComparison.answer, /Truyện Kiều/);
            assert.match(workComparison.answer, /Chí Phèo/);
            assert.equal(OutputAI.validateAnswerForDisplay(workComparison.answer).valid, true);

            const authorComparison = await MasterAI.dispatch('so sanh nguyen du, nam cao');
            assert.equal(authorComparison.source, 'comparison');
            assert.equal(authorComparison.meta.length, 2);
            assert.match(authorComparison.answer, /Nguyễn Du/);
            assert.match(authorComparison.answer, /Nam Cao/);
            assert.equal(OutputAI.validateAnswerForDisplay(authorComparison.answer).valid, true);

            const symbolResult = await MocCapabilityMap.poetics.explainSymbol('ý nghĩa biểu tượng vầng trăng trong thơ');
            assert.equal(symbolResult.source, 'dictionary');
            assert.match(`${symbolResult.detail} ${symbolResult.answer}`, /Vầng trăng/i);
            assert.match(symbolResult.answer, /ánh sáng thanh khiết/);
            assert.equal(OutputAI.validateAnswerForDisplay(symbolResult.answer).valid, true);

            const charResult = await MocCapabilityMap.character.analyze('sao nhân vật Thị Nở thương Chí Phèo vậy?');
            assert.equal(charResult.source, 'character');
            assert.match(charResult.answer, /Chí Phèo/);
            assert.equal(OutputAI.validateAnswerForDisplay(charResult.answer).valid, true);

            const moodRecommend = await MocCapabilityMap.literature.recommend('buồn');
            assert.equal(moodRecommend.meta.length > 0, true);
            assert.equal(OutputAI.validateAnswerForDisplay(moodRecommend.answer).valid, true);
        });
    } finally {
        cleanup();
    }
});

test('2. Ngữ cảnh hội thoại đa lượt: giữ đối tượng, đọc đúng focus và so sánh nối tiếp', async () => {
    const cleanup = createLiteraryFixture();
    try {
        await withMemoryStorage(async () => {
            const turn1 = await MasterAI.dispatch('Phân tích Trăng Đêm Quan Ải');
            assert.equal(turn1.source, 'master-pipeline');
            assert.match(turn1.answer, /Trăng Đêm Quan Ải/);
            assert.equal(turn1.meta[0]?.id, 'work-bai-tho-thu-nghiem');

            const turn2 = await MasterAI.dispatch('đoạn cuối thế nào?');
            assert.equal(turn2.source, 'master-pipeline');
            assert.match(turn2.answer, /Trăng Đêm Quan Ải/);
            assert.match(turn2.answer, /Mà lòng còn nhớ cánh hồng phương xa\?/);
            assert.equal(OutputAI.validateAnswerForDisplay(turn2.answer).valid, true);

            const turn3 = await MasterAI.dispatch('ý nghĩa nhan đề?');
            assert.match(turn3.answer, /Trăng Đêm Quan Ải/);
            assert.equal(OutputAI.validateAnswerForDisplay(turn3.answer).valid, true);

            const turn4 = await MocCapabilityMap.comparison.compare('so sánh với Truyện Kiều', {
                activeEntity: { id: 'work-bai-tho-thu-nghiem', name: 'Trăng Đêm Quan Ải', group: 'tinh-hoa' }
            });
            assert.equal(turn4.source, 'comparison');
            assert.equal(turn4.meta.length, 2);
            assert.match(turn4.answer, /Trăng Đêm Quan Ải/);
            assert.match(turn4.answer, /Truyện Kiều/);
            assert.equal(OutputAI.validateAnswerForDisplay(turn4.answer).valid, true);
        });
    } finally {
        cleanup();
    }
});

test('3. Suy luận quan hệ đa bước & bảo vệ dữ liệu chưa kiểm chứng tác giả', async () => {
    const cleanup = createLiteraryFixture();
    try {
        const related = await MocCapabilityMap.knowledge.findRelated('Chí Phèo');
        assert.equal(related.source, 'knowledge');
        assert.equal(related.meta.some(m => m.id === 'work-lao-hac'), true);
        assert.match(related.answer, /Lão Hạc/);
        assert.match(related.answer, /cùng tác giả|cùng thể loại|cùng mạch cảm xúc/);
        assert.equal(OutputAI.validateAnswerForDisplay(related.answer).valid, true);

        const unverifiedSummary = await MocCapabilityMap.literature.summarize('Chinh Phụ Khúc Dị Bản');
        assert.match(unverifiedSummary.answer, /quy thuộc tác giả chưa được xác minh|quy thuộc tác giả chưa xác minh|chưa được kiểm chứng/i);
        assert.equal(OutputAI.validateAnswerForDisplay(unverifiedSummary.answer).valid, true);

        const unverifiedFindAuthor = await MocCapabilityMap.literature.findAuthor('Chinh Phụ Khúc Dị Bản');
        assert.equal(unverifiedFindAuthor.answer, 'Quy thuộc tác giả chưa xác minh: Nguyễn Du.');
        assert.equal(OutputAI.validateAnswerForDisplay(unverifiedFindAuthor.answer).valid, true);

        const verifiedFindAuthor = await MocCapabilityMap.literature.findAuthor('Truyện Kiều');
        assert.equal(verifiedFindAuthor.answer, 'Tác giả Nguyễn Du.');
        assert.equal(OutputAI.validateAnswerForDisplay(verifiedFindAuthor.answer).valid, true);

        const historyEra = await MocCapabilityMap.history.analyze('văn học tk 19');
        assert.equal(historyEra.source, 'history');
        assert.equal(OutputAI.validateAnswerForDisplay(historyEra.answer).valid, true);

        const commonUnverified = MocCapabilityMap.comparison.findCommonThread([
            { id: 'w1', title: 'A', author: 'Nguyễn Du', authorshipStatus: 'unverified', the_loai: ['Thơ lục bát'], cam_xuc: ['Buồn'] },
            { id: 'w2', title: 'B', author: 'Nguyễn Du', authorshipStatus: 'unverified', the_loai: ['Thơ lục bát'], cam_xuc: ['Buồn'] }
        ]);
        assert.doesNotMatch(commonUnverified, /cùng tác giả/i);
    } finally {
        cleanup();
    }
});

test('4. Tổng hợp phân tích văn học: khổ thơ, hình ảnh, điệp từ, câu hỏi tu từ và biểu tượng', async () => {
    const cleanup = createLiteraryFixture();
    try {
        const poem = [
            'Đêm thu gió thổi bên cầu,',
            'Vầng trăng lặng lẽ soi sầu bến sông.',
            '',
            'Đêm thu gió lạnh mênh mông,',
            'Mà lòng còn nhớ cánh hồng phương xa?'
        ].join('\n');

        const imageryReport = LiteraryEngine.analyzeImageryAndDevices(poem);
        assert.equal(imageryReport.stanzas.length, 2);
        assert.equal(imageryReport.openingLine, 'Đêm thu gió thổi bên cầu,');
        assert.equal(imageryReport.closingLine, 'Mà lòng còn nhớ cánh hồng phương xa?');
        assert.equal(imageryReport.imagery.includes('trăng'), true);
        assert.equal(imageryReport.rhetoricalQuestions.length, 1);
        assert.equal(imageryReport.repetitions.length >= 1, true);

        const symbols = await MocCapabilityMap.poetics.extractSymbols(poem, 3);
        assert.equal(symbols.some(s => s.keyword === 'Vầng trăng'), true);

        const analysis = await MocCapabilityMap.analysis.analyze(
            {
                id: 'work-bai-tho-thu-nghiem',
                title: 'Trăng Đêm Quan Ải',
                author: 'Nguyễn Du',
                authorshipStatus: 'verified',
                the_loai: ['Thơ lục bát'],
                cam_xuc: ['Buồn', 'Hoài niệm'],
                desc: 'Khúc ngâm về vầng trăng, dòng sông đêm khuya.',
                content: poem
            },
            { focus: 'stanza' }
        );
        assert.match(analysis.answer, /Nhận diện hình thức sơ bộ|khớp đồng bộ về số tiếng/);
        assert.match(analysis.answer, /Bóc tách theo từng khổ\/đoạn|Tiến trình 2 khổ thơ/);
        assert.match(analysis.answer, /Bút pháp và hình ảnh trong văn bản/);
        assert.equal(OutputAI.validateAnswerForDisplay(analysis.answer).valid, true);
    } finally {
        cleanup();
    }
});

test('5. Năng lực cảm thụ và gợi mở của Mộc giữ đầu ra có căn cứ', async () => {
    const cleanup = createLiteraryFixture();
    try {
        const poem = 'Đêm thu gió thổi bên cầu,\\nVầng trăng lặng lẽ soi sầu bến sông.';
        const praise = MocCapabilityMap['khuc-tan-thuong'].analyze(poem, 'Trăng Đêm Quan Ải', { focus: 'ending' });
        const goiMo = MocCapabilityMap['goi-mo'].analyze(poem, 'Trăng Đêm Quan Ải', { focus: 'ending' });

        for (const text of [praise.commentary, goiMo.commentary]) {
            const check = OutputAI.validateAnswerForDisplay(text);
            assert.equal(check.valid, true, JSON.stringify(check.failures));
        }
    } finally {
        cleanup();
    }
});

test('general record verification cannot be misreported as verified authorship', () => {
    const note = buildWorkAttributionNote({
        title: 'Tác phẩm thử nghiệm',
        author: 'Tên tác giả',
        verificationStatus: 'verified'
    });
    assert.equal(note, 'Tác giả: Tên tác giả.');
    assert.doesNotMatch(note, /sáng tác theo hồ sơ đã xác minh/);

    const linkedWithoutVerification = buildWorkAttributionNote({
        id: 'catalog-author-link',
        title: 'Tác phẩm liên kết trong danh mục',
        author: 'Tên tác giả',
        authorId: 'author-a'
    });
    assert.match(linkedWithoutVerification, /liên kết dữ liệu/);
    assert.match(linkedWithoutVerification, /chưa phải xác minh tác quyền độc lập/);
    assert.doesNotMatch(linkedWithoutVerification, /do Tên tác giả sáng tác/);

    const verifiedAttribution = buildWorkAttributionNote({
        title: 'Tác phẩm đã xác minh',
        author: 'Tên tác giả',
        authorshipStatus: 'verified',
        verificationStatus: 'needs-source'
    });
    assert.match(verifiedAttribution, /sáng tác theo hồ sơ đã xác minh/);

    const disputedAttribution = buildWorkAttributionNote({
        title: 'Nam Quốc Sơn Hà',
        author: 'Khuyết danh',
        traditionalAttribution: 'Truyền thống gắn bài thơ với Lý Thường Kiệt; chưa phải kết luận xác nhận.',
        attributionNote: 'Nên ghi tác giả là Khuyết danh và trình bày Lý Thường Kiệt dưới dạng truyền thống quy thuộc.',
        authorshipStatus: 'disputed'
    });
    assert.match(disputedAttribution, /quy thuộc tác giả còn tranh luận/);
    assert.match(disputedAttribution, /Khuyết danh/);
    assert.match(disputedAttribution, /Lý Thường Kiệt/);
    assert.doesNotMatch(disputedAttribution, /gắn với "Khuyết danh" theo truyền thống/);

    const unverifiedAttribution = buildWorkAttributionNote({
        title: 'Tuổi thơ thơ',
        author: 'Tố Hữu',
        authorshipStatus: 'unverified'
    });
    assert.match(unverifiedAttribution, /quy thuộc tác giả chưa được xác minh/i);
    assert.doesNotMatch(unverifiedAttribution, /Tác giả: Tố Hữu/);
});


test('Mộc chỉ chạy một lần từng năng lực nằm trong phân tích tổng hợp', async () => {
    const cleanup = createLiteraryFixture();
    const counts = { analysis: 0, praise: 0, goiMo: 0 };
    const originals = {
        analysis: MocCapabilityMap.analysis.analyze,
        praise: MocCapabilityMap['khuc-tan-thuong'].analyze,
        goiMo: MocCapabilityMap['goi-mo'].analyze
    };

    MocCapabilityMap.analysis.analyze = async function (...args) {
        counts.analysis += 1;
        return originals.analysis.apply(this, args);
    };
    MocCapabilityMap['khuc-tan-thuong'].analyze = function (...args) {
        counts.praise += 1;
        return originals.praise.apply(this, args);
    };
    MocCapabilityMap['goi-mo'].analyze = function (...args) {
        counts.goiMo += 1;
        return originals.goiMo.apply(this, args);
    };

    try {
        await withMemoryStorage(async () => {
            const result = await MasterAI.dispatch('Phân tích Trăng Đêm Quan Ải');
            assert.equal(result.source, 'master-pipeline');
            assert.deepEqual(counts, { analysis: 1, praise: 1, goiMo: 1 });
            assert.equal((result.answer.match(/Khúc Tán Thưởng:/g) || []).length, 1);
            assert.equal((result.answer.match(/Lời Gợi Mở:/g) || []).length, 1);
            assert.equal(OutputAI.validateAnswerForDisplay(result.answer).valid, true);
        });
    } finally {
        MocCapabilityMap.analysis.analyze = originals.analysis;
        MocCapabilityMap['khuc-tan-thuong'].analyze = originals.praise;
        MocCapabilityMap['goi-mo'].analyze = originals.goiMo;
        cleanup();
    }
});


test('Literature recommendations apply the shared bibliographic eligibility policy', async () => {
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalGenres = APP_DATA.THE_LOAI_DATA;
    APP_DATA.THE_LOAI_DATA = [{ id: 'tho-luc-bat', name: 'Thơ Lục Bát' }];
    APP_DATA.WORKS_DATA = [
        { id: 'recommend-verified', title: 'Tác phẩm đã xác minh', recordType: 'work', author: 'Tác giả A', authorshipStatus: 'verified', verificationStatus: 'verified', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'recommend-disputed', title: 'Tác phẩm quy thuộc tranh luận', recordType: 'work', author: 'Khuyết danh', authorshipStatus: 'disputed', verificationStatus: 'verified', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'recommend-legacy', title: 'Tác phẩm hồ sơ cũ', recordType: 'work', author: 'Tác giả B', authorshipStatus: 'verified', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'recommend-needs-source', title: 'Tác phẩm thiếu nguồn', recordType: 'work', author: 'Tác giả C', authorshipStatus: 'verified', verificationStatus: 'needs-source', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'recommend-unreviewed', title: 'Tác phẩm nguồn chưa rà soát', recordType: 'work', author: 'Tác giả D', authorshipStatus: 'verified', verificationStatus: 'source-listed-unreviewed', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'recommend-unknown', title: 'Tác phẩm trạng thái lạ', recordType: 'work', author: 'Tác giả E', authorshipStatus: 'verified', verificationStatus: 'pending-review', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'recommend-collection', title: 'Tuyển tập', recordType: 'collection', authorshipStatus: 'verified', verificationStatus: 'verified', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] }
    ];
    try {
        const result = await MocCapabilityMap.literature.recommend('Thơ Lục Bát');
        const ids = result.meta.map(work => work.id).sort();
        assert.deepEqual(ids, ['recommend-disputed', 'recommend-legacy', 'recommend-verified'].sort());
    } finally {
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.THE_LOAI_DATA = originalGenres;
    }
});


test('Character lookup preserves Vietnamese diacritics from the original question', async () => {
    const result = MocCapabilityMap.character._findCharacterMentionInText(
        'sao nhân vật Thị Nở thương Chí Phèo vậy?',
        {
            mocServices: {
                dataHub: {
                    getAllWorks: () => [{
                        id: 'character-thi-no',
                        title: 'Chí Phèo',
                        recordType: 'work',
                        authorshipStatus: 'verified',
                        verificationStatus: 'verified',
                        desc: 'Nhân vật Thị Nở xuất hiện trong truyện.'
                    }]
                }
            }
        }
    );
    assert.equal(result?.displayName, 'Thị Nở');
    assert.equal(result?.findings.length, 1);
});

test('Character summaries preserve disputed and unverified authorship labels', () => {
    const disputed = MocCapabilityMap.character._synthesizeCharacterInfo('Chí Phèo', [{
        work: {
            id: 'character-disputed-attribution',
            title: 'Chí Phèo dị bản',
            author: 'Nam Cao',
            authorshipStatus: 'disputed',
            recordType: 'work',
            desc: 'Một bản ghi có quy thuộc còn tranh luận.'
        },
        context: 'Nhân vật xuất hiện trong hồ sơ.'
    }]);
    assert.match(disputed.answer, /quy thuộc: Theo truyền thống quy thuộc: Nam Cao/);
    assert.doesNotMatch(disputed.answer, /tác phẩm "Chí Phèo dị bản" của Nam Cao/);

    const unverified = MocCapabilityMap.character._synthesizeCharacterInfo('Chí Phèo', [{
        work: {
            id: 'character-unverified-attribution',
            title: 'Chí Phèo bản ghi chưa xác minh',
            author: 'Nam Cao',
            authorshipStatus: 'unverified',
            recordType: 'work',
            desc: 'Một bản ghi chưa xác minh.'
        },
        context: 'Nhân vật xuất hiện trong hồ sơ.'
    }]);
    assert.match(unverified.answer, /quy thuộc: Quy thuộc tác giả chưa xác minh: Nam Cao/);
    assert.match(unverified.detail, /Quy thuộc tác giả: Quy thuộc tác giả chưa xác minh/);

    const collection = MocCapabilityMap.character._synthesizeCharacterInfo('Nhân vật tập hợp', [{
        work: {
            id: 'character-collection-attribution',
            title: 'Tuyển tập nhân vật',
            author: 'Nhiều tác giả',
            recordType: 'collection',
            authorshipStatus: 'verified',
            verificationStatus: 'verified',
            desc: 'Bản ghi tuyển tập có nhiều nhân vật.'
        },
        context: 'Bản ghi nhắc đến nhân vật.'
    }]);
    assert.match(collection.answer, /không xác định tác giả riêng/);
    assert.doesNotMatch(collection.answer, /tác phẩm "Tuyển tập nhân vật" của Nhiều tác giả/);
});

test('Character lookup does not use works with pending or unreviewed bibliographic status', async () => {
    const workRecords = [
        { id: 'chi-pheo-verified', title: 'Chí Phèo', recordType: 'work', authorshipStatus: 'verified', verificationStatus: 'verified', desc: 'Nhân vật Chí Phèo.' },
        { id: 'chi-pheo-disputed', title: 'Chí Phèo dị bản', recordType: 'work', authorshipStatus: 'disputed', verificationStatus: 'verified', desc: 'Nhân vật Chí Phèo.' },
        { id: 'chi-pheo-legacy', title: 'Chí Phèo bản ghi cũ', recordType: 'work', authorshipStatus: 'verified', desc: 'Nhân vật Chí Phèo.' },
        { id: 'chi-pheo-pending', title: 'Chí Phèo thiếu nguồn', recordType: 'work', authorshipStatus: 'verified', verificationStatus: 'needs-source', desc: 'Nhân vật Chí Phèo.' },
        { id: 'chi-pheo-unreviewed', title: 'Chí Phèo nguồn chưa rà soát', recordType: 'work', authorshipStatus: 'verified', verificationStatus: 'source-listed-unreviewed', desc: 'Nhân vật Chí Phèo.' },
        { id: 'chi-pheo-unverified-author', title: 'Chí Phèo quy thuộc chưa xác minh', recordType: 'work', authorshipStatus: 'unverified', verificationStatus: 'verified', desc: 'Nhân vật Chí Phèo.' },
        { id: 'chi-pheo-collection', title: 'Chí Phèo tuyển tập', recordType: 'collection', authorshipStatus: 'verified', verificationStatus: 'verified', desc: 'Nhân vật Chí Phèo.' }
    ];
    const byId = new Map(workRecords.map(work => [work.id, work]));
    const detailCalls = [];
    const hub = {
        getAllWorks: () => workRecords,
        search: () => workRecords.map(work => ({ id: work.id, type: 'tinh-hoa' })),
        getMetadata: id => byId.has(id) ? { data: byId.get(id) } : null,
        getDetail: async id => { detailCalls.push(id); return { content: 'Nhân vật Chí Phèo.' }; }
    };
    const context = { mocServices: { dataHub: hub } };
    const indexed = MocCapabilityMap.character._scanWorksForCharacter('chi pheo', context);
    assert.deepEqual(indexed.map(item => item.work.id).sort(), [
        'chi-pheo-disputed', 'chi-pheo-legacy', 'chi-pheo-verified'
    ].sort());

    const detailed = await MocCapabilityMap.character._scanWorkDetailsForCharacter('chi pheo', context);
    assert.deepEqual(detailed.map(item => item.work.id).sort(), [
        'chi-pheo-disputed', 'chi-pheo-legacy', 'chi-pheo-verified'
    ].sort());
    assert.ok(!detailCalls.includes('chi-pheo-pending'));
    assert.ok(!detailCalls.includes('chi-pheo-unreviewed'));
});

test('Knowledge related-work suggestions use DataHub eligibility for both root and candidate works', async () => {
    const root = { id: 'knowledge-root', title: 'Tác phẩm gốc', authorshipStatus: 'verified', verificationStatus: 'verified', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'], cam_xuc: ['trầm lắng'], era: 'Thế kỷ XIX' };
    const verified = { id: 'knowledge-verified', title: 'Tác phẩm đủ nguồn', authorshipStatus: 'verified', verificationStatus: 'verified', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'], cam_xuc: ['trầm lắng'], era: 'Thế kỷ XIX' };
    const disputed = { id: 'knowledge-disputed', title: 'Tác phẩm quy thuộc tranh luận', authorshipStatus: 'disputed', verificationStatus: 'verified', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'], cam_xuc: ['trầm lắng'], era: 'Thế kỷ XIX' };
    const pending = { id: 'knowledge-pending', title: 'Tác phẩm thiếu nguồn', authorshipStatus: 'verified', verificationStatus: 'needs-source', the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'], cam_xuc: ['trầm lắng'], era: 'Thế kỷ XIX' };
    const records = new Map([root, verified, disputed, pending].map(work => [work.id, work]));
    const hub = {
        resolveIdFromQuery: () => ({ id: root.id, group: 'tinh-hoa' }),
        getMetadata: id => records.has(id) ? { id, group: 'tinh-hoa', data: records.get(id) } : null,
        getGraph: () => ({ relatedWorks: [] }),
        getAllWorks: () => [...records.values()]
    };
    const result = await MocCapabilityMap.knowledge.findRelated(root.id, { mocServices: { dataHub: hub } });
    assert.deepEqual(result.meta.map(work => work.id).sort(), [verified.id, disputed.id].sort());
    assert.ok(!result.meta.some(work => work.id === pending.id));

    records.set(root.id, { ...root, verificationStatus: 'needs-source' });
    const blockedRoot = await MocCapabilityMap.knowledge.findRelated(root.id, { mocServices: { dataHub: hub } });
    assert.deepEqual(blockedRoot.meta, []);
    assert.match(blockedRoot.answer, /chưa đủ điều kiện kiểm chứng thư mục/);
});

test('Comparison common-thread summaries exclude records without verified bibliographic status', () => {
    const summary = MocCapabilityMap.comparison.findCommonThread([
        { id: 'comparison-a', title: 'Tác phẩm A', author: 'Nguyễn Du', authorshipStatus: 'verified', verificationStatus: 'verified', era: 'Thế kỷ XIX', cam_xuc: ['buồn'], the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'comparison-b', title: 'Tác phẩm B', author: 'Nguyễn Du', authorshipStatus: 'verified', verificationStatus: 'verified', era: 'Thế kỷ XIX', cam_xuc: ['buồn'], the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] },
        { id: 'comparison-pending', title: 'Tác phẩm thiếu nguồn', author: 'Tác giả không được suy ra', authorshipStatus: 'verified', verificationStatus: 'needs-source', era: 'Thế kỷ XIX', cam_xuc: ['buồn'], the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat'] }
    ]);
    assert.match(summary, /Tất cả tác phẩm đều của cùng tác giả <b>Nguyễn Du<\/b>/);
    assert.doesNotMatch(summary, /Tác giả không được suy ra/);
});



test('Comparison common-thread counts each work and metadata value only once', () => {
    const originalGenres = APP_DATA.THE_LOAI_DATA;
    APP_DATA.THE_LOAI_DATA = [{ id: 'tho-luc-bat', name: 'Thơ Lục Bát' }];
    const first = {
        id: 'comparison-duplicate-a',
        title: 'Tác phẩm A',
        authorshipStatus: 'verified',
        verificationStatus: 'verified',
        era: 'Thế kỷ XIX',
        cam_xuc: ['buồn', 'Buồn', 'buồn'],
        the_loai: ['Thơ Lục Bát'],
        genreIds: ['tho-luc-bat']
    };
    const second = {
        id: 'comparison-duplicate-b',
        title: 'Tác phẩm B',
        authorshipStatus: 'verified',
        verificationStatus: 'verified',
        era: 'Thế kỷ XIX',
        cam_xuc: ['buồn'],
        the_loai: ['Thơ Lục Bát'], genreIds: ['tho-luc-bat']
    };
    const summary = MocCapabilityMap.comparison.findCommonThread([first, first, second]);
    assert.match(summary, /Tất cả tác phẩm cùng mang cảm xúc <b>buồn<\/b>/);
    assert.match(summary, /Tất cả tác phẩm cùng thuộc thể loại <b>Thơ Lục Bát<\/b>/);
    assert.doesNotMatch(summary, /3\/2|2\/2/);
    APP_DATA.THE_LOAI_DATA = originalGenres;
});

test('Các năng lực văn học dùng chung một hàm chọn phần tử an toàn', async () => {
    const { pickRandom } = await import('../js/ai/capabilities/semantics.js');
    assert.equal(pickRandom([]), '');
    assert.equal(pickRandom(null), '');
    assert.equal(pickRandom(['only']), 'only');
});
