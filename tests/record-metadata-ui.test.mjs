import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('expanded author and work details omit the metadata and source-reference panel', () => {
    const render = readRepoFile('../js/render.js');
    const css = readRepoFile('../css/reader.css');

    assert.doesNotMatch(render, /renderRecordMetadata|record-metadata|record-meta-|Nguồn tham khảo/);
    assert.doesNotMatch(css, /record-metadata|record-meta-/);
});

test('expanded details retain their main prose and related author/work navigation', () => {
    const render = readRepoFile('../js/render.js');

    assert.match(render, /sanitizeHTML\(formatContent\(String\(data\.content\)\)\)/);
    assert.match(render, /appendRelatedSection\(contentDiv, item, group, data\)/);
    assert.match(render, /contentDiv\.dataset\.contentLoaded = 'true'/);
});

test('reader and Service Worker assets use refreshed cache versions', () => {
    const html = readRepoFile('../index.html');
    const main = readRepoFile('../js/main.js');
    const worker = readRepoFile('../sw.js');

    assert.match(html, /href="css\/reader\.css\?v=108"/);
    assert.match(main, /navigator\.serviceWorker\.register\('\.\/sw\.js\?v=1\.5\.7'\)/);
    assert.match(worker, /const CACHE_VERSION = 'v1\.5\.7'/);
});


test('author profile does not render disputed works as confirmed linked works', () => {
    const render = readRepoFile('../js/render.js');
    assert.match(render, /!\['unverified', 'disputed'\]\.includes\(catalogued\.authorshipStatus\)/);
    assert.match(render, /disputed-attribution/);
    assert.match(render, /Quy thuộc tác giả còn tranh luận; không liên kết như tác phẩm đã xác nhận/);
});


test('daily and splash quote displays share a fail-closed verification allowlist', () => {
    const main = readRepoFile('../js/main.js');
    assert.match(main, /DISPLAYABLE_QUOTE_STATUSES = new Set\(\['verified', 'original-in-repository'\]\)/);
    assert.match(main, /function getDisplayableQuotes\(\)/);
    assert.match(main, /const eligibleQuotes = getDisplayableQuotes\(\)/);
    assert.match(main, /const splashQuotes = getDisplayableQuotes\(\)/);
    assert.doesNotMatch(main, /quote\.verificationStatus !== 'needs-source'/);
});

test('genre records needing source review retain their caveat in the AI answer detail', () => {
    const genres = JSON.parse(readRepoFile('../data/data-tu-dien-the-loai.json'));
    const flagged = genres.filter(item => ['needs-source', 'source-listed-unreviewed'].includes(item.verificationStatus));
    assert.ok(flagged.length > 0, 'genre source-review states must remain represented');
    assert.ok(flagged.every(item => typeof item.verificationNote === 'string' && item.verificationNote.trim()),
        'every unreviewed genre definition must carry a verification note');

    const knowledge = readRepoFile('../js/ai/agents/knowledge.js');
    const output = readRepoFile('../js/ai/output-ai.js');
    assert.match(knowledge, /detail = typeof genre\.verificationNote === 'string'/,
        'KnowledgeAgent must forward the genre verification note');
    assert.match(output, /const detailRaw = result\.detail == null \? '' : String\(result\.detail\)/,
        'OutputAI must preserve the detail supplied by the agent');
    assert.match(output, /ask-detail-content/,
        'the answer UI must render the verification detail');
});
