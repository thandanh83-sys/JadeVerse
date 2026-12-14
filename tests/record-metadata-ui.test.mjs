import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    buildEncyclopediaCardModel,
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
    const genres = JSON.parse(readRepoFile('../data/van/the-loai/tu-dien-the-loai.json'));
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
    const quotes = JSON.parse(readRepoFile('../data/van/tu-lieu/danh-ngon.json'));
    const volumes = JSON.parse(readRepoFile('../data/van/tu-lieu/ly-thuyet.json'));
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
    assert.equal(buildEncyclopediaEntryLead(author, 'ky-tai'), '',
        'the author role and name are already shown in the detail dialog header');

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
    assert.doesNotMatch(legacyLead, /class="encyclopedia-entry-note"|<strong>Lưu ý kiểm chứng:/i,
        'do not repeat the implicit missing-status caveat as a separate note');

    const theoryLead = buildEncyclopediaEntryLead({
        title: 'Quyển 0. Tâm Thư',
        verificationNote: 'Tài liệu phương pháp do dự án biên soạn.'
    }, 'triet-thuyet');
    assert.equal(theoryLead, '',
        'Mộc Kí detail pages must not prepend a title label or verification note before the document body');

    const genreLead = buildEncyclopediaEntryLead({ name: 'Thơ Lục Bát' }, 'the-loai');
    assert.match(genreLead, /Thể loại:<\/strong>\s*Thơ Lục Bát/);
    assert.doesNotMatch(genreLead, /<script>/i);
});


test('Bách Khoa renders work cards with the same editorial fields as the reference layout', () => {
    const item = {
        id: 'ai-da-dat-ten-cho-dong-song',
        title: 'Ai Đã Đặt Tên Cho Dòng Sông?',
        author: 'Hoàng Phủ Ngọc Tường'
    };
    const detail = {
        title: 'Ai Đã Đặt Tên Cho Dòng Sông?',
        author: 'Hoàng Phủ Ngọc Tường',
        desc: 'Thể kí giàu chất trữ tình, tôn vinh vẻ đẹp sông Hương và xứ Huế.',
        the_loai: ['Bút ký'],
        era: '1981',
        script: 'Quốc ngữ'
    };
    const model = buildEncyclopediaCardModel(item, 'tinh-hoa', detail);

    assert.equal(model.category, 'Bút ký');
    assert.equal(model.title, 'Ai Đã Đặt Tên Cho Dòng Sông?');
    assert.equal(model.byline, 'Hoàng Phủ Ngọc Tường');
    assert.equal(model.description, 'Thể kí giàu chất trữ tình, tôn vinh vẻ đẹp sông Hương và xứ Huế.');
    assert.deepEqual(model.meta, [
        { value: '1981', icon: 'clock' },
        { value: 'Quốc ngữ', icon: 'scroll' }
    ]);
});

test('Bách Khoa author and Mộc Kí cards derive excerpts and metadata from their own records', () => {
    const author = buildEncyclopediaCardModel({
        id: 'tac-gia-ho-xuan-huong',
        title: 'Chân Dung Tác Giả: Hồ Xuân Hương'
    }, 'ky-tai', {
        title: 'Chân Dung Tác Giả: Hồ Xuân Hương',
        era: 'CUỐI THẾ KỶ XVIII – ĐẦU THẾ KỶ XIX (TIỂU SỬ CÒN KHOẢNG TRỐNG)',
        nationality: 'Việt Nam',
        style: ['kết hợp ngôn ngữ dân gian với lối chơi chữ và nhiều tầng nghĩa'],
        tags: ['thơ Nôm', 'văn học trung đại', 'trào phúng'],
        content: '<h4>III. Phong cách</h4><p>Thơ Nôm kết hợp ngôn ngữ dân gian với lối chơi chữ.</p><h4>IV. Vị trí</h4><p>Danh xưng “Bà chúa thơ Nôm” phản ánh sự tôn vinh của hậu thế.</p>'
    });
    assert.equal(author.title, 'Hồ Xuân Hương');
    assert.equal(author.category, 'Tác giả');
    assert.equal(author.byline, 'Thơ Nôm');
    assert.equal(author.description, 'Bà chúa thơ Nôm');
    assert.deepEqual(author.meta, [
        { value: 'CUỐI THẾ KỶ XVIII – ĐẦU THẾ KỶ XIX', icon: 'clock' }
    ]);

    const aesop = buildEncyclopediaCardModel({
        id: 'tac-gia-aesop',
        title: 'Chân Dung Tác Giả: Aesop'
    }, 'ky-tai', {
        title: 'Chân Dung Tác Giả: Aesop',
        era: 'HY LẠP CỔ ĐẠI (NIÊN ĐẠI TRUYỀN THỐNG; TIỂU SỬ CHƯA XÁC ĐỊNH)',
        nationality: 'Hy Lạp',
        style: ['truyện ngụ ngôn ngắn gọn, thường kết thúc bằng bài học'],
        tags: ['ngụ ngôn', 'văn học Hy Lạp cổ đại', 'đạo đức'],
        content: '<h4>I. Tiểu sử</h4><p>Aesop là nhân vật được truyền thống Hy Lạp cổ đại gắn với truyện ngụ ngôn.</p>'
    });
    assert.equal(aesop.title, 'Aesop');
    assert.equal(aesop.category, 'Tác giả');
    assert.equal(aesop.byline, 'Truyện ngụ ngôn');
    assert.equal(aesop.description, '');
    assert.deepEqual(aesop.meta, [
        { value: 'HY LẠP CỔ ĐẠI', icon: 'clock' }
    ]);

    const camus = buildEncyclopediaCardModel({
        id: 'tac-gia-albert-camus',
        title: 'Chân Dung Tác Giả: Albert Camus'
    }, 'ky-tai', {
        era: 'THẾ KỶ XX',
        tags: ['triết học', 'chủ nghĩa phi lý', 'tự do', 'đạo đức', 'văn học Pháp'],
        content: '<h4>I. Tiểu sử</h4><p>Albert Camus là nhà văn.</p><h4>II. Sự nghiệp</h4><p>Các tác phẩm tiêu biểu gồm tiểu thuyết Người xa lạ, tiểu luận triết học Huyền thoại Sisyphus và vở kịch Caligula.</p>'
    });
    assert.equal(camus.byline, 'Tiểu thuyết · Tiểu luận · Kịch',
        'when tags do not identify genres, derive them from the documented career section');
    assert.deepEqual(camus.meta, [
        { value: 'THẾ KỶ XX', icon: 'clock' }
    ]);

    const pushkin = buildEncyclopediaCardModel({
        id: 'tac-gia-alexander-pushkin',
        title: 'Chân Dung Tác Giả: Alexander Pushkin'
    }, 'ky-tai', {
        era: 'THẾ KỶ XVIII–XIX',
        tags: ['gia đình', 'cổ tích'],
        content: '<h4>I. Tiểu sử</h4><p>Alexander Pushkin được mệnh danh là "Mặt trời của thi ca Nga".</p><h4>II. Sự nghiệp</h4><p>Truyện cổ tích về ngư ông và con cá vàng.</p>'
    });
    assert.equal(pushkin.byline, 'Truyện cổ tích');
    assert.equal(pushkin.description, 'Mặt trời của thi ca Nga');

    const theory = buildEncyclopediaCardModel({
        id: 'quyen-i',
        title: 'Quyển I. Sáu Nguyên Tắc Học Thuật Cốt Lõi',
        contentType: 'project-authored-methodology'
    }, 'triet-thuyet', {
        contentType: 'project-authored-methodology',
        content: '<h4>1.1. Nguyên tắc</h4><p>Không đồng nhất những tác phẩm có hình thức gần nhau.</p><h4>1.2. Phân biệt</h4>'
    });
    assert.equal(theory.category, 'Mộc Kí');
    assert.equal(theory.title, 'Quyển I');
    assert.equal(theory.byline, 'Tư liệu phương pháp');
    assert.equal(theory.description, 'Sáu Nguyên Tắc Học Thuật Cốt Lõi');
    assert.deepEqual(theory.meta, [
        { value: '2 mục nội dung', icon: 'scroll' }
    ]);
    assert.doesNotMatch(JSON.stringify(theory.meta), /Tư liệu dự án/);

    const openingVolume = buildEncyclopediaCardModel({
        id: 'quyen-0',
        title: 'Quyển 0. Tâm Thư – Tuyên Ngôn Nền Tảng',
        contentType: 'project-authored-methodology'
    }, 'triet-thuyet', {
        contentType: 'project-authored-methodology',
        content: '<h4>0.1. Tuyên ngôn học tập và sáng tạo</h4><p>Phần nội dung thực tế của quyển.</p>'
    });
    assert.equal(openingVolume.title, 'Quyển 0');
    assert.equal(openingVolume.description, 'Tâm Thư – Tuyên Ngôn Nền Tảng');
    assert.equal(openingVolume.byline, 'Tư liệu phương pháp');
    assert.deepEqual(openingVolume.meta, [
        { value: '1 mục nội dung', icon: 'scroll' }
    ]);
});

test('Bách Khoa leaves absent card metadata blank instead of inventing a date or language', () => {
    const model = buildEncyclopediaCardModel({
        id: 'work-with-limited-metadata',
        title: 'Tác phẩm chưa đủ hồ sơ'
    }, 'tinh-hoa', {
        title: 'Tác phẩm chưa đủ hồ sơ',
        desc: 'Mô tả có trong bản ghi.'
    });
    assert.equal(model.description, 'Mô tả có trong bản ghi.');
    assert.deepEqual(model.meta, []);
});

test('Bách Khoa list uses responsive editorial cards while keeping the details accordion and Mộc routing contract', () => {
    const render = readRepoFile('../js/render.js');
    const css = readRepoFile('../css/reader.css');
    assert.match(render, /class="accordion-item encyclopedia-card/);
    assert.match(render, /encyclopedia-card-author/);
    assert.match(render, /class="ency-card-summary"/);
    assert.match(css, /\.ency-card-title\s*\{[^}]*flex: 0 0 auto/s);
    assert.match(css, /\.encyclopedia-card-author \.ency-card-summary > \.summary-title\s*\{\s*flex: 0 0 auto !important/s);
    assert.match(css, /\.encyclopedia-card-author \.ency-card-summary\s*\{\s*min-height: 290px/s);
    assert.match(render, /class="ency-card-category"/);
    assert.match(render, /class="ency-card-footer"/);
    assert.match(render, /hydrateEncyclopediaCards\(pagedData, container\)/);
    assert.match(render, /details\.__encyclopediaDetailPromise \|\| ContentManager\.load/);
    assert.match(css, /#encyclopedia-container\.encyclopedia-grid/);
    assert.match(css, /repeat\(auto-fill, minmax\(min\(100%, 310px\), 1fr\)\)/);
    assert.match(css, /letter-spacing: 0\.01em/);
    assert.match(css, /letter-spacing: 0;/);
    assert.match(css, /letter-spacing: -0\.025em/);
    assert.match(css, /\.ency-card-action/);
    assert.match(css, /@media \(max-width: 640px\)/);
});


test('Bách Khoa opens a dedicated reading dialog with a top-right close button', () => {
    const html = readRepoFile('../index.html');
    const render = readRepoFile('../js/render.js');
    const css = readRepoFile('../css/reader.css');

    assert.ok(html.includes('<dialog id="encyclopedia-detail-dialog"'));
    assert.ok(html.includes('id="encyclopedia-detail-title"'));
    assert.ok(html.includes('id="encyclopedia-detail-content"'));
    assert.ok(html.includes('id="encyclopedia-detail-close"'));
    assert.ok(html.includes('aria-label="Đóng trang chi tiết"'));
    assert.ok(html.includes('encyclopedia-detail-close-icon'));
    assert.ok(html.includes('<path d="M6 6L18 18M18 6L6 18"></path>'));
    assert.ok(css.includes('place-items: center;'));
    assert.ok(css.includes('transform-origin: 50% 50%;'));
    assert.ok(css.includes('.encyclopedia-detail-close:hover .encyclopedia-detail-close-icon'));

    assert.ok(render.includes('export async function openEncyclopediaDetail(details)'));
    assert.ok(render.includes('summary.ency-card-summary'));
    assert.ok(render.includes('event.preventDefault()'));
    assert.ok(render.includes('dialog.showModal()'));
    assert.ok(render.includes('sanitizeHTML(formatContent(String(data.content)))'));
    assert.ok(render.includes("dialog.addEventListener('close'"));

    assert.ok(css.includes('dialog.encyclopedia-detail-dialog::backdrop'));
    assert.ok(css.includes('.encyclopedia-detail-close'));
    assert.ok(css.includes('.encyclopedia-detail-content'));
});

