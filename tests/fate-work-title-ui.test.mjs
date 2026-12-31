import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('Bói Thơ work title is separately styled with larger, lighter-weight calligraphy', () => {
    const main = readRepoFile('../js/main.js');
    const css = readRepoFile('../css/reader.css');
    const html = readRepoFile('../index.html');
    const worker = readRepoFile('../sw.js');

    assert.match(main, /Khí vận: \$\{escapeHTML\(fortuneInfo\.name \|\| 'Bình hòa'\)\}/);
    assert.match(main, /<span class="fate-work-title">\$\{escapeHTML\(randomWork\.title \|\| ''\)\}<\/span>/);
    assert.match(css, /#fate-title \.fate-work-title\s*\{[^}]*font-size:\s*clamp\(2\.4rem, 5vw, 3rem\)/s);
    assert.match(css, /#fate-title \.fate-work-title\s*\{[^}]*color:\s*var\(--accent\)/s);
    assert.match(css, /#fate-title \.fate-work-title\s*\{[^}]*font-weight:\s*400/s);
    assert.match(css, /#fate-title \.fate-work-title\s*\{[^}]*letter-spacing:\s*0/s);
    assert.doesNotMatch(css, /#fate-title \.fate-work-title\s*\{[^}]*text-shadow:/s);
    assert.doesNotMatch(css, /#fate-title \.fate-work-title\s*\{[^}]*-webkit-text-stroke:/s);
    assert.match(css, /@media\s*\(max-width:\s*850px\)[\s\S]*?#fate-title \.fate-work-title/);
        assert.match(html, /href="css\/reader\.css\?v=0\.0\.11"/);
    const cacheVersion = worker.match(/const CACHE_VERSION = '(v\\d+\\.\\d+\\.\\d+)';/)?.[1];
    assert.ok(cacheVersion, 'Service Worker must expose its cache version');
    assert.ok(main.includes(`navigator.serviceWorker.register('./sw.js?v=${cacheVersion.slice(1)}')`));
});
