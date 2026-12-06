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
    const result = new NativeMocCore().answer('So sánh các tác phẩm', [
        { id: 'work-a', title: 'Tác phẩm A', type: 'tinh-hoa', data: { desc: 'Mô tả A.' } },
        { id: 'work-b', title: 'Tác phẩm B', type: 'tinh-hoa', data: { desc: 'Mô tả B.' } },
        { id: 'work-a', title: 'Bản trùng', type: 'tinh-hoa', data: { desc: 'Không dùng.' } }
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.match(result.answer, /Tác phẩm A \[work-a\]/);
    assert.match(result.answer, /Tác phẩm B \[work-b\]/);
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
