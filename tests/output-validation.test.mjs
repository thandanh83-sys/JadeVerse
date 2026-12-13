import test from 'node:test';
import assert from 'node:assert/strict';

import { OutputAI } from '../js/ai/output-ai.js';
import { InsightValidator } from '../js/ai/validators/insight-validator.js';

const REJECTION_MESSAGE = 'Mộc chưa thể hiển thị nội dung vừa tạo vì cách diễn đạt chưa đáp ứng nguyên tắc tôn trọng và không phán xét.';

test('OutputAI accepts a neutral, contemplative answer', () => {
test('OutputAI renders Mộc no-answer fallback without internal routing or decorative boilerplate', () => {
    const container = {
        innerHTML: '',
        querySelector: () => null,
        querySelectorAll: () => []
    };
    const input = 'đã viết nhưng tác phẩm nào';
    OutputAI.render(container, {
        answer: `Mộc hiện tại chưa thể trả lời “${input}”.`,
        source: 'moc-answer-unavailable',
        meta: []
    }, input);
    assert.match(container.innerHTML, /Mộc hiện tại chưa thể trả lời/);
    assert.doesNotMatch(container.innerHTML, /Tri thức làm nên sự uyên bác|Mời Bạn chiêm nghiệm|da viet nhung tac pham nao/);
});

    const answer = 'Ta tự hỏi, hình ảnh mùa xuân đang mở ra điều gì trong câu thơ?';
    const result = OutputAI.validateAnswerForDisplay(answer);

    assert.equal(result.valid, true);
    assert.equal(result.answer, answer);
    assert.deepEqual(result.failures, []);
});

test('OutputAI blocks judgmental language instead of expecting nonexistent cleanedText', () => {
    const result = OutputAI.validateAnswerForDisplay('Bài thơ này dở và vô nghĩa.');

    assert.equal(result.valid, false);
    assert.equal(result.answer, REJECTION_MESSAGE);
    assert.ok(result.failures.some(failure => failure.criterion === 'tone'));
});

test('OutputAI blocks unsupported empty praise', () => {
    const result = OutputAI.validateAnswerForDisplay('Tác phẩm này rất hay.');

    assert.equal(result.valid, false);
    assert.equal(result.answer, REJECTION_MESSAGE);
    assert.ok(result.failures.some(failure => failure.criterion === 'specificity'));
});

test('OutputAI does not treat every quoted phrase as evidence without a source text', () => {
    const answer = 'Ta tự hỏi: "Ta sẽ bắt đầu từ đâu?"';
    const result = OutputAI.validateAnswerForDisplay(answer);

    assert.equal(result.valid, true);
    assert.equal(result.answer, answer);
});

test('render validates commentary fallback before inserting it into the page', () => {
    const container = {
        innerHTML: '',
        querySelector: () => null
    };

    OutputAI.render(container, {
        answer: ' ',
        commentary: 'Nhận xét này thật tầm thường.'
    }, 'Hãy nhận xét');

    assert.ok(container.innerHTML.includes(REJECTION_MESSAGE));
    assert.ok(!container.innerHTML.includes('tầm thường'));
});

test('OutputAI verifies quoted evidence when the orchestrator supplies source text', () => {
    const answer = 'Ta tự hỏi: "Dòng sông lặng lẽ trôi qua miền ký ức."';
    const source = 'Dòng sông lặng lẽ trôi qua miền ký ức.\nMột câu khác trong văn bản.';
    const valid = OutputAI.validateAnswerForDisplay(answer, source);
    const invalid = OutputAI.validateAnswerForDisplay(answer, 'Văn bản nguồn không chứa câu được trích.');

    assert.equal(valid.valid, true);
    assert.equal(valid.answer, answer);
    assert.equal(invalid.valid, false);
    assert.ok(invalid.failures.some(failure => failure.criterion === 'evidence'));
});

test('InsightValidator checks every quoted passage, not only the first one', () => {
    const result = InsightValidator.validateEvidence(
        { content: 'Trích dẫn thứ nhất: "câu có trong nguồn". Trích dẫn thứ hai: “câu bị bịa thêm”.' },
        'Đây là câu có trong nguồn và một văn bản khác.'
    );
    assert.equal(result.valid, false);
    assert.match(result.reason, /câu bị bịa thêm/);
});

test('OutputAI rejects a multi-quote answer when any quoted passage is unsupported', () => {
    const result = OutputAI.validateAnswerForDisplay(
        'Ta tự hỏi: "Truyện Kiều" có câu "một câu không tồn tại trong nguồn".',
        'Truyện Kiều là tác phẩm được lưu trong hồ sơ.'
    );
    assert.equal(result.valid, false);
    assert.ok(result.failures.some(failure => failure.criterion === 'evidence'));
});


test('OutputAI labels disputed authorship in related-record metadata', () => {
    const label = OutputAI._resolveMetaSubText({
        author: 'Khuyết danh',
        authorshipStatus: 'disputed',
        attributionNote: 'Nên ghi tác giả là Khuyết danh; Lý Thường Kiệt chỉ là truyền thống quy thuộc.'
    });
    assert.match(label, /Tác quyền còn tranh luận/);
    assert.match(label, /Khuyết danh/);
    assert.match(label, /Lý Thường Kiệt/);
    assert.doesNotMatch(label, /^Tác giả:/);
});

test('OutputAI renders structured Markdown paragraphs and lists in the answer surface', () => {
    const container = {
        innerHTML: '',
        querySelector: () => null
    };

    OutputAI.render(container, {
        answer: 'Mở đầu.\n\n## Giá trị nội dung\n1. **Hiện thực:** Phản ánh xã hội.\n2. **Nhân đạo:** Cảm thông con người.'
    }, 'Phân tích tác phẩm');

    assert.match(container.innerHTML, /<p>Mở đầu\.<\/p>/);
    assert.match(container.innerHTML, /<h2>Giá trị nội dung<\/h2>/);
    assert.match(container.innerHTML, /<ol>[\s\S]*<strong>Hiện thực:<\/strong>/);
    assert.doesNotMatch(container.innerHTML, /&amp;lt;|&lt;br&gt;/i);
});


test('OutputAI labels a bare author-name answer and no longer renders the Tiểu dẫn card', () => {
    const container = {
        innerHTML: '',
        querySelector: () => null,
        querySelectorAll: () => []
    };

    OutputAI.render(container, {
        answer: 'Nguyễn Du.',
        detail: 'Bản ghi: "Truyện Kiều"',
        source: 'local-data',
        meta: [{
            id: 'truyen-kieu',
            title: 'Truyện Kiều',
            author: 'Nguyễn Du',
            authorId: 'tac-gia-nguyen-du'
        }]
    }, 'Ai viết Truyện Kiều?');

    assert.match(container.innerHTML, /Tác giả Nguyễn Du\./);
    assert.doesNotMatch(container.innerHTML, /Tiểu dẫn|ask-detail-box|Bản ghi:/);
});


test('OutputAI keeps verification warnings inline and does not render a Tiểu dẫn card', () => {
    const container = {
        innerHTML: '',
        querySelector: () => null,
        querySelectorAll: () => []
    };

    OutputAI.render(container, {
        answer: 'Thể loại Truyện thơ Nôm được ghi nhận trong danh mục.',
        detail: 'Nguồn đã được liệt kê nhưng chưa được rà soát.',
        source: 'knowledge',
        meta: []
    }, 'Truyện thơ Nôm là gì?');

    assert.match(container.innerHTML, /Lưu ý kiểm chứng:/);
    assert.match(container.innerHTML, /Nguồn đã được liệt kê nhưng chưa được rà soát/);
    assert.doesNotMatch(container.innerHTML, /Tiểu dẫn|ask-detail-label|ask-detail-content/);
});
