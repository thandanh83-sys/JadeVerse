import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeMocCore, MOC_CORE_VERSION, VerificationEngine, ReasoningEngine } from '../js/runtime/moc-core.js';

test('Native Mộc tổng hợp dữ kiện, giữ trạng thái tác giả và dẫn đúng ID', () => {
    const result = new NativeMocCore().answer('Nội dung tác phẩm này là gì?', [{
        id: 'work-sample-01', title: 'Tác phẩm thử nghiệm', type: 'tinh-hoa',
        content: 'Nội dung chi tiết đã lưu.',
        data: {
            title: 'Tác phẩm thử nghiệm', author: 'Tác giả mẫu',
            desc: 'Đây là mô tả đã có trong bản ghi.',
            rightsStatus: 'public_domain',
            the_loai: ['Truyện ngắn'], authorshipStatus: 'unverified'
        }
    }]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.equal(result.engine, MOC_CORE_VERSION);
    assert.ok(result.meta.some(record => record.id === 'work-sample-01'));
    assert.match(result.answer, /chưa xác minh/);
    assert.match(result.answer, /Đây là mô tả đã có trong bản ghi/);
    assert.deepEqual(result.evidenceIds, ['work-sample-01']);
    assert.equal(result.meta[0]._group, 'tinh-hoa');
});

test('Native Mộc loại bản ghi trùng và không tự tạo ID nguồn', () => {
    const result = new NativeMocCore().answer('So sánh Bài Thơ Mùa Xuân và Dòng Sông Quê', [
        { id: 'work-a', title: 'Bài Thơ Mùa Xuân', type: 'tinh-hoa', data: { desc: 'Mô tả A.', rightsStatus: 'public_domain' } },
        { id: 'work-b', title: 'Dòng Sông Quê', type: 'tinh-hoa', data: { desc: 'Mô tả B.', rightsStatus: 'public_domain' } },
        { id: 'work-a', title: 'Bản trùng', type: 'tinh-hoa', data: { desc: 'Không dùng.' } }
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.ok(result.meta.some(record => record.id === 'work-a'));
    assert.ok(result.meta.some(record => record.id === 'work-b'));
    assert.equal(result.meta.length, 2);
    assert.deepEqual(new Set(result.evidenceIds), new Set(['work-a', 'work-b']));
});

test('Native Mộc từ chối khi thiếu bằng chứng hợp lệ', () => {
    const result = new NativeMocCore().answer('Câu hỏi không có dữ liệu', [null, {}, { id: '', title: 'Thiếu ID' }]);
    assert.equal(result.answer, '');
    assert.equal(result.source, 'moc-native-empty');
    assert.deepEqual(result.meta, []);
});

test('Native Mộc làm sạch HTML và xác minh nhan đề có trong bằng chứng', () => {
    const result = new NativeMocCore().answer('Nội dung tác phẩm', [{
        id: 'work-html', title: 'Tác phẩm HTML', type: 'tinh-hoa',
        data: { desc: '<p>Nội dung có căn cứ.</p><script>alert(1)</script>', rightsStatus: 'public_domain' }
    }]);
    assert.match(result.answer, /Nội dung có căn cứ/);
    assert.doesNotMatch(result.answer, /script|alert\(1\)/i);
    assert.ok(result.meta.some(record => record.id === 'work-html'));
    assert.deepEqual(result.evidenceIds, ['work-html']);
    assert.equal(VerificationEngine.verify('Tác phẩm HTML [known].', [{ id: 'known', title: 'Tác phẩm HTML' }]).ok, true);
    assert.equal(VerificationEngine.verify('Tác phẩm khác [unknown].', [{ id: 'known', title: 'Tác phẩm HTML' }]).ok, false);
});


test('Native Mộc tự thích ứng đầu vào thiếu dấu và lưu dấu vết hiểu ngôn ngữ', () => {
    const result = new NativeMocCore().answer('tom tat truyen kieu', [{
        id: 'truyen-kieu', title: 'Truyện Kiều', type: 'tinh-hoa',
        content: 'Truyện Kiều là tác phẩm thơ Nôm.',
        data: { desc: 'Tác phẩm gồm 3.254 câu thơ lục bát.' }
    }]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.equal(result.inputUnderstanding.raw, 'tom tat truyen kieu');
    assert.equal(result.inputUnderstanding.intent, 'TASK_EXECUTION');
    assert.ok(result.inputUnderstanding.confidence.score > 0);
});

test('Native Mộc yêu cầu làm rõ khi đại từ không có đối tượng tham chiếu', () => {
    const result = new NativeMocCore().answer('ý nghĩa của tác phẩm này là gì?', []);
    assert.equal(result.source, 'moc-input-clarification');
    assert.match(result.answer, /chưa xác định được đối tượng/i);
    assert.deepEqual(result.evidenceIds, []);
});

test('Native Mộc chặn yêu cầu ngoài phạm vi trước khi suy luận văn học', () => {
    const result = new NativeMocCore().answer('Giải phương trình bậc hai', []);
    assert.equal(result.source, 'moc-input-out-of-domain');
    assert.match(result.answer, /ngoài phạm vi/i);
});


test('Native Mộc labels disputed authorship and never infers a shared author from partial evidence', () => {
    const records = [
        {
            id: 'work-disputed-a',
            title: 'Nam Quốc Sơn Hà',
            type: 'tinh-hoa',
            data: {
                author: 'Khuyết danh',
                authorshipStatus: 'disputed',
                traditionalAttribution: 'Truyền thống gắn bài thơ với Lý Thường Kiệt.',
                attributionNote: 'Nên ghi tác giả là Khuyết danh; không khẳng định Lý Thường Kiệt là tác giả.'
            }
        },
        {
            id: 'work-verified-b',
            title: 'Dòng Sông Quê',
            type: 'tinh-hoa',
            data: { author: 'Lý Thường Kiệt', authorshipStatus: 'verified' }
        }
    ];
    const result = new NativeMocCore().answer('So sánh Nam Quốc Sơn Hà và Dòng Sông Quê', records);
    assert.equal(result.source, 'moc-native-grounded');
    assert.match(result.answer, /tác quyền của bản ghi còn tranh luận/i);
    assert.match(result.answer, /Khuyết danh/);
    assert.match(result.answer, /không khẳng định Lý Thường Kiệt là tác giả/i);
    assert.doesNotMatch(result.answer, /Cùng tên tác giả được ghi trong hồ sơ: Lý Thường Kiệt/);
    assert.match(result.meta[0].traditionalAttribution, /Truyền thống gắn bài thơ với Lý Thường Kiệt/);
});

test('Native Mộc never infers a shared author from anonymous, co-authored or legacy records', () => {
    const understanding = { normalized: 'so sanh', intent: 'comparison', facet: 'comparative' };
    const evaluate = records => ReasoningEngine.evaluate(understanding, records).relations.sameAuthor;
    const anonymousAndCoAuthored = [
        { id: 'a', author: 'Tác giả chung', authorshipStatus: 'anonymous', authorshipStatusPresent: true, era: 'Thế kỷ XIX', genres: [] },
        { id: 'b', author: 'Tác giả chung', authorshipStatus: 'co-authored', authorshipStatusPresent: true, era: 'Thế kỷ XIX', genres: [] }
    ];
    const legacy = [
        { id: 'c', author: 'Tác giả cũ', authorshipStatusPresent: false, era: 'Thế kỷ XIX', genres: [] },
        { id: 'd', author: 'Tác giả cũ', authorshipStatusPresent: false, era: 'Thế kỷ XIX', genres: [] }
    ];
    const verified = [
        { id: 'e', author: 'Tác giả xác minh', authorshipStatus: 'verified', authorshipStatusPresent: true, era: 'Thế kỷ XIX', genres: [] },
        { id: 'f', author: 'Tác giả xác minh', authorshipStatus: 'verified', authorshipStatusPresent: true, era: 'Thế kỷ XIX', genres: [] }
    ];

    assert.equal(evaluate(anonymousAndCoAuthored), false);
    assert.equal(evaluate(legacy), false);
    assert.equal(evaluate(verified), true);
});

test('Native Mộc does not infer same-author relation from bibliographically unverified evidence', () => {
    const understanding = { normalized: 'so sanh', intent: 'comparison', facet: 'comparative' };
    const pendingBibliography = [
        {
            id: 'work-pending-a',
            author: 'Tác giả đã xác minh',
            authorshipStatus: 'verified',
            authorshipStatusPresent: true,
            verificationStatus: 'needs-source',
            era: 'Thế kỷ XIX',
            genres: []
        },
        {
            id: 'work-pending-b',
            author: 'Tác giả đã xác minh',
            authorshipStatus: 'verified',
            authorshipStatusPresent: true,
            verificationStatus: 'source-listed-unreviewed',
            era: 'Thế kỷ XIX',
            genres: []
        }
    ];
    const legacyBibliography = [
        {
            id: 'work-legacy-a',
            author: 'Tác giả hồ sơ cũ',
            authorshipStatus: 'verified',
            authorshipStatusPresent: true,

            era: 'Thế kỷ XIX',
            genres: []
        },
        {
            id: 'work-legacy-b',
            author: 'Tác giả hồ sơ cũ',
            authorshipStatus: 'verified',
            authorshipStatusPresent: true,

            era: 'Thế kỷ XIX',
            genres: []
        }
    ];

    assert.equal(ReasoningEngine.evaluate(understanding, pendingBibliography).relations.sameAuthor, false);
    assert.equal(ReasoningEngine.evaluate(understanding, legacyBibliography).relations.sameAuthor, true);
});
