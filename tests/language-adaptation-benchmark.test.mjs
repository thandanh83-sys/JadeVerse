import test from 'node:test';
import assert from 'node:assert/strict';
import {
    RawInputKeeper,
    VietnameseNormalizer,
    AbbreviationDictionary,
    SlangAndTeencodeDetector,
    TypoCorrection,
    SpeechErrorHandler,
    MixedLanguageParser,
    DialectRecognition,
    LanguageAdaptation,
    InputIntegrityGuard
} from '../js/ai/language-adaptation.js';
import {
    InputUnderstanding,
    ContextReconstruction,
    CorrectionDetector,
    EntityAndReferenceResolver,
    AmbiguityDetector,
    IntentClassifier,
    ConfidenceCalibrator,
    InputAudit
} from '../js/ai/input-understanding.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { stripHtml } from '../js/utils.js';
import { LanguageEngine } from '../js/runtime/moc-core.js';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { MasterAI } from '../js/ai/moc-master.js';

function withMockStorage(fn) {
    const store = new Map();
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: (k) => (store.has(k) ? store.get(k) : null),
            setItem: (k, v) => store.set(k, String(v)),
            removeItem: (k) => store.delete(k),
            clear: () => store.clear()
        }
    });
    const restore = () => {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    };
    try {
        const result = fn();
        if (result && typeof result.then === 'function') return result.finally(restore);
        restore();
        return result;
    } catch (error) {
        restore();
        throw error;
    }
}

function seedTurn(query, entityIds) {
    MemoryEngine.saveTurn(query, {
        answer: `Thông tin ${query}`,
        meta: entityIds.map(id => ({ id, title: id }))
    });
}

test('Kiến trúc 15 thành phần của Input Understanding & Language Adaptation Layer được export đầy đủ', () => {
    const modules = [
        RawInputKeeper,
        VietnameseNormalizer,
        AbbreviationDictionary,
        SlangAndTeencodeDetector,
        TypoCorrection,
        SpeechErrorHandler,
        MixedLanguageParser,
        DialectRecognition,
        IntentClassifier,
        EntityAndReferenceResolver,
        ContextReconstruction,
        AmbiguityDetector,
        CorrectionDetector,
        ConfidenceCalibrator,
        InputAudit,
        LanguageAdaptation,
        InputUnderstanding
    ];
    for (const mod of modules) {
        assert.ok(mod && typeof mod === 'object');
    }
});

test('Nhóm 1–8: Viết tắt, lược nguyên âm, sai chính tả, thiếu dấu, teencode, Gen Z, giãn chữ & hoa/thường', () => {
    // 1. Viết tắt phổ biến & ngữ cảnh chữ k
    const u1 = InputUnderstanding.analyze('mn cho mik hoi tac pham nay ptich ntn dc ko');
    assert.ok(u1.expressionAxis.surfaceTraits.includes('abbreviation'));
    assert.ok(u1.adaptedText.includes('moi nguoi'));
    assert.ok(u1.adaptedText.includes('phan tich'));
    assert.ok(u1.adaptedText.includes('duoc khong'));

    // "k" trong ngữ cảnh ký hiệu KHÔNG bị thay máy móc thành "khong"
    const uKAmbig = InputUnderstanding.analyze('k hiểu K là gì');
    assert.equal(uKAmbig.ambiguity.detected, true);
    assert.equal(uKAmbig.route, 'Clarification');
    assert.ok(uKAmbig.expressionAxis.abbreviations.ambiguous.some(a => a.token === 'k'));

    // 2. Lược bỏ nguyên âm ("ngh thuat")
    const u2 = InputUnderstanding.analyze('ptich ngh thuat bai tho Tay Tien');
    assert.ok(u2.adaptedText.includes('nghe thuat'));
    assert.equal(u2.intent, 'LITERARY_ANALYSIS');
    assert.ok(u2.entities.works.some(w => w.name === 'Tây Tiến'));

    // 3. Sai chính tả ("tác giã, văn họk, nghệ thuât")
    const u3 = InputUnderstanding.analyze('tác giã văn họk và nghệ thuât Truyện Kiều');
    assert.ok(u3.adaptedText.includes('tac gia van hoc va nghe thuat truyen kieu'));
    assert.ok(u3.entities.works.some(w => w.name === 'Truyện Kiều'));

    // 4. Thiếu dấu tiếng Việt ("phan tich bai tho day thon vi da")
    const u4 = InputUnderstanding.analyze('phan tich bai tho day thon vi da');
    assert.equal(u4.expressionAxis.wasAccentless, true);
    assert.equal(u4.intent, 'LITERARY_ANALYSIS');
    assert.ok(u4.entities.works.some(w => w.name === 'Đây thôn Vĩ Dạ'));

    // 5. Teencode ("mik, bn, z, j, hăm, hem, thui")
    const u5 = InputUnderstanding.analyze('bn oi mik hem bik bai nay noi ve j thui');
    assert.equal(u5.expressionAxis.slangAndTeencode.hasTeencode, true);
    assert.ok(u5.adaptedText.includes('ban oi minh khong biet bai nay noi ve gi thoi'));

    // 6. Gen Z / tiếng lóng
    const u6 = InputUnderstanding.analyze('đỉnh z, bài thơ Tây Tiến cuốn xỉu, phân tích thử xem');
    assert.equal(u6.expressionAxis.slangAndTeencode.hasSlang, true);
    assert.equal(u6.intent, 'LITERARY_ANALYSIS');
    assert.ok(u6.entities.works.some(w => w.name === 'Tây Tiến'));

    // 7. Viết biến dạng kéo dài ("hayyyyy, đẹpppp, saoooo")
    const u7 = InputUnderstanding.analyze('Bài thơ Tây Tiến đẹpppp và hayyyyy saoooo?');
    assert.equal(u7.expressionAxis.hadElongation, true);
    assert.ok(u7.adaptedText.includes('dep'));
    assert.ok(u7.adaptedText.includes('hay'));
    assert.ok(u7.adaptedText.includes('sao'));

    // 8. Hoa/thường bất quy tắc ("tRuyện kIỀu, NGUYỄN du")
    const u8 = InputUnderstanding.analyze('tRuyện kIỀu của NGUYỄN du viết về gì?');
    assert.equal(u8.expressionAxis.hasIrregularCasing, true);
    assert.ok(u8.entities.works.some(w => w.name === 'Truyện Kiều'));
    assert.ok(u8.entities.authors.some(a => a.name === 'Nguyễn Du'));
});

test('Nhóm 9–16: Thiếu dấu câu, câu cụt, gõ nhầm bàn phím, lặp từ, trộn Việt–Anh, địa phương, ASR & Emoji', () => {
    // 9. Thiếu dấu câu liền mạch
    const u9 = InputUnderstanding.analyze('phân tích truyện kiều đoạn trao duyên và nghệ thuật');
    assert.equal(u9.expressionAxis.missingPunctuationRunOn, true);
    assert.equal(u9.intent, 'LITERARY_ANALYSIS');
    assert.ok(u9.entities.works.some(w => w.name === 'Truyện Kiều'));

    // 10. Câu cụt có lịch sử
    withMockStorage(() => {
        seedTurn('Phân tích Tây Tiến', ['tac-gia-quang-dung', 'tay-tien']);
        for (const frag of ['còn tác giả?', 'thế bài này?', 'ý nghĩa?']) {
            const u = InputUnderstanding.analyze(frag);
            assert.equal(u.intent, 'CONTEXT_FOLLOWUP', frag);
            assert.equal(u.reference.resolved, true, frag);
        }
    });

    // 11. Gõ nhầm bàn phím ("ngueyn du", "truyen kieuu")
    const u11 = InputUnderstanding.analyze('ngueyn du viết truyen kieuu năm nào?');
    assert.equal(u11.expressionAxis.typos.hasTypos, true);
    assert.ok(u11.entities.authors.some(a => a.name === 'Nguyễn Du'));
    assert.ok(u11.entities.works.some(w => w.name === 'Truyện Kiều'));
    assert.equal(u11.intent, 'FACTOID');

    // 12. Lặp từ, lặp câu
    const u12 = InputUnderstanding.analyze('phân tích phân tích bài thơ Tây Tiến này');
    assert.ok(u12.expressionAxis.surfaceTraits.includes('word-or-phrase-repetition'));
    assert.equal(u12.intent, 'LITERARY_ANALYSIS');
    assert.ok(u12.entities.works.some(w => w.name === 'Tây Tiến'));

    // 13. Trộn ngôn ngữ Việt–Anh
    const u13a = InputUnderstanding.analyze('phân tích poem Tây Tiến này');
    assert.equal(u13a.expressionAxis.mixedLanguage.isMixedLanguage, true);
    assert.equal(u13a.intent, 'LITERARY_ANALYSIS');
    const u13b = InputUnderstanding.analyze('explain tác phẩm Chí Phèo');
    assert.equal(u13b.expressionAxis.mixedLanguage.isMixedLanguage, true);
    assert.equal(u13b.intent, 'FACTOID');
    assert.ok(u13b.entities.works.some(w => w.name === 'Chí Phèo'));

    // 14. Tiếng địa phương ("răng, mô, tê, chi, bữa ni")
    const u14 = InputUnderstanding.analyze('bữa ni bài thơ Tây Tiến nói chi răng?');
    assert.equal(u14.expressionAxis.dialects.hasDialect, true);
    assert.equal(u14.expressionAxis.dialects.preservedOriginalIntent, true);
    assert.ok(u14.entities.works.some(w => w.name === 'Tây Tiến'));
    assert.equal(u14.intent, 'FACTOID');

    // 15. Lỗi nhận dạng giọng nói (ASR): "Nguyễn Du" -> "nguyễn ru"
    const u15 = InputUnderstanding.analyze('nguyễn ru là ai?');
    assert.equal(u15.expressionAxis.speechErrors.hasSpeechErrors, true);
    assert.ok(u15.entities.authors.some(a => a.name === 'Nguyễn Du'));
    assert.equal(u15.intent, 'FACTOID');

    // 16. Emoji và ký hiệu
    const u16 = InputUnderstanding.analyze('bài thơ Tây Tiến hay quá 😭 phân tích đi');
    assert.deepEqual(u16.expressionAxis.emojis, ['😭']);
    assert.equal(u16.intent, 'LITERARY_ANALYSIS');
});

test('Nhóm 17–25: Chia nhiều tin nhắn, tự sửa trong câu, ẩn ý, mỉa mai, đồng âm, thiếu chủ ngữ, hỗn hợp, HTML/URL & khoảng trắng', () => {
    // 17. Chia nhiều tin nhắn: "phân tích bài thơ này" -> "từng khổ nha"
    withMockStorage(() => {
        seedTurn('phân tích bài thơ Tây Tiến này', ['tay-tien']);
        const u17 = InputUnderstanding.analyze('từng khổ nha');
        assert.equal(u17.contextReconstruction.wasReconstructed, true);
        assert.equal(u17.contextReconstruction.mergedWithPreviousTurn, true);
        assert.equal(u17.intent, 'CONTEXT_FOLLOWUP');
        assert.equal(u17.route, 'Memory + Expert');
        assert.equal(u17.reference.primaryId, 'tay-tien');
    });

    // 18. Sửa lời ngay trong câu ("phân tích Chí Phèo, à không, Lão Hạc")
    const u18 = InputUnderstanding.analyze('phân tích Chí Phèo, à không, Lão Hạc');
    assert.equal(u18.correction.isInlineSelfCorrection, true);
    assert.equal(u18.intent, 'LITERARY_ANALYSIS');
    assert.equal(u18.route, 'Expert');
    assert.ok(u18.entities.works.some(w => w.name === 'Lão Hạc'));
    assert.ok(!u18.entities.works.some(w => w.name === 'Chí Phèo'));

    // 19. Câu hỏi ẩn ý ("sao nhân vật này khổ dữ vậy?")
    withMockStorage(() => {
        seedTurn('Tìm nhân vật Chí Phèo', ['char-chi-pheo']);
        const u19 = InputUnderstanding.analyze('sao nhân vật này khổ dữ vậy?');
        assert.equal(u19.intent, 'CONTEXT_FOLLOWUP');
        assert.equal(u19.route, 'Memory + Expert');
        assert.equal(u19.reference.primaryId, 'char-chi-pheo');
    });

    // 20. Cách nói mỉa mai ("hay quá ha, đọc chẳng hiểu gì")
    const u20 = InputUnderstanding.analyze('hay quá ha, đọc chẳng hiểu gì');
    assert.equal(u20.expressionAxis.slangAndTeencode.isSarcastic, true);
    assert.equal(u20.intent, 'HELP_REQUEST');
    assert.equal(u20.route, 'Dialogue');
    assert.equal(RagEngine.isQuestion('hay quá ha, đọc chẳng hiểu gì'), false);

    // 21. Từ đồng âm / gần âm ("xử thi", "nhân đề")
    const u21a = InputUnderstanding.analyze('thể loại xử thi là gì?');
    assert.ok(u21a.expressionAxis.typos.homophones.some(h => h.suggested === 'sử thi'));
    assert.ok(u21a.adaptedText.includes('su thi'));
    const u21b = InputUnderstanding.analyze('ý nghĩa nhân đề tác phẩm Truyện Kiều');
    assert.ok(u21b.expressionAxis.typos.homophones.some(h => h.suggested === 'nhan đề'));
    assert.ok(u21b.adaptedText.includes('nhan de'));

    // 22. Thiếu chủ ngữ / đối tượng ("phân tích đoạn cuối đi")
    const u22NoCtx = InputUnderstanding.analyze('phân tích đoạn cuối đi');
    assert.equal(u22NoCtx.route, 'Clarification');
    withMockStorage(() => {
        seedTurn('Tây Tiến', ['tay-tien']);
        const u22WithCtx = InputUnderstanding.analyze('phân tích đoạn cuối đi');
        assert.equal(u22WithCtx.route, 'Memory + Expert');
        assert.equal(u22WithCtx.reference.primaryId, 'tay-tien');
    });

    // 23. Kết hợp nhiều lỗi ("bn oi ptich giup mik bai tho nay vs 😭")
    withMockStorage(() => {
        seedTurn('Đây thôn Vĩ Dạ', ['day-thon-vi-da']);
        const u23 = InputUnderstanding.analyze('bn oi ptich giup mik bai tho nay vs 😭');
        assert.equal(u23.reference.primaryId, 'day-thon-vi-da');
        assert.equal(u23.intent, 'LITERARY_ANALYSIS');
        assert.equal(u23.route, 'Expert');
        assert.ok(u23.expressionAxis.surfaceTraits.includes('abbreviation'));
        assert.ok(u23.expressionAxis.surfaceTraits.includes('teencode'));
        assert.ok(u23.expressionAxis.surfaceTraits.includes('emoji-or-symbol'));
    });

    // 24. Nội dung dán từ nơi khác (HTML, URL, mã lỗi)
    const u24 = InputUnderstanding.analyze('<div class="post">Phân tích Truyện Kiều</div> https://example.com/post ERR_TIMEOUT');
    assert.equal(u24.expressionAxis.hasPastedArtifacts, true);
    assert.equal(u24.intent, 'LITERARY_ANALYSIS');
    assert.ok(u24.entities.works.some(w => w.name === 'Truyện Kiều'));

    // 25. Lỗi dấu và khoảng trắng bất thường ("phân tích bài thơ, tác_giả")
    const u25 = InputUnderstanding.analyze('phân tích bài thơ , tác_giả Truyện Kiều');
    assert.ok(u25.expressionAxis.surfaceTraits.includes('spacing-or-underscore-noise'));
    assert.ok(u25.adaptedText.includes('tac gia'));
    assert.equal(u25.intent, 'LITERARY_ANALYSIS');
});

test('Bộ 30 câu thử nghiệm thực tế (Nhóm A viết tắt, B Gen Z/slang, C lỗi & hội thoại nối tiếp)', async () => {
    await withMockStorage(async () => {
        seedTurn('Giới thiệu Truyện Kiều', ['tac-gia-nguyen-du', 'truyen-kieu']);

        // Nhóm A (Ca 1–10 với đúng 10 ý định dự kiến)
        const groupA = [
            ['ko hieu bai nay noi j', 'HELP_REQUEST', 'Dialogue'],
            ['bn ptich giup mik bai tho nay dc k', 'LITERARY_ANALYSIS', 'Expert'],
            ['tg truyen kieu la ai', 'FACTOID', 'Knowledge/RAG'],
            ['y nghia nhan de la j', 'CONTEXT_FOLLOWUP', 'Memory + RAG'],
            ['cho mik xin nd chinh', 'CONTEXT_FOLLOWUP', 'Memory + RAG'],
            ['bai nay noi ve j', 'CONTEXT_FOLLOWUP', 'Memory + RAG'],
            ['ptich ngh thuat bai tho', 'LITERARY_ANALYSIS', 'Expert'],
            ['tom tat tp ngan thui', 'TASK_EXECUTION', 'Knowledge/RAG'],
            ['k phai tp do', 'CORRECTION', 'Context update'],
            ['sua lai doan tren', 'CORRECTION', 'Context update']
        ];
        for (const [input, expIntent, expRoute] of groupA) {
            const u = InputUnderstanding.analyze(input);
            assert.equal(u.intent, expIntent, input);
            assert.equal(u.route, expRoute, input);
        }

        // Nhóm B (10 câu Gen Z, lóng, mỉa mai, emoji)
        const groupB = [
            ['đỉnh z, bài thơ Tây Tiến cuốn xỉu', 'CATALOG_SEARCH'],
            ['ảo ma thật sự, đọc chẳng hiểu gì luôn', 'HELP_REQUEST'],
            ['bài Tây Tiến chill ghê, ptich thử xem', 'LITERARY_ANALYSIS'],
            ['hay quá ha, đọc xong chẳng hiểu mô tê gì', 'HELP_REQUEST'],
            ['sao nhân vật này khổ dữ vậy?', 'CONTEXT_FOLLOWUP'],
            ['bài thơ Tây Tiến hay quá 😭 phân tích đi', 'LITERARY_ANALYSIS'],
            ['bn oi ptich giup mik bai tho nay vs 😭', 'LITERARY_ANALYSIS'],
            ['thôi bỏ đi, viết kiểu này căng quá', 'CORRECTION'],
            ['tác phẩm Truyện Kiều slay thực sự, ý nghĩa sâu sắc ghê', 'LITERARY_ANALYSIS'],
            ['tác phẩm Tây Tiến flex nội dung hay đỉnh nóc luôn', 'CATALOG_SEARCH']
        ];
        for (const [input, expIntent] of groupB) {
            const u = InputUnderstanding.analyze(input);
            assert.equal(u.intent, expIntent, input);
        }

        // Nhóm C (10 câu lỗi thực tế & hội thoại nối tiếp)
        const groupC = [
            ['nguyễn ru là ai', 'FACTOID'],
            ['ngueyn du viết truyen kieuu năm nào', 'FACTOID'],
            ['bài thơ Tây Tiến ni nói chi răng', 'FACTOID'],
            ['phân tích Chí Phèo, à không, Lão Hạc', 'LITERARY_ANALYSIS'],
            ['từng khổ nha', 'CONTEXT_FOLLOWUP'],
            ['<p>Phân tích https://example.com Truyện Kiều</p>', 'LITERARY_ANALYSIS'],
            ['phân_tích bài thơ , tác_giả Truyện Kiều', 'LITERARY_ANALYSIS'],
            ['phân tích đoạn cuối đi', 'CONTEXT_FOLLOWUP'],
            ['thể loại xử thi là gì', 'FACTOID'],
            ['k hiểu K là gì', 'AMBIGUOUS_QUERY']
        ];
        for (const [input, expIntent] of groupC) {
            const u = InputUnderstanding.analyze(input);
            assert.equal(u.intent, expIntent, input);
        }

        // Tích hợp SmartInputParser & MasterAI: sửa trong câu chọn Lão Hạc thay vì Chí Phèo
        const parsedInline = SmartInputParser.parse('phân tích Chí Phèo, à không, Lão Hạc');
        assert.equal(parsedInline.coreKeyword, 'lao hac');
        assert.equal(parsedInline.intent, 'analyze');

        // Ký hiệu mơ hồ "k là gì" đi qua MasterAI trả về Clarification (không bịa đáp án)
        const ambRes = await MasterAI.dispatch('k hiểu K là gì');
        assert.equal(ambRes.source, 'dialogue-clarification');
    });
});

test('Kiểm thử 2 trục độc lập: Nhiều cách viết khác nhau của cùng 1 ý định phải hội tụ về cùng trục ngữ nghĩa', () => {
    const surfaceVariants = [
        'Phân tích tác phẩm Truyện Kiều.',
        'phan tich tac pham truyen kieu',
        'ptich tp tk giup mik vs',
        'phân tích poem Truyện Kiều',
        'pHaN tIcH tRuyện kIỀu',
        '<span>phân tích truyen kieuu</span> 😭'
    ];
    for (const q of surfaceVariants) {
        const u = InputUnderstanding.analyze(q);
        assert.equal(u.semanticAxis.intent, 'LITERARY_ANALYSIS', q);
        assert.equal(u.semanticAxis.route, 'Expert', q);
        assert.equal(u.semanticAxis.agentTarget, 'analysis', q);
        assert.ok(u.semanticAxis.entities.some(e => e.name === 'Truyện Kiều'), q);
    }
});

test('Bảng chấm điểm 100 điểm cho Lớp hiểu ngôn ngữ & thích ứng đầu vào Mộc', () => {
    const breakdown = withMockStorage(() => {
        const scores = {
            intent: 0,       // 20đ
            recovery: 0,     // 15đ
            entity: 0,       // 15đ
            context: 0,      // 20đ
            ambiguity: 0,    // 10đ
            agentRouting: 0, // 10đ
            nonFab: 0        // 10đ
        };

        // 1. Nhận diện ý định (20%)
        const intentCases = [
            ['ko hieu bai nay noi j', 'HELP_REQUEST'],
            ['ptich ngh thuat bai tho Tây Tiến', 'LITERARY_ANALYSIS'],
            ['tg truyen kieu la ai', 'FACTOID'],
            ['tom tat tp Tây Tiến ngan thui', 'TASK_EXECUTION'],
            ['hay quá ha, đọc chẳng hiểu gì', 'HELP_REQUEST'],
            ['k phai tp do', 'CORRECTION']
        ];
        if (intentCases.every(([q, exp]) => InputUnderstanding.analyze(q).intent === exp)) {
            scores.intent = 20;
        }

        // 2. Khôi phục câu có lỗi (15%)
        const r1 = InputUnderstanding.analyze('ngueyn du viết truyen kieuu năm nào');
        const r2 = InputUnderstanding.analyze('nguyễn ru là ai');
        const r3 = InputUnderstanding.analyze('tác giã văn họk và nghệ thuât');
        const r4 = InputUnderstanding.analyze('bài thơ Tây Tiến đẹpppp saoooo?');
        if (
            r1.adaptedText.includes('nguyen du')
            && r1.adaptedText.includes('truyen kieu')
            && r2.adaptedText.includes('nguyen du')
            && r3.adaptedText.includes('tac gia van hoc va nghe thuat')
            && r4.adaptedText.includes('dep sao')
        ) {
            scores.recovery = 15;
        }

        // 3. Nhận diện thực thể (15%)
        const e1 = InputUnderstanding.analyze('phân tích Chí Phèo, à không, Lão Hạc');
        const e2 = InputUnderstanding.analyze('<p>ptich tk https://x.vn</p> 😭');
        if (
            e1.entities.works.length === 1
            && e1.entities.works[0].name === 'Lão Hạc'
            && e2.entities.works.some(w => w.name === 'Truyện Kiều')
        ) {
            scores.entity = 15;
        }

        // 4. Hiểu ngữ cảnh hội thoại (20%)
        seedTurn('Phân tích bài thơ Tây Tiến', ['tay-tien', 'tac-gia-quang-dung']);
        const c1 = InputUnderstanding.analyze('từng khổ nha');
        const c2 = InputUnderstanding.analyze('phân tích đoạn cuối đi');
        const c3 = InputUnderstanding.analyze('còn tác giả?');
        if (
            c1.contextReconstruction.wasReconstructed
            && c1.reference.primaryId === 'tay-tien'
            && c2.reference.primaryId === 'tay-tien'
            && c3.reference.resolved === true
        ) {
            scores.context = 20;
        }

        // 5. Phân biệt câu mơ hồ (10%)
        seedTurn('So sánh Truyện Kiều và Chí Phèo', ['truyen-kieu', 'chi-pheo']);
        const a1 = InputUnderstanding.analyze('k hiểu K là gì');
        const a2 = InputUnderstanding.analyze('bài này nói về gì?');
        if (a1.ambiguity.detected && a1.route === 'Clarification' && a2.ambiguity.detected && a2.route === 'Clarification') {
            scores.ambiguity = 10;
        }

        // 6. Chọn đúng Agent/chức năng (10%)
        const g1 = InputUnderstanding.analyze('ptich bai tho Tây Tiến');
        const g2 = InputUnderstanding.analyze('Kiểm tra niêm luật của bài thất ngôn bát cú.');
        const g3 = InputUnderstanding.analyze('So sánh thơ Xuân Diệu và Huy Cận.');
        if (
            g1.agentTarget === 'analysis'
            && g2.agentTarget === 'poetics'
            && g3.agentTarget === 'comparison'
        ) {
            scores.agentRouting = 10;
        }

        // 7. Không tự bịa nội dung (10%)
        if (
            a1.confidence.score < 0.65
            && RagEngine.isQuestion('k hiểu K là gì') === false
            && RagEngine.isQuestion('hay quá ha, đọc chẳng hiểu gì') === false
        ) {
            scores.nonFab = 10;
        }

        const total = Object.values(scores).reduce((sum, v) => sum + v, 0);
        return { ...scores, total };
    });

    assert.equal(breakdown.total, 100, JSON.stringify(breakdown));
});


test('AbbreviationDictionary respects Unicode token boundaries and punctuation', () => {
    const result = AbbreviationDictionary.expand('khác, không; kh, ko?');
    assert.equal(result.text, 'khác, không; khong, khong?');
    assert.deepEqual(
        result.detected
            .filter(({ abbr }) => ['ko', 'kh'].includes(abbr))
            .map(({ abbr }) => abbr),
        ['ko', 'kh']
    );

    const decomposed = 'kha\u0301c';
    assert.equal(
        AbbreviationDictionary.expand(decomposed + ', ko.').text,
        decomposed + ', khong.'
    );

    // Punctuation-adjacent non-literary cues must protect "tk" from being
    // expanded as the literary abbreviation for "Truyện Kiều".
    assert.equal(
        AbbreviationDictionary.expand('tk tai khoan, dang nhap').text,
        'tk tai khoan, dang nhap'
    );
});

test('stripHtml is the shared canonical plain-text cleaner', () => {
    assert.equal(stripHtml('<script>bad()</script><style>.x{}</style><p>A &amp; B&nbsp; C</p>'), 'A & B C');
    assert.equal(stripHtml('<p>abcdef</p>', 3), 'abc');
    assert.equal(stripHtml(null), '');
});

test('Native Mộc LanguageEngine recognizes the shared literary n-gram dictionary', () => {
    const result = LanguageEngine.understand('phân tích ước lệ tượng trưng và tả cảnh ngụ tình');
    assert.ok(result.compounds.includes('uoc le tuong trung'));
    assert.ok(result.compounds.includes('ta canh ngu tinh'));
});

test('DialectRecognition preserves ordinary Vietnamese and English words that collide after accent stripping', () => {
    const cases = [
        ['chu de', 'chủ đề'],
        ['rua mat', 'rửa mặt'],
        ['te buot', 'tê buốt'],
        ['hi moc', 'hi Mộc'],
        ['rang ca phe', 'rang cà phê']
    ];
    for (const [normalized, raw] of cases) {
        const result = DialectRecognition.recognize(normalized, raw);
        assert.equal(result.text, normalized, raw);
    }
});

test('DialectRecognition still maps dialect forms when their context is explicit', () => {
    assert.equal(DialectRecognition.recognize('noi chi rang', 'nói chi răng?').text, 'noi gi sao');
    assert.equal(DialectRecognition.recognize('bua ni', 'bữa ni').text, 'hom nay');
    assert.equal(DialectRecognition.recognize('mo te', 'mô tê').text, 'dau kia');
    assert.equal(DialectRecognition.recognize('chu di', 'chừ đi').text, 'bay gio di');
    assert.equal(DialectRecognition.recognize('dep hi', 'đẹp hỉ').text, 'dep nhi');
});

test('LanguageAdaptation preserves mathematical operators and single-letter variables', () => {
    const raw = 'v = s/t; r = 5; tk = 2';
    const result = LanguageAdaptation.adapt(raw);
    assert.equal(result.rawMeta.hasEquationContext, true);
    assert.equal(result.adaptedText, raw);
    assert.ok(result.surfaceTraits.includes('technical-expression-preserved'));
});


test('Input Integrity Guard giữ nguyên tiếng Việt có dấu và phát hiện dữ liệu bị thay đổi', () => {
    const input = 'Trăng trong Truyện Kiều?';
    const adapted = LanguageAdaptation.adapt(input);
    assert.equal(adapted.inputEnvelope.raw, input);
    assert.equal(adapted.preservedText, input);
    assert.equal(adapted.inputEnvelope.preservedText, input);
    assert.equal(adapted.inputEnvelope.analysisText, adapted.adaptedText);
    assert.equal(Object.isFrozen(adapted.inputEnvelope), true);
    assert.equal(InputIntegrityGuard.validate(adapted.inputEnvelope, input).valid, true);
    assert.equal(InputIntegrityGuard.validate(adapted.inputEnvelope, 'Trang trong Truyện Kiều?').code, 'INPUT_MUTATION_DETECTED');
});

test('Input Understanding và SmartInputParser mang theo input gốc bất biến', () => {
    const input = 'Trăng trong Truyện Kiều?';
    const understood = InputUnderstanding.analyze(input);
    const parsed = SmartInputParser.parse(input);
    assert.equal(understood.inputEnvelope.raw, input);
    assert.equal(understood.preservedText, input);
    assert.equal(parsed.inputEnvelope.raw, input);
    assert.equal(parsed.preservedText, input);
});
