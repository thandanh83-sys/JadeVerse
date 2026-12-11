import { escapeHTML } from '../utils.js';

const ENTITY_MAP = Object.freeze({
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' '
});
const DISCLAIMER_START = /^(?:ghi chú|lưu ý|nguồn tham khảo|phần nội dung trên được|thông tin được tổng hợp từ)\s*:/i;

function decodeEntityValue(entity, key) {
    const normalized = key.toLowerCase();
    if (normalized[0] === '#') {
        const hex = normalized[1] === 'x';
        const number = Number.parseInt(normalized.slice(hex ? 2 : 1), hex ? 16 : 10);
        if (!Number.isFinite(number) || number < 0 || number > 0x10ffff
            || (number >= 0xd800 && number <= 0xdfff)) return entity;
        try { return String.fromCodePoint(number); } catch { return entity; }
    }
    return ENTITY_MAP[normalized] ?? entity;
}

/**
 * Decode nested amp-escaped entities in one deterministic pass. This keeps
 * normalization idempotent even when upstream data contains multiple escapes.
 * The result remains text and is never treated as trusted HTML.
 */
export function decodeAnswerEntities(value) {
    return String(value ?? '').replace(
        /&(?:amp;)*(#x[\da-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos|nbsp|#39);/gi,
        decodeEntityValue
    );
}

function convertLegacyMarkup(value) {
    let text = value;
    // Preserve ordered/unordered list semantics before removing the HTML wrappers.
    text = text
        .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, body) => {
            let index = 0;
            return '\n' + body
                .replace(/<li\b[^>]*>/gi, () => (++index) + '. ')
                .replace(/<\/li\s*>/gi, '\n') + '\n';
        })
        .replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, body) =>
            '\n' + body
                .replace(/<li\b[^>]*>/gi, '- ')
                .replace(/<\/li\s*>/gi, '\n') + '\n'
        );

    // Convert only presentation tags to Markdown. Unknown tags remain literal text
    // and are escaped by the renderer, so encoded scripts cannot become executable.
    text = text
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<hr\s*\/?>/gi, '\n---\n')
        .replace(/<\/?p\b[^>]*>/gi, '\n\n')
        .replace(/<\/?div\b[^>]*>/gi, '\n\n')
        .replace(/<\/?span\b[^>]*>/gi, '')
        .replace(/<h([2-4])\b[^>]*>/gi, (_, level) => '\n' + '#'.repeat(Number(level)) + ' ')
        .replace(/<\/h[2-4]\s*>/gi, '\n\n')
        .replace(/<(strong|b)\b[^>]*>/gi, '**')
        .replace(/<\/(strong|b)\s*>/gi, '**')
        .replace(/<(em|i)\b[^>]*>/gi, '*')
        .replace(/<\/(em|i)\s*>/gi, '*')
        .replace(/<u\b[^>]*>/gi, '<u>')
        .replace(/<\/u\s*>/gi, '</u>')
        .replace(/<(ul|ol)\b[^>]*>/gi, '\n')
        .replace(/<\/(ul|ol)\s*>/gi, '\n')
        .replace(/<li\b[^>]*>/gi, '- ')
        .replace(/<\/li\s*>/gi, '\n');
    return text;
}

function normalizePunctuation(value) {
    return value
        .replace(/(?<!\.)\.{2}(?!\.)/g, '.')
        .replace(/[ \t]+([,.;!?])/g, '$1')
        .replace(/([,;:!?])\1+/g, '$1')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

/**
 * Normalize mixed plain text, Markdown and legacy escaped HTML without changing facts.
 * This function returns text only; it never interprets arbitrary HTML as trusted markup.
 */
export function normalizeAnswerText(value) {
    const decoded = decodeAnswerEntities(value);
    const converted = convertLegacyMarkup(decoded);
    let normalized = normalizePunctuation(converted);

    // Split compact inline numbered sections only when a colon introduces a labeled list.
    normalized = normalized.replace(
        /:\s*(\d{1,2}[.)]\s+(?=(?:\*\*)?(?:Giá trị|Hiện thực|Nhân đạo|Nghệ thuật|Đặc điểm|Nội dung|Nguyên nhân|Kết quả|Ý nghĩa|Luận điểm|Khía cạnh|Năng lực)))/gi,
        ':\n  $1'
    ).replace(
        /\s+(\d{1,2}[.)]\s+(?=(?:\*\*)?(?:Giá trị|Hiện thực|Nhân đạo|Nghệ thuật|Đặc điểm|Nội dung|Nguyên nhân|Kết quả|Ý nghĩa|Luận điểm|Khía cạnh|Năng lực)))/gi,
        '\n  $1'
    );

    // Separate source notes even when they are italicized or omit a colon.
    // Use explicit whitespace/colon boundaries because JavaScript \\b is ASCII-oriented
    // and does not form a word boundary after Vietnamese characters such as "ú" or "ý".
    normalized = normalized.replace(
        /([.!?])\\s+(?=\\*{0,2}(?:Ghi chú|Lưu ý|Nguồn tham khảo|Phần nội dung trên được|Thông tin được tổng hợp từ)(?=\\s|:|$))/gi,
        '$1\\n\\n---\\n\\n'
    );

    // Keep source/record headings distinct from the explanatory body.
    // Do not consume existing line breaks; that makes this transform idempotent.
    normalized = normalized.replace(
        /(^|\\n)([ \\t]*(?:Bản ghi|Hồ sơ)[ \\t]+[“"][^\\n”"]+[”"][ \\t]*:[ \\t]*)(?=\\S)/g,
        '$1$2\\n'
    );

    // Notes and source qualifications are visually separated from the main answer.
    // Avoid inserting another separator when the preceding line is already "---".
    normalized = normalized.replace(
        /(?<!---)\\n\\s*(?=\\*{0,2}(?:Ghi chú|Lưu ý|Nguồn tham khảo|Phần nội dung trên được|Thông tin được tổng hợp từ)(?=\\s|:|$))/gi,
        '\\n\\n---\\n\\n'
    );
    return normalized;
}

function formatInline(value) {
    let html = escapeHTML(value);
    html = html
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
        .replace(/`([^`\n]+)`/g, '<code>$1</code>')
        .replace(/&lt;u&gt;([\s\S]*?)&lt;\/u&gt;/gi, '<u>$1</u>');
    return html;
}

/** Render a deliberately small Markdown subset into safe HTML for the answer surface. */
export function formatAnswerHtml(value) {
    const normalized = normalizeAnswerText(value);
    if (!normalized) return '';

    const lines = normalized.split('\n');
    const output = [];
    let paragraph = [];
    const listStack = [];

    const closeParagraph = () => {
        if (!paragraph.length) return;
        output.push('<p>' + paragraph.map(formatInline).join('<br>') + '</p>');
        paragraph = [];
    };
    const closeLists = () => {
        while (listStack.length) {
            const current = listStack.pop();
            if (current.itemOpen) output.push('</li>');
            output.push('</' + current.type + '>');
        }
    };
    const openList = (indent, type) => {
        output.push('<' + type + '>');
        listStack.push({ indent, type, itemOpen: false });
    };

    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
            closeParagraph();
            closeLists();
            continue;
        }

        const heading = line.match(/^(#{1,4})\s+(.+)$/);
        if (heading) {
            closeParagraph();
            closeLists();
            const level = Math.min(4, Math.max(2, heading[1].length));
            output.push('<h' + level + '>' + formatInline(heading[2]) + '</h' + level + '>');
            continue;
        }
        if (/^(?:---+|___+|\*\*\*+)$/.test(line)) {
            closeParagraph();
            closeLists();
            output.push('<hr>');
            continue;
        }

        const bullet = line.match(/^[-*+]\s+(.+)$/);
        const ordered = line.match(/^\d+[.)]\s+(.+)$/);
        if (bullet || ordered) {
            closeParagraph();
            const indent = (rawLine.match(/^\s*/) || [''])[0].replace(/\t/g, '    ').length;
            const type = bullet ? 'ul' : 'ol';

            if (!listStack.length) {
                openList(indent, type);
            } else if (indent > listStack[listStack.length - 1].indent) {
                openList(indent, type);
            } else {
                while (listStack.length && indent < listStack[listStack.length - 1].indent) {
                    const current = listStack.pop();
                    if (current.itemOpen) output.push('</li>');
                    output.push('</' + current.type + '>');
                }
                let current = listStack[listStack.length - 1];
                if (!current || indent > current.indent || type !== current.type) {
                    if (current && indent === current.indent && current.itemOpen) {
                        output.push('</li>');
                        output.push('</' + current.type + '>');
                        listStack.pop();
                    }
                    openList(indent, type);
                } else if (current.itemOpen) {
                    output.push('</li>');
                    current.itemOpen = false;
                }
            }

            const active = listStack[listStack.length - 1];
            output.push('<li>' + formatInline((bullet || ordered)[1]));
            active.itemOpen = true;
            continue;
        }

        closeLists();
        paragraph.push(line);
    }

    closeParagraph();
    closeLists();
    return output.join('\n');
}
