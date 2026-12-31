import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('fortune reflection uses the same jade-accent card system as other Bói Thơ sections', () => {
    const main = readRepoFile('../js/main.js');
    const css = readRepoFile('../css/components.css');
    const index = readRepoFile('../index.html');
    const main = readRepoFile('../js/main.js');
    const sw = readRepoFile('../sw.js');

    assert.match(main, /class="fortune-reflection-card"/);
    assert.match(main, /class="fortune-reflection-header"/);
    assert.match(main, /class="fortune-reflection-title"/);
    assert.match(main, /class="fortune-reflection-badge"/);
    assert.match(main, /class="fortune-reflection-text"/);
    assert.match(main, /sanitizeHTML\(aiResult\.fortuneReflection \|\| ''\)/);

    assert.match(css, /\.fortune-reflection-card\s*\{[^}]*border-left:\s*3px solid var\(--accent\)/s);
    assert.match(css, /\.fortune-reflection-card\s*\{[^}]*background:\s*rgba\(139, 184, 168, 0\.07\)/s);
    assert.match(css, /\.fortune-reflection-title\s*\{[^}]*color:\s*var\(--accent-text\)/s);
    assert.match(css, /\.fortune-reflection-badge\s*\{[^}]*border:\s*1px solid var\(--accent\)/s);
    assert.match(css, /\.fortune-reflection-badge\s*\{[^}]*color:\s*var\(--accent-text\)/s);

    assert.match(index, /components\.css\?v=0.0.2/);
    const cacheVersion = sw.match(/const CACHE_VERSION = '(v\\d+\\.\\d+\\.\\d+)';/)?.[1];
    assert.ok(cacheVersion, 'Service Worker must expose its cache version');
    assert.ok(main.includes(`navigator.serviceWorker.register('./sw.js?v=${cacheVersion.slice(1)}')`));
});
