import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
    ITEMS_PER_PAGE,
    ENCY_ITEMS_PER_PAGE
} from '../js/config.js';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('Văn Hiến shows six works per page while Bách Khoa shows ten', () => {
    assert.equal(ITEMS_PER_PAGE, 6);
    assert.equal(ENCY_ITEMS_PER_PAGE, 10);

    const render = readRepoFile('../js/render.js');
    const router = readRepoFile('../js/router.js');

    assert.match(render, /Math\.ceil\(data\.length\s*\/\s*ITEMS_PER_PAGE\)/);
    assert.match(render, /data\.slice\(\(STATE\.currentPage\s*-\s*1\)\s*\*\s*ITEMS_PER_PAGE,\s*STATE\.currentPage\s*\*\s*ITEMS_PER_PAGE\)/);
    assert.match(render, /Math\.ceil\(records\.length\s*\/\s*ENCY_ITEMS_PER_PAGE\)/);
    assert.match(render, /records\.slice\(\(STATE\.currentEncyPage\s*-\s*1\)\s*\*\s*ENCY_ITEMS_PER_PAGE,\s*STATE\.currentEncyPage\s*\*\s*ENCY_ITEMS_PER_PAGE\)/);
    assert.match(router, /Math\.floor\(itemIndex\s*\/\s*ENCY_ITEMS_PER_PAGE\)\s*\+\s*1/);
});

test('pagination change requests a fresh Service Worker cache', () => {
    const main = readRepoFile('../js/main.js');
    const worker = readRepoFile('../sw.js');

    assert.match(main, /navigator\.serviceWorker\.register\('\.\/sw\.js\?v=1\.4\.7'\)/);
    assert.match(worker, /const CACHE_VERSION = 'v1\.4\.7'/);
});


test('catalog count rows and their status writers are removed', () => {
    const html = readRepoFile('../index.html');
    const render = readRepoFile('../js/render.js');
    const router = readRepoFile('../js/router.js');

    assert.doesNotMatch(html, /heritage-count|encyclopedia-count/);
    assert.doesNotMatch(render, /heritage-count|encyclopedia-count/);
    assert.doesNotMatch(router, /encyclopedia-count/);
    assert.doesNotMatch(render, /Tìm thấy \$\{data\.length\} tác phẩm/);
    assert.doesNotMatch(render, /Tổng số \$\{records\.length\} mục/);
    assert.doesNotMatch(render, /Tìm thấy 0 mục|Tìm thấy \$\{results\.length\} mục/);
});



function extractCssBlock(source, marker) {
    const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
    const start = css.indexOf(marker);
    assert.notEqual(start, -1, 'missing CSS block: ' + marker);

    const open = css.indexOf('{', start);
    assert.notEqual(open, -1, 'missing opening brace for: ' + marker);

    let depth = 0;
    for (let index = open; index < css.length; index += 1) {
        if (css[index] === '{') depth += 1;
        if (css[index] === '}') depth -= 1;
        if (depth === 0) return css.slice(open + 1, index);
    }

    throw new Error('unclosed CSS block: ' + marker);
}

test('Bách Khoa tabs are ordered, centered, and do not expose the all filter', () => {
    const html = readRepoFile('../index.html');
    const css = readRepoFile('../css/reader.css');
    const router = readRepoFile('../js/router.js');

    assert.match(html, /<h2 class="page-title">Bách Khoa<\/h2>/);
    assert.doesNotMatch(html, /Đại Bách Khoa/);

    const filterBar = html.match(/<div class="encyclopedia-filter-wrap" id="encyclopedia-filter-bar"[^>]*>([\s\S]*?)<\/div>/);
    assert.ok(filterBar, 'Bách Khoa filter bar must exist');
    const buttons = [...filterBar[1].matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
    const tabs = buttons.map(([, attributes, label]) => ({
        group: attributes.match(/data-filter="([^"]+)"/)?.[1],
        label: label.replace(/<[^>]*>/g, '').trim()
    }));

    assert.deepEqual(tabs, [
        { group: 'triet-thuyet', label: 'Triết thuyết' },
        { group: 'ky-tai', label: 'Tác giả' },
        { group: 'tinh-hoa', label: 'Tác phẩm' },
        { group: 'the-loai', label: 'Thể loại' }
    ]);
    assert.match(buttons[0][1], /class="filter-btn active"/);
    assert.match(buttons[0][1], /aria-pressed="true"/);
    assert.doesNotMatch(filterBar[1], /data-filter="all"|>Tất cả</);

    const filterBarStyles = extractCssBlock(css, '#encyclopedia-filter-bar');
    assert.match(filterBarStyles, /justify-content:\s*center/);
    assert.match(filterBarStyles, /margin:\s*0\s+0\s+24px/);
    assert.match(extractCssBlock(css, '.encyclopedia-filter-wrap'), /justify-content:\s*center/);
    assert.match(router, /const isActive = button\.dataset\.filter === group/);
    assert.doesNotMatch(router, /const index = \{\s*'triet-thuyet'/);
});
