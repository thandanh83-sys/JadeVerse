import test from 'node:test';
import assert from 'node:assert/strict';
import {
    decodeAnswerEntities,
    normalizeAnswerText,
    formatAnswerHtml
} from '../js/ai/answer-format.js';

test('decodes one and two HTML entity layers without leaving encoded presentation tags', () => {
    assert.equal(decodeAnswerEntities('&lt;b&gt;đậm&lt;/b&gt;'), '<b>đậm</b>');
    assert.equal(decodeAnswerEntities('&amp;lt;b&amp;gt;đậm&amp;lt;/b&amp;gt;'), '<b>đậm</b>');
});

test('normalizes legacy br and paragraph tags into semantic paragraph breaks', () => {
    const result = normalizeAnswerText('Mở đầu.&lt;br&gt;&lt;br&gt;&lt;b&gt;Giá trị:&lt;/b&gt; Nội dung.');
    assert.equal(result, 'Mở đầu.\n\n**Giá trị:** Nội dung.');
});

test('normalizes double periods without collapsing ellipses', () => {
    assert.equal(normalizeAnswerText('Tác giả Nguyễn Du..'), 'Tác giả Nguyễn Du.');
    assert.equal(normalizeAnswerText('Ta chờ...'), 'Ta chờ...');
});

test('separates a record heading and a note from the main answer', () => {
    const result = normalizeAnswerText('Bản ghi "Truyện Kiều": Nội dung chính.\nGhi chú: Dữ liệu tổng hợp.');
    assert.equal(result, 'Bản ghi "Truyện Kiều":\nNội dung chính.\n\n---\n\nGhi chú: Dữ liệu tổng hợp.');
});

test('formats Markdown paragraphs, headings and lists as semantic HTML', () => {
    const html = formatAnswerHtml(
        '## Giá trị nội dung\n\n1. **Hiện thực:** Phản ánh xã hội.\n2. **Nhân đạo:** Cảm thông con người.\n\n- Ngôn ngữ tinh tế.\n- Tả cảnh ngụ tình.'
    );
    assert.match(html, /<h2>Giá trị nội dung<\/h2>/);
    assert.match(html, /<ol>[\s\S]*<li><strong>Hiện thực:<\/strong>/);
    assert.match(html, /<ul>[\s\S]*<li>Ngôn ngữ tinh tế\.<\/li>/);
});

test('renders encoded script markup as text, never as an executable element', () => {
    const html = formatAnswerHtml('&amp;lt;script&amp;gt;alert(1)&amp;lt;/script&amp;gt;');
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /<script>/i);
});

test('does not change author facts or internal verification wording', () => {
    assert.equal(formatAnswerHtml('Tác giả Nguyễn Du.'), '<p>Tác giả Nguyễn Du.</p>');
});

test('keeps nested ordered lists at a distinct level', () => {
    const html = formatAnswerHtml('1. Mục chính\n  1. Ý phụ thứ nhất\n  2. Ý phụ thứ hai\n2. Mục chính tiếp theo');
    assert.match(html, /<ol>[\s\S]*<li>Mục chính<ol>[\s\S]*<li>Ý phụ thứ nhất<\/li>[\s\S]*<li>Ý phụ thứ hai<\/li><\/ol><\/li>[\s\S]*<li>Mục chính tiếp theo<\/li><\/ol>/);
});

test('formats legacy HTML bold and line breaks without exposing entity strings', () => {
    const html = formatAnswerHtml('Mở đầu.&amp;lt;br&amp;gt;&amp;lt;br&amp;gt;&amp;lt;b&amp;gt;Giá trị:&amp;lt;/b&amp;gt; Nội dung.');
    assert.match(html, /<p>Mở đầu\.<\/p>/);
    assert.match(html, /<p><strong>Giá trị:<\/strong> Nội dung\.<\/p>/);
    assert.doesNotMatch(html, /&amp;lt;|&lt;br/i);
});

test('preserves ordered HTML list numbering during legacy markup conversion', () => {
    const html = formatAnswerHtml('&lt;ol&gt;&lt;li&gt;Ý thứ nhất&lt;/li&gt;&lt;li&gt;Ý thứ hai&lt;/li&gt;&lt;/ol&gt;');
    assert.match(html, /<ol>[\s\S]*<li>Ý thứ nhất<\/li><li>Ý thứ hai<\/li><\/ol>/);
});


test('splits compact inline numbered sections into a nested list', () => {
    const normalized = normalizeAnswerText('1. Năng lực phân tích: 1. Giá trị hiện thực: phản ánh xã hội. 2. Giá trị nhân đạo: cảm thông con người.');
    assert.equal(normalized, '1. Năng lực phân tích:\n  1. Giá trị hiện thực: phản ánh xã hội.\n  2. Giá trị nhân đạo: cảm thông con người.');
    const html = formatAnswerHtml(normalized);
    assert.match(html, /<ol>[\s\S]*<li>Năng lực phân tích:<ol>[\s\S]*<li>Giá trị hiện thực:/);
});

test('separates inline notes from the answer body', () => {
    const normalized = normalizeAnswerText('Nội dung chính đã kết thúc. Ghi chú: Nguồn tổng hợp.');
    assert.equal(normalized, 'Nội dung chính đã kết thúc.\n\n---\n\nGhi chú: Nguồn tổng hợp.');
});


test('separates italicized source notes without requiring a colon', () => {
    const normalized = normalizeAnswerText('Nội dung chính. <i>Phần nội dung trên được trích từ ghi chú nội bộ.</i>');
    assert.equal(normalized, 'Nội dung chính.\n\n---\n\n*Phần nội dung trên được trích từ ghi chú nội bộ.*');
});

test('answer normalization is idempotent across encoded markup, notes and punctuation', () => {
    const samples = [
        'Mở đầu.&amp;lt;br&amp;gt;&amp;lt;b&amp;gt;Giá trị:&amp;lt;/b&amp;gt; Nội dung.',
        'Nội dung chính. Ghi chú: Nguồn tổng hợp.',
        'Bản ghi "Chí Phèo": Tên ghi trong hồ sơ: Nam Cao; trạng thái xác minh cần đối chiếu.',
        'Tác giả Nguyễn Du...',
        '&amp;lt;script&amp;gt;không thực thi&amp;lt;/script&amp;gt;',
        'Nội dung &amp;amp;amp;lt;b&amp;amp;amp;gt;lồng nhiều lớp&amp;amp;amp;lt;/b&amp;amp;amp;gt;.'
    ];
    for (const sample of samples) {
        const once = normalizeAnswerText(sample);
        assert.equal(normalizeAnswerText(once), once);
    }
    const note = normalizeAnswerText(samples[1]);
    assert.match(note, /\\n\\n---\\n\\nGhi chú:/);
    assert.doesNotMatch(note, /---\\s*\\n\\s*---/);
});
