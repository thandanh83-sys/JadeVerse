import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ITEMS_PER_PAGE, ENCY_ITEMS_PER_PAGE } from '../js/config.js';
import { escapeHTML, stripHtml } from '../js/utils.js';
import { sanitizeHTML } from '../js/ai/html-sanitizer.js';
import { isSafeOfflineAssetUrl } from '../js/offline.js';
import { DataHub } from '../js/network/data-hub.js';
import { VDSearchEngine } from '../js/search.js';
import { MocAI } from '../js/ai/moc-master.js';
import { InputUnderstanding } from '../js/ai/input-understanding.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { getNativeMocCore } from '../js/runtime/moc-core.js';
import { InsightValidator } from '../js/ai/validators/insight-validator.js';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('Security: kháng Prototype Pollution trên DataHub, Search, InputUnderstanding và Mộc', async () => {
    const pollutionKeys = ['__proto__', 'constructor', 'prototype'];
    const core = getNativeMocCore();

    for (const key of pollutionKeys) {
        assert.equal(DataHub.getMetadata(key), null);
        assert.equal(DataHub.resolveIdFromQuery(key), null);
        assert.equal(DataHub.getGraph(key), null);
        assert.deepEqual(DataHub.getStructuredGraph(key), []);
        assert.deepEqual(VDSearchEngine.search(key), []);
        const parsed = SmartInputParser.parse(key);
        assert.equal(typeof parsed.intent, 'string');
        const understood = InputUnderstanding.analyze(key);
        assert.equal(typeof understood.intent, 'string');
        const dispatched = await MocAI.dispatch(key);
        assert.equal(typeof dispatched.answer, 'string');
        const coreOut = core.answer(key, []);
        assert.equal(typeof coreOut.answer, 'string');
    }

    const maliciousJson = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"pwn":true}}}');
    await assert.doesNotReject(async () => {
        MocAI.parseIntent(maliciousJson);
        await MocAI.dispatch(maliciousJson);
        InsightValidator.validate(maliciousJson, '');
        DataHub.getMetadata(maliciousJson);
        DataHub.search(maliciousJson);
    });

    assert.equal(({}).polluted, undefined);
    assert.equal(({}).pwn, undefined);
});

test('Security: XSS sanitization, HTML escaping, URL allowlist và chống Path Traversal', () => {
    const xssPayload = [
        '<script>alert(1)</script>',
        '<img src="x" onerror="alert(2)">',
        '<svg onload="alert(3)"><circle /></svg>',
        '<iframe src="https://evil.example"></iframe>',
        '<a href="javascript:alert(4)" onclick="alert(5)">Nhấn</a>',
        '<a href="data:text/html,<script>alert(6)</script>">Dữ liệu</a>',
        '<a href="https://van-hien.example/nguon" target="_blank">Nguồn hợp lệ</a>',
        '<p>Văn bản <b>thuần khiết</b></p>'
    ].join('');

    const sanitized = sanitizeHTML(xssPayload);
    // In non-browser Node runtimes (no DOMParser), sanitizeHTML fails closed via full HTML entity escaping.
    assert.doesNotMatch(sanitized, /[<>]/);
    assert.match(sanitized, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

    const sanitizerSource = readRepoFile('../js/ai/html-sanitizer.js');
    assert.match(sanitizerSource, /DROP_CONTENT_TAGS\s*=\s*new Set\(\[\s*'SCRIPT',\s*'STYLE',\s*'IFRAME'/);
    assert.match(sanitizerSource, /ALLOWED_TAGS\.has\(tag\)/);
    assert.match(sanitizerSource, /document\.createElement\(tag\.toLowerCase\(\)\)/);
    assert.match(sanitizerSource, /if\s*\(\/\^\(https\?:|mailto:\)\/i\.test\(href\)\)/);

    const escaped = escapeHTML('<script>"\'&');
    assert.equal(escaped, '&lt;script&gt;&quot;&#39;&amp;');
    assert.equal(stripHtml('<p>Xin chào <b>Mộc</b></p>'), 'Xin chào Mộc');

    for (const unsafeUrl of [
        '',
        '   ',
        '/etc/passwd',
        '../sw.js',
        '%2e%2e/package.json',
        '..\\secret.json',
        'https://evil.example/payload.json',
        'http://localhost/payload.json',
        'javascript:alert(1)',
        'file:///etc/passwd'
    ]) {
        assert.equal(isSafeOfflineAssetUrl(unsafeUrl), false, `Expected unsafe URL rejected: ${unsafeUrl}`);
    }
    assert.equal(isSafeOfflineAssetUrl('./data/van/tac-pham/danh-muc.json'), true);
});

test('Resilience: xử lý an toàn đầu vào null/undefined/array/JSON dị dạng và siêu dài', async () => {
    const core = getNativeMocCore();
    const weirdInputs = [
        null,
        undefined,
        '',
        '   \n\t  ',
        [],
        {},
        12345,
        true,
        '\u0000\u0007\uFFFD',
        'A'.repeat(12000),
        '{"broken_json": [1, 2,'
    ];

    for (const payload of weirdInputs) {
        const res = await MocAI.dispatch(payload);
        assert.equal(typeof res.answer, 'string');
        assert.ok(res.answer.length > 0);
        assert.ok(Array.isArray(res.meta));

        const parsed = MocAI.parseIntent(payload);
        assert.equal(typeof parsed.intent, 'string');

        const coreRes = core.answer(payload, null);
        assert.equal(typeof coreRes.answer, 'string');

        assert.doesNotThrow(() => InsightValidator.validate(payload, payload));
    }
});

test('UI & PWA Contracts: Light Jade theme, equal hero buttons, pagination=5, no footer, canonical network nodes & SW sync', () => {
    const html = readRepoFile('../index.html');
    const readerCss = readRepoFile('../css/reader.css');
    const variablesCss = readRepoFile('../css/variables.css');
    const mainJs = readRepoFile('../js/main.js');
    const swJs = readRepoFile('../sw.js');
    const staticAssets = JSON.parse(readRepoFile('../data/manifests/static-assets.json'));
    const quotes = JSON.parse(readRepoFile('../data/van/tu-lieu/danh-ngon.json'));

    // 1. Light Ngọc Thanh palette
    assert.match(variablesCss, /--bg-base:\s*#f7fcf9/i);
    assert.match(variablesCss, /--accent:\s*#2e8b57/i);
    assert.match(variablesCss, /--accent-gold:\s*#c9a96e/i);

    // 2. Hero button parity
    assert.match(html, /class="btn-hero-primary"/);
    assert.match(html, /class="btn-hero-secondary" id="btn-daily-poem"/);
    assert.match(readerCss, /\.btn-hero-primary,\s*\.btn-hero-secondary\s*\{[\s\S]*min-width:\s*200px;\s*height:\s*46px;/);

    // 3. Pagination config = 5
    assert.equal(ITEMS_PER_PAGE, 5);
    assert.equal(ENCY_ITEMS_PER_PAGE, 5);

    // 4. Zero footer
    assert.doesNotMatch(html, /<footer\b/i);

    // 5. Canonical Network Nodes (Triết Thuyết, Kỳ Tài, Tinh Hoa, Thể Loại)
    for (const label of ['Triết Thuyết', 'Kỳ Tài', 'Tinh Hoa', 'Thể Loại']) {
        assert.ok(html.includes(`<div class="network-node-label">${label}</div>`), `index.html missing canonical label ${label}`);
        assert.ok(mainJs.includes(`label: '${label}'`), `js/main.js missing canonical label ${label}`);
    }
    assert.doesNotMatch(html, /DATAHUB/i);

    // 6. Verified Quotes only (no needs-source displayed on homepage)
    assert.match(mainJs, /DISPLAYABLE_QUOTE_STATUSES\s*=\s*new Set\(\['verified',\s*'original-in-repository'\]\)/);
    assert.ok(quotes.some(q => q.verificationStatus === 'needs-source'));
    assert.ok(quotes.some(q => q.verificationStatus === 'original-in-repository'));

    // 7. No literary grading/scoring terminology in validator & render
    const validatorJs = readRepoFile('../js/ai/validators/insight-validator.js');
    assert.match(validatorJs, /KHÔNG CHẤM ĐIỂM/i);

    // 8. SW FALLBACK_ASSETS covers static-assets.json JS/CSS/Root without duplicates & matches registration query
    const swVersion = swJs.match(/const CACHE_VERSION = '(v\d+\.\d+\.\d+)';/)?.[1];
    assert.ok(swVersion, 'sw.js must define CACHE_VERSION');
    assert.ok(mainJs.includes(`navigator.serviceWorker.register('./sw.js?v=${swVersion.slice(1)}')`), 'js/main.js SW registration query must match sw.js CACHE_VERSION');

    const fallbackSection = swJs.match(/const FALLBACK_ASSETS = \[([\s\S]*?)\];/)?.[1] || '';
    const fallbackEntries = [...fallbackSection.matchAll(/'([^']+)'/g)].map(m => m[1]);
    assert.equal(new Set(fallbackEntries).size, fallbackEntries.length, 'sw.js FALLBACK_ASSETS must not contain duplicate entries');
    assert.equal(fallbackEntries.includes('./js/ai/claude-skills-runtime.js'), false,
        'Mộc must not ship a parallel Claude-Skills runtime loader');
    assert.equal((staticAssets.js_ai || []).includes('./js/ai/claude-skills-runtime.js'), false,
        'native Mộc skills must not depend on a Claude-Skills runtime asset');

    for (const key of ['root', 'css', 'js_core', 'js_ai', 'js_network']) {
        for (const assetPath of (staticAssets[key] || [])) {
            assert.ok(fallbackEntries.includes(assetPath), `sw.js FALLBACK_ASSETS missing ${assetPath} from static-assets.json[${key}]`);
        }
    }
});
