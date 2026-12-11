import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyMocEntityFacts } from '../js/ai/moc-master.js';

const chiPheo = {
    id: 'chi-pheo',
    title: 'Chí Phèo',
    author: 'Nam Cao',
    authorId: 'tac-gia-nam-cao',
    the_loai: ['Truyện ngắn']
};

test('Q105 rejects Nguyễn Công Trứ when the work record identifies Nam Cao', () => {
    const result = verifyMocEntityFacts(
        'Tác phẩm Chí Phèo do ai sáng tác?',
        'Tác giả của Chí Phèo là Nguyễn Công Trứ.',
        chiPheo,
        [
            { id: 'chi-pheo', group: 'tinh-hoa' },
            { id: 'tac-gia-nguyen-cong-tru', group: 'ky-tai' }
        ]
    );
    assert.equal(result.ok, false);
    assert.ok(result.issues.includes('AUTHOR_FACT_MISMATCH'));
    assert.ok(result.issues.includes('AUTHOR_EVIDENCE_CONFLICT'));
});

test('Q105 accepts the catalog author when evidence is consistent', () => {
    const result = verifyMocEntityFacts(
        'Tác phẩm Chí Phèo do ai sáng tác?',
        'Tác giả của Chí Phèo là Nam Cao.',
        chiPheo,
        [{ id: 'chi-pheo', group: 'tinh-hoa' }]
    );
    assert.equal(result.ok, true);
    assert.deepEqual(result.issues, []);
});

test('Q104 rejects a genre that conflicts with the work record', () => {
    const wrong = verifyMocEntityFacts(
        'Xác định thể loại của tác phẩm Chí Phèo.',
        'Chí Phèo thuộc thể loại truyện thơ Nôm.',
        chiPheo,
        [{ id: 'chi-pheo', group: 'tinh-hoa' }]
    );
    assert.equal(wrong.ok, false);
    assert.ok(wrong.issues.includes('GENRE_FACT_MISMATCH'));

    const correct = verifyMocEntityFacts(
        'Xác định thể loại của tác phẩm Chí Phèo.',
        'Chí Phèo là truyện ngắn.',
        chiPheo,
        [{ id: 'chi-pheo', group: 'tinh-hoa' }]
    );
    assert.equal(correct.ok, true);
});

test('analysis questions do not trigger author or genre fact checks', () => {
    const result = verifyMocEntityFacts(
        'Phân tích giá trị nội dung và nghệ thuật của Chí Phèo.',
        'Tác phẩm thể hiện bi kịch bị cự tuyệt quyền làm người.',
        chiPheo,
        [{ id: 'chi-pheo', group: 'tinh-hoa' }]
    );
    assert.equal(result.applicable, false);
    assert.equal(result.ok, true);
});
