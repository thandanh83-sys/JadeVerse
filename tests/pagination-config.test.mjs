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

    assert.match(main, /navigator\.serviceWorker\.register\('\.\/sw\.js\?v=1\.4\.2'\)/);
    assert.match(worker, /const CACHE_VERSION = 'v1\.4\.3'/);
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
