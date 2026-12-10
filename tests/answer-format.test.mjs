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
