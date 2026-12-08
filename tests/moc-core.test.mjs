import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeMocCore, MOC_CORE_VERSION, VerificationEngine } from '../js/runtime/moc-core.js';

test('Native Mộc tổng hợp dữ kiện, giữ trạng thái tác giả và dẫn đúng ID', () => {
    const result = new NativeMocCore().answer('Nội dung tác phẩm này là gì?', [{
        id: 'work-sample-01', title: 'Tác phẩm thử nghiệm', type: 'tinh-hoa',
        content: 'Nội dung chi tiết đã lưu.',
        data: {
            title: 'Tác phẩm thử nghiệm', author: 'Tác giả mẫu',
            desc: 'Đây là mô tả đã có trong bản ghi.',
            the_loai: ['Truyện ngắn'], authorshipStatus: 'unverified'
        }
    }]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.equal(result.engine, MOC_CORE_VERSION);
    assert.match(result.answer, /Tác phẩm thử nghiệm \[work-sample-01\]/);
    assert.match(result.answer, /chưa được xác minh/);
    assert.match(result.answer, /Đây là mô tả đã có trong bản ghi/);
    assert.deepEqual(result.evidenceIds, ['work-sample-01']);
    assert.equal(result.meta[0]._group, 'tinh-hoa');
});

test('Native Mộc loại bản ghi trùng và không tự tạo ID nguồn', () => {
    const result = new NativeMocCore().answer('So sánh Bài Thơ Mùa Xuân và Dòng Sông Quê', [
        { id: 'work-a', title: 'Bài Thơ Mùa Xuân', type: 'tinh-hoa', data: { desc: 'Mô tả A.' } },
        { id: 'work-b', title: 'Dòng Sông Quê', type: 'tinh-hoa', data: { desc: 'Mô tả B.' } },
        { id: 'work-a', title: 'Bản trùng', type: 'tinh-hoa', data: { desc: 'Không dùng.' } }
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.match(result.answer, /Bài Thơ Mùa Xuân \[work-a\]/);
    assert.match(result.answer, /Dòng Sông Quê \[work-b\]/);
    assert.equal(result.meta.length, 2);
    assert.deepEqual(new Set(result.evidenceIds), new Set(['work-a', 'work-b']));
});

test('Native Mộc từ chối khi thiếu bằng chứng hợp lệ', () => {
    const result = new NativeMocCore().answer('Câu hỏi không có dữ liệu', [null, {}, { id: '', title: 'Thiếu ID' }]);
    assert.equal(result.answer, '');
    assert.equal(result.source, 'moc-native-empty');
    assert.deepEqual(result.meta, []);
});

test('Native Mộc làm sạch HTML và chỉ chấp nhận citation ID trong bằng chứng', () => {
    const result = new NativeMocCore().answer('Nội dung tác phẩm', [{
        id: 'work-html', title: 'Tác phẩm HTML', type: 'tinh-hoa',
        data: { desc: '<p>Nội dung có căn cứ.</p><script>alert(1)</script>' }
    }]);
    assert.match(result.answer, /Nội dung có căn cứ/);
    assert.doesNotMatch(result.answer, /script|alert\(1\)/i);
    assert.equal(VerificationEngine.verify('Dữ kiện [known].', [{ id: 'known' }]).ok, true);
    assert.equal(VerificationEngine.verify('Dữ kiện [unknown].', [{ id: 'known' }]).ok, false);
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
    assert.match(result.evidenceText, /Truyền thống gắn bài thơ với Lý Thường Kiệt/);
});

test('Native Mộc never infers a shared author from anonymous, co-authored or legacy records', () => {
    const core = new NativeMocCore();
    const result = core.answer('So sánh Tác phẩm A và Tác phẩm B', [
        {
            id: 'work-anonymous-a',
            title: 'Tác phẩm A',
            type: 'tinh-hoa',
            data: { author: 'Tác giả chung', authorshipStatus: 'anonymous', desc: 'Bản ghi vô danh.' }
        },
        {
            id: 'work-coauthored-b',
            title: 'Tác phẩm B',
            type: 'tinh-hoa',
            data: { author: 'Tác giả chung', authors: ['Tác giả chung', 'Đồng tác giả'], authorshipStatus: 'co-authored', desc: 'Bản ghi đồng tác giả.' }
        }
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.doesNotMatch(result.answer, /Cùng tên tác giả được ghi trong hồ sơ: Tác giả chung/);

    const legacyResult = core.answer('So sánh Tác phẩm C và Tác phẩm D', [
        { id: 'work-legacy-c', title: 'Tác phẩm C', type: 'tinh-hoa', data: { author: 'Tác giả cũ', desc: 'Hồ sơ cũ C.' } },
        { id: 'work-legacy-d', title: 'Tác phẩm D', type: 'tinh-hoa', data: { author: 'Tác giả cũ', desc: 'Hồ sơ cũ D.' } }
    ]);
    assert.equal(legacyResult.source, 'moc-native-grounded');
    assert.doesNotMatch(legacyResult.answer, /Cùng tên tác giả được ghi trong hồ sơ: Tác giả cũ/);
    assert.match(legacyResult.answer, /trạng thái xác minh quy thuộc chưa được ghi rõ/i);
});
