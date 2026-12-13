import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    buildEncyclopediaEntryLead,
    formatEncyclopediaDisplayTitle
} from '../js/render.js';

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

    const cacheVersion = worker.match(/const CACHE_VERSION = '(v\d+\.\d+\.\d+)';/)?.[1];
    assert.ok(cacheVersion, 'Service Worker must declare a semantic cache version');
    assert.match(html, /href="css\/reader\.css\?v=\d+\.\d+\.\d+"/,
        'reader stylesheet must use an explicit cache-busting version');
    assert.ok(main.includes(`navigator.serviceWorker.register('./sw.js?v=${cacheVersion.slice(1)}')`),
        'main entrypoint must register the current Service Worker cache version');
});


test('author profile does not render disputed or bibliographically unverified works as confirmed linked works', () => {
    const render = readRepoFile('../js/render.js');
    assert.match(render, /isRecommendationWork\(catalogued\)/);
    assert.match(render, /disputed-attribution/);
    assert.match(render, /needs-source/);
    assert.match(render, /source-listed-unreviewed/);
    assert.match(render, /Bản ghi đang cần nguồn kiểm chứng; không liên kết như tác phẩm đã xác nhận/);
    assert.match(render, /Nguồn đã được liệt kê nhưng chưa rà soát; không liên kết như tác phẩm đã xác nhận/);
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
    // The current catalogue may contain no flagged genre definitions; any flagged row must carry a caveat.
    assert.ok(flagged.every(item => typeof item.verificationNote === 'string' && item.verificationNote.trim()),
        'every unreviewed genre definition must carry a verification note');

    const knowledge = readRepoFile('../js/ai/capabilities/knowledge.js');
    const output = readRepoFile('../js/ai/output-ai.js');
    assert.match(knowledge, /detail = typeof genre\.verificationNote === 'string'/,
        'KnowledgeCapability must forward the genre verification note');
    assert.match(output, /function appendVerificationCaveat/,
        'OutputAI must retain verification caveats in the main answer text');
    assert.doesNotMatch(output, /const detailRaw = result\.detail == null \? '' : String\(result\.detail\)/,
        'OutputAI must not create a separate detail panel');
    assert.doesNotMatch(output, /<div class="ask-detail-label">Tiểu dẫn<\/div>/,
        'the answer UI must not render the Tiểu dẫn card');
});


test('project-authored quote allowlist matches exact text in its declared repository source', () => {
    const quotes = JSON.parse(readRepoFile('../data/data-danh-ngon.json'));
    const volumes = JSON.parse(readRepoFile('../data/data-ly-thuyet.json'));
    const originals = quotes.filter(item => item.verificationStatus === 'original-in-repository');
    assert.ok(originals.length > 0, 'project-authored quote allowlist must be explicit');

    const source = volumes.find(volume => volume.id === 'quyen-0');
    assert.ok(source, 'declared project source volume must exist');
    assert.equal(source.contentType, 'project-authored-methodology');
    for (const quote of originals) {
        assert.equal(quote.author, 'Văn Đạo');
        assert.equal(quote.source, 'Tuyên ngôn Văn Đạo - Quyển 0');
        assert.ok(source.content.includes(quote.text),
            `original-in-repository quote must exactly occur in its declared source: ${quote.text}`);
    }
});

test('Bách Khoa labels each entry by role and keeps verification notes inline', () => {
    const author = { id: 'tac-gia-nguyen-du', title: 'Chân Dung Tác Giả: Nguyễn Du' };
    assert.equal(formatEncyclopediaDisplayTitle(author, 'ky-tai'), 'Tác giả: Nguyễn Du');
    assert.match(buildEncyclopediaEntryLead(author, 'ky-tai'), /Tác giả:<\/strong>\s*Nguyễn Du/);

    const verifiedWork = {
        id: 'truyen-kieu', title: 'Truyện Kiều', author: 'Nguyễn Du',
        authorId: 'tac-gia-nguyen-du', authorshipStatus: 'verified'
    };
    assert.match(buildEncyclopediaEntryLead(verifiedWork, 'tinh-hoa'), /Tác giả:<\/strong>\s*Nguyễn Du/);

    const disputedWork = {
        id: 'tay-du-ky', title: 'Tây Du Ký', author: 'Ngô Thừa Ân',
        authorshipStatus: 'disputed',
        traditionalAttribution: 'Ngô Thừa Ân',
        attributionNote: 'Tác quyền vẫn còn tranh luận.'
    };
    const disputedLead = buildEncyclopediaEntryLead(disputedWork, 'tinh-hoa');
    assert.match(disputedLead, /Thông tin quy thuộc/);
    assert.match(disputedLead, /tác quyền vẫn còn tranh luận/i);

    const legacyWork = {
        id: 'legacy-work', title: 'Tác phẩm cũ', author: 'Nguyễn Du',
        authorId: 'tac-gia-nguyen-du'
    };
    const legacyLead = buildEncyclopediaEntryLead(legacyWork, 'tinh-hoa');
    assert.match(legacyLead, /Tác giả ghi trong danh mục/);
    assert.match(legacyLead, /chưa có trạng thái xác minh tác quyền tường minh/i);

    const theoryLead = buildEncyclopediaEntryLead({
        title: 'Quyển 0. Tâm Thư',
        verificationNote: 'Tài liệu phương pháp do dự án biên soạn.'
    }, 'triet-thuyet');
    assert.match(theoryLead, /Tài liệu Mộc Kí/);
    assert.match(theoryLead, /Lưu ý kiểm chứng/);

    const genreLead = buildEncyclopediaEntryLead({ name: 'Thơ Lục Bát' }, 'the-loai');
    assert.match(genreLead, /Thể loại:<\/strong>\s*Thơ Lục Bát/);
    assert.doesNotMatch(genreLead, /<script>/i);
});
