import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHTML } from '../js/ai/html-sanitizer.js';

const escape = value => String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

function element(tagName, attributes = {}, children = []) {
    return {
        nodeType: 1,
        tagName: tagName.toUpperCase(),
        childNodes: children,
        getAttribute(name) { return attributes[name] ?? null; }
    };
}

function createFakeDocument() {
    const makeElement = tagName => {
        const node = {
            tagName,
            attributes: {},
            childNodes: [],
            appendChild(child) { this.childNodes.push(child); },
            setAttribute(name, value) { this.attributes[name] = value; }
        };
        Object.defineProperty(node, 'innerHTML', {
            get() {
                const render = child => {
                    if (child.nodeType === 3) return escape(child.nodeValue || '');
                    const attrs = Object.entries(child.attributes || {})
                        .map(([key, value]) => ` ${key}="${escape(value)}"`).join('');
                    const content = (child.childNodes || []).map(render).join('');
                    return `<${child.tagName}${attrs}>${content}</${child.tagName}>`;
                };
                return this.childNodes.map(render).join('');
            }
        });
        return node;
    };
    return {
        createElement: makeElement,
        createTextNode(nodeValue) { return { nodeType: 3, nodeValue }; }
    };
}

test('sanitizeHTML escapes all markup when browser DOM parsing is unavailable', () => {
    const oldDocument = globalThis.document;
    const oldParser = globalThis.DOMParser;
    try {
        delete globalThis.document;
        delete globalThis.DOMParser;
        assert.equal(sanitizeHTML('<script>alert(1)</script><b>text</b>'), '&lt;script&gt;alert(1)&lt;/script&gt;&lt;b&gt;text&lt;/b&gt;');
    } finally {
        if (oldDocument === undefined) delete globalThis.document;
        else globalThis.document = oldDocument;
        if (oldParser === undefined) delete globalThis.DOMParser;
        else globalThis.DOMParser = oldParser;
    }
});

test('sanitizeHTML applies tag, attribute and URL allowlists in browser mode', () => {
    const oldDocument = globalThis.document;
    const oldParser = globalThis.DOMParser;
    const body = {
        childNodes: [
            element('script', {}, [{ nodeType: 3, nodeValue: 'alert(1)' }]),
            element('b', { onclick: 'alert(2)' }, [{ nodeType: 3, nodeValue: 'an toàn' }]),
            element('a', { href: 'javascript:alert(3)', onclick: 'alert(4)' }, [{ nodeType: 3, nodeValue: 'liên kết xấu' }]),
            element('a', { href: 'https://example.test/source', target: '_blank' }, [{ nodeType: 3, nodeValue: 'nguồn tốt' }]),
            element('img', { src: 'x', onerror: 'alert(5)' }),
            element('iframe', { src: 'https://evil.test' }, [{ nodeType: 3, nodeValue: 'frame' }])
        ]
    };
    globalThis.document = createFakeDocument();
    globalThis.DOMParser = class {
        parseFromString() { return { body }; }
    };
    try {
        const result = sanitizeHTML('fixture');
        assert.match(result, /<b>an toàn<\/b>/);
        assert.match(result, /<a rel="noopener noreferrer">liên kết xấu<\/a>/);
        assert.match(result, /<a href="https:\/\/example\.test\/source" rel="noopener noreferrer">nguồn tốt<\/a>/);
        assert.doesNotMatch(result, /script|javascript:|onclick|onerror|<img|iframe|target=/i);
    } finally {
        if (oldDocument === undefined) delete globalThis.document;
        else globalThis.document = oldDocument;
        if (oldParser === undefined) delete globalThis.DOMParser;
        else globalThis.DOMParser = oldParser;
    }
});
