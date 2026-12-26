import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA, STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';
import { VDSearchEngine } from '../js/search.js';

function addExactWorkPath(record, categoryId = 'thi-ca') {
    Object.assign(record.data, {
        categoryId,
        loai_hinh: categoryId,
        file: `van/tac-pham/danh-gia/${categoryId}/${record.id}.json`,
        genreIds: Array.isArray(record.data.genreIds) ? record.data.genreIds : [],
        referenceStatus: record.data.referenceStatus || 'verified'
    });
    return { ...record.data, id: record.id };
}

function exactAuthorReverseLink(record, relationField = 'authorId') {
    const work = record.data || record;
    return {
        id: record.id,
        file: work.file,
        relationField,
        catalogFile: 'data/van/tac-pham/danh-muc.json',
        categoryId: work.categoryId ?? work.loai_hinh ?? null,
        genreIds: work.genreIds || [],
        textRecordFile: work.textRecordFile || null,
        contentFile: work.contentFile || null
    };
}

test('DataHub RAG search retrieves author records by structured nationality, era and style metadata', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalAppAuthors = APP_DATA.AUTHOR_DATA;
    const record = {
        id: 'tac-gia-rag-metadata-fixture',
        group: 'ky-tai',
        data: {
            title: 'Chân Dung Tác Giả: Tác giả thử nghiệm',
            nationality: 'Việt Nam',
            era: 'Thế kỷ 19',
            style: ['Lãng mạn'],
            desc: 'Hồ sơ thử nghiệm không nhắc lại các trường metadata.'
        }
    };
    try {
        STATE.GLOBAL_RECORDS = [record];
        STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
        APP_DATA.AUTHOR_DATA = [];
        assert.ok(DataHub.search('tác giả Việt Nam').some(item => item.id === record.id));
        assert.ok(DataHub.search('tác giả thế kỷ 19').some(item => item.id === record.id));
        assert.ok(DataHub.search('phong cách lãng mạn').some(item => item.id === record.id));
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        APP_DATA.AUTHOR_DATA = originalAppAuthors;
        DataHub.clearCache();
    }
});



test('DataHub refuses unsafe or cross-catalogue detail paths before fetch', async () => {
    const original = {
        records: STATE.GLOBAL_RECORDS,
        index: STATE.GLOBAL_INDEX,
        fetch: globalThis.fetch
    };
    const invalidFiles = [
        '../../index.html',
        'van/tac-pham/danh-gia/../../index.html',
        'data/van/tac-gia/tac-gia-other.json',
        'van/tac-pham/danh-gia/%2e%2e/%2e%2e/index.html',
        'tac-pham\\outside.json',
        '/data/van/the-loai/outside.json',
        'https://example.invalid/outside.json'
    ];
    const records = invalidFiles.map((file, index) => ({
        id: 'unsafe-detail-' + index,
        group: 'tinh-hoa',
        data: { title: 'Bản ghi đường dẫn không an toàn ' + index, file }
    }));
    const index = new Map(records.map(record => [record.id, record]));
    let fetchCalls = 0;
    STATE.GLOBAL_RECORDS = records;
    STATE.GLOBAL_INDEX = index;
    globalThis.fetch = async () => {
        fetchCalls += 1;
        return new Response('{}', { status: 200 });
    };
    DataHub.clearCache();
    try {
        for (const record of records) {
            const detail = await DataHub.getDetail(record.id);
            assert.equal(detail, null);
        }
        assert.equal(fetchCalls, 0, 'invalid metadata paths must never be requested');
    } finally {
        STATE.GLOBAL_RECORDS = original.records;
        STATE.GLOBAL_INDEX = original.index;
        globalThis.fetch = original.fetch;
        DataHub.clearCache();
    }
});

test('DataHub accepts category-scoped assessment detail paths inside the matching catalogue', async () => {
    const original = {
        records: STATE.GLOBAL_RECORDS,
        index: STATE.GLOBAL_INDEX,
        fetch: globalThis.fetch
    };
    const record = {
        id: 'safe-nested-work',
        group: 'tinh-hoa',
        data: { title: 'Tác phẩm lồng thư mục', categoryId: 'thi-ca', file: 'van/tac-pham/danh-gia/thi-ca/safe-nested-work.json' }
    };
    STATE.GLOBAL_RECORDS = [record];
    STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
    globalThis.fetch = async url => {
        assert.equal(String(url), './data/van/tac-pham/danh-gia/thi-ca/safe-nested-work.json');
        return new Response(JSON.stringify({ id: record.id, title: record.data.title, content: 'Nội dung chi tiết hợp lệ.' }), { status: 200 });
    };
    DataHub.clearCache();
    try {
        const detail = await DataHub.getDetail(record.id);
        assert.equal(detail.content, 'Nội dung chi tiết hợp lệ.');
    } finally {
        STATE.GLOBAL_RECORDS = original.records;
        STATE.GLOBAL_INDEX = original.index;
        globalThis.fetch = original.fetch;
        DataHub.clearCache();
    }
});

test('DataHub does not resolve duplicate exact titles by catalogue order', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const first = {
        id: 'duplicate-exact-a',
        group: 'tinh-hoa',
        data: { title: 'Truyện trùng nhan đề' }
    };
    const second = {
        id: 'duplicate-exact-b',
        group: 'tinh-hoa',
        data: { title: 'Truyện trùng nhan đề', aliases: ['Một tên gọi khác'] }
    };
    try {
        STATE.GLOBAL_RECORDS = [first, second];
        STATE.GLOBAL_INDEX = new Map([[first.id, first], [second.id, second]]);
        DataHub.clearCache();
        assert.equal(DataHub.resolveIdFromQuery('Truyện trùng nhan đề'), null);
        assert.deepEqual(DataHub.resolveIdFromQuery('Một tên gọi khác'), {
            id: second.id,
            group: second.group
        });
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        DataHub.clearCache();
    }
});

test('DataHub delegates production ranking to the request-scoped Mộc Search adapter', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const record = {
        id: 'moc-search-adapter-fixture',
        group: 'tinh-hoa',
        data: {
            title: 'Tìm kiếm qua Mộc',
            desc: 'Bản ghi kiểm tra adapter.',
            file: 'van/tac-pham/danh-gia/thi-ca/moc-search-adapter-fixture.json',
            contentFile: 'van/tac-pham/van-ban/thi-ca/moc-search-adapter-fixture.json',
            metadataFile: 'van/tac-pham/danh-gia/thi-ca/moc-search-adapter-fixture.json',
            aliases: ['Tên gọi khác'],
            recordKind: 'poem',
            sha256: 'fixture-sha256',
            sourceUrl: 'https://example.org/source'
        }
    };
    const calls = [];
    const mocServices = {
        search: {
            search(query) {
                calls.push(query);
                return [{ id: record.id, group: record.group, score: 777 }];
            }
        }
    };
    try {
        STATE.GLOBAL_RECORDS = [record];
        STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
        DataHub.clearCache();
        const results = DataHub.search('truy vấn adapter', { mocServices });
        assert.deepEqual(calls, ['truy vấn adapter']);
        assert.equal(results.length, 1);
        assert.equal(results[0].id, record.id);
        assert.equal(results[0].score, 777);
        assert.equal(results[0].sourcePath, record.data.file);
        assert.equal(results[0].contentPath, record.data.contentFile);
        assert.equal(results[0].metadataPath, record.data.metadataFile);
        assert.equal(results[0].recordKind, 'poem');
        assert.deepEqual(results[0].aliases, ['Tên gọi khác']);
        assert.equal(results[0].sha256, 'fixture-sha256');
        assert.equal(results[0].sourceUrl, 'https://example.org/source');
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        DataHub.clearCache();
    }
});


test('DataHub author relations exclude disputed and unverified attributions', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const author = { id: 'author-relation-a', group: 'ky-tai', data: { title: 'Tác giả A' } };
    const confirmed = { id: 'work-relation-confirmed', group: 'tinh-hoa', data: { title: 'Tác phẩm đã xác nhận', author: 'Tác giả A', authorId: 'author-relation-a', authorshipStatus: 'verified' } };
    const disputed = { id: 'work-relation-disputed', group: 'tinh-hoa', data: { title: 'Tác phẩm tranh luận', author: 'Tác giả A', authorshipStatus: 'disputed' } };
    const unverified = { id: 'work-relation-unverified', group: 'tinh-hoa', data: { title: 'Tác phẩm chưa xác minh', author: 'Tác giả A', authorshipStatus: 'unverified' } };
    const confirmedRow = addExactWorkPath(confirmed);
    addExactWorkPath(disputed);
    addExactWorkPath(unverified);
    const records = [author, confirmed, disputed, unverified];
    try {
        STATE.GLOBAL_RECORDS = records;
        STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
        APP_DATA.AUTHOR_DATA = [{ id: author.id, title: 'Tác giả A', works: [exactAuthorReverseLink(confirmed)] }];
        APP_DATA.WORKS_DATA = [
            confirmedRow,
            { ...disputed.data, id: disputed.id },
            { ...unverified.data, id: unverified.id }
        ];
        DataHub.clearCache();
        assert.deepEqual(DataHub.getWorksByAuthor('Tác giả A').map(item => item.id), [confirmed.id]);
        assert.deepEqual(DataHub.getWorksByAuthor('Tác phẩm tranh luận'), []);
        assert.deepEqual(DataHub.getWorksByAuthor('Tác phẩm tranh luận'), []);
        assert.deepEqual(DataHub.getGraph(author.id).works.map(item => item.id), [confirmed.id]);
        assert.equal(DataHub.getGraph(disputed.id).author, null);
        assert.equal(DataHub.getGraph(unverified.id).author, null);
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        DataHub.clearCache();
    }
});


test('DataHub entity projection ignores inherited object properties', async () => {
    const original = {
        records: STATE.GLOBAL_RECORDS,
        index: STATE.GLOBAL_INDEX,
        fetch: globalThis.fetch
    };
    const record = {
        id: 'entity-own-fields',
        group: 'tinh-hoa',
        data: { title: 'Bản ghi an toàn', categoryId: 'thi-ca', file: 'van/tac-pham/danh-gia/thi-ca/entity-own-fields.json' }
    };
    STATE.GLOBAL_RECORDS = [record];
    STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
    globalThis.fetch = async () => new Response(JSON.stringify({ id: record.id, title: record.data.title, desc: 'Chi tiết an toàn.' }), { status: 200 });
    DataHub.clearCache();
    try {
        const result = await DataHub.getEntity(record.id, [
            'title', 'desc', 'toString', 'valueOf', 'hasOwnProperty', '__proto__', 'constructor'
        ]);
        assert.equal(result.title, 'Bản ghi an toàn');
        assert.equal(result.desc, 'Chi tiết an toàn.');
        assert.equal(Object.hasOwn(result, 'toString'), false);
        assert.equal(Object.hasOwn(result, 'valueOf'), false);
        assert.equal(Object.hasOwn(result, 'hasOwnProperty'), false);
        assert.equal(Object.hasOwn(result, '__proto__'), false);
        assert.equal(Object.hasOwn(result, 'constructor'), false);
    } finally {
        STATE.GLOBAL_RECORDS = original.records;
        STATE.GLOBAL_INDEX = original.index;
        globalThis.fetch = original.fetch;
        DataHub.clearCache();
    }
});

test('DataHub resolves verified original text only through the exact contentFile ID path', async () => {
    const original = {
        records: STATE.GLOBAL_RECORDS,
        index: STATE.GLOBAL_INDEX,
        fetch: globalThis.fetch
    };
    const id = 'work-content-reference-fixture';
    const contentFile = `van/tac-pham/van-ban/thi-ca/${id}.json`;
    const record = {
        id,
        group: 'tinh-hoa',
        data: {
            id,
            title: 'Tác phẩm có văn bản gốc',
            categoryId: 'thi-ca',
            loai_hinh: 'thi-ca',
            referenceStatus: 'verified',
            contentReferenceStatus: 'verified',
            contentFile
        }
    };
    STATE.GLOBAL_RECORDS = [record];
    STATE.GLOBAL_INDEX = new Map([[id, record]]);
    globalThis.fetch = async url => {
        assert.equal(url, `./data/${contentFile}`);
        return new Response(JSON.stringify({
            id,
            title: record.data.title,
            content: 'Văn bản gốc đã xác minh.',
            verificationStatus: 'verified'
        }), { status: 200 });
    };
    DataHub.clearCache();
    try {
        const result = await DataHub.getWorkContent(id);
        assert.equal(result.id, id);
        assert.equal(result.sourceFile, contentFile);
        assert.equal(result.sourceType, 'original-text');
        assert.equal(result.content, 'Văn bản gốc đã xác minh.');

        globalThis.fetch = async () => new Response(JSON.stringify({
            id: 'wrong-work-id',
            title: record.data.title,
            content: 'Văn bản không khớp ID.',
            verificationStatus: 'verified'
        }), { status: 200 });
        assert.equal(await DataHub.getWorkContent(id), null);
    } finally {
        STATE.GLOBAL_RECORDS = original.records;
        STATE.GLOBAL_INDEX = original.index;
        globalThis.fetch = original.fetch;
        DataHub.clearCache();
    }
});

test('DataHub resolves explicit authorId links before author-name matching', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const author = { id: 'tac-gia-id-primary', group: 'ky-tai', data: { title: 'Chân Dung Tác Giả: Tác giả chuẩn' } };
    const linked = { id: 'work-author-id-primary', group: 'tinh-hoa', data: {
        title: 'Tác phẩm liên kết bằng ID',
        author: 'Tên hiển thị khác',
        authorId: author.id,
        authorshipStatus: 'verified'
    } };
    const wrongNameSameAsAuthor = { id: 'work-author-id-wrong', group: 'tinh-hoa', data: {
        title: 'Tác phẩm chỉ trùng tên',
        author: 'Tác giả chuẩn',
        authorId: 'tac-gia-id-other',
        authorshipStatus: 'verified'
    } };
    const linkedRow = addExactWorkPath(linked);
    const wrongRow = addExactWorkPath(wrongNameSameAsAuthor);
    const records = [author, linked, wrongNameSameAsAuthor];
    try {
        STATE.GLOBAL_RECORDS = records;
        STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
        APP_DATA.AUTHOR_DATA = [{ id: author.id, title: 'Chân Dung Tác Giả: Tác giả chuẩn', works: [exactAuthorReverseLink(linked)] }];
        APP_DATA.WORKS_DATA = [linkedRow, wrongRow];
        DataHub.clearCache();

        assert.equal(DataHub.getGraph(linked.id).author.id, author.id);
        assert.deepEqual(DataHub.getGraph(author.id).works.map(work => work.id), [linked.id]);
        assert.deepEqual(DataHub.getWorksByAuthor(author.id).map(work => work.id), [linked.id]);
        assert.deepEqual(DataHub.getWorksByAuthor(linked.id).map(work => work.id), [linked.id]);
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        DataHub.clearCache();
    }
});

test('DataHub search normalizes whitespace in returned evidence excerpts', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const record = {
        id: 'work-whitespace',
        group: 'tinh-hoa',
        data: {
            title: 'Tác phẩm khoảng trắng',
            desc: 'Một   câu\n\n  có nhiều     khoảng trắng.'
        }
    };
    try {
        STATE.GLOBAL_RECORDS = [record];
        STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
        APP_DATA.WORKS_DATA = [];
        APP_DATA.AUTHOR_DATA = [];
        DataHub.clearCache();
        const result = DataHub.search('Tác phẩm khoảng trắng');
        assert.equal(result.length, 1);
        assert.equal(result[0].content, 'Một câu có nhiều khoảng trắng.');
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        DataHub.clearCache();
    }
});


test('DataHub hydrates the single VDSearchEngine ranking instead of maintaining a second search algorithm', () => {
    const originalSearch = VDSearchEngine.search;
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const record = {
        id: 'moc-search-single-source',
        group: 'tinh-hoa',
        data: {
            title: 'Dấu chân Mộc',
            author: 'Ngọc Thanh',
            desc: 'Dữ liệu thử nghiệm cho hợp đồng tìm kiếm thống nhất.'
        }
    };
    let receivedQuery = '';
    try {
        STATE.GLOBAL_RECORDS = [record];
        STATE.GLOBAL_INDEX = new Map([[record.id, record]]);
        DataHub.clearCache();
        VDSearchEngine.search = query => {
            receivedQuery = query;
            return [{ id: record.id, group: record.group, score: 321 }];
        };

        const results = DataHub.search('Mộc và Ngọc Thanh');
        assert.equal(receivedQuery, 'Mộc và Ngọc Thanh');
        assert.equal(results.length, 1);
        assert.equal(results[0].id, record.id);
        assert.equal(results[0].score, 321);
        assert.equal(results[0].title, 'Dấu chân Mộc');
    } finally {
        VDSearchEngine.search = originalSearch;
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        DataHub.clearCache();
    }
});



test('DataHub recommendation and relationship reads share authorship and bibliographic verification policy', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const originalGenres = APP_DATA.THE_LOAI_DATA;
    APP_DATA.THE_LOAI_DATA = [{ id: 'tho-luc-bat', name: 'Thơ Lục Bát' }];
    const author = { id: 'author-policy-gate', group: 'ky-tai', data: { title: 'Tác giả kiểm thử' } };
    const makeWork = (id, extra = {}) => {
        const record = {
            id,
            group: 'tinh-hoa',
            data: {
                title: id,
                author: 'Tác giả kiểm thử',
                authorId: author.id,
                authorshipStatus: 'verified',
                the_loai: ['Thơ Lục Bát'],
                genreIds: ['tho-luc-bat'],
                cam_xuc: ['trầm lắng'],
                tags: ['thiên nhiên'],
                ...extra
            }
        };
        addExactWorkPath(record);
        return record;
    };
    const verified = makeWork('work-policy-verified', { verificationStatus: 'verified' });
    const disputed = makeWork('work-policy-disputed', {
        authorshipStatus: 'disputed',
        traditionalAttribution: 'Tác giả truyền thống'
    });
    const anonymous = makeWork('work-policy-anonymous', { authorshipStatus: 'anonymous' });
    const coAuthored = makeWork('work-policy-co-authored', {
        authorshipStatus: 'co-authored',
        authors: ['Tác giả kiểm thử', 'Đồng tác giả B']
    });
    const pendingSource = makeWork('work-policy-needs-source', { verificationStatus: 'needs-source' });
    const unreviewedSource = makeWork('work-policy-source-unreviewed', { verificationStatus: 'source-listed-unreviewed' });
    const legacy = makeWork('work-policy-legacy', { verificationStatus: undefined });
    delete legacy.data.verificationStatus;
    const records = [author, verified, disputed, anonymous, coAuthored, pendingSource, unreviewedSource, legacy];

    try {
        STATE.GLOBAL_RECORDS = records;
        STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
        APP_DATA.AUTHOR_DATA = [{
            id: author.id,
            title: 'Tác giả kiểm thử',
            works: [exactAuthorReverseLink(verified), exactAuthorReverseLink(legacy)]
        }];
        APP_DATA.WORKS_DATA = records.slice(1).map(record => ({ ...record.data, id: record.id }));
        DataHub.clearCache();

        const expectedDiscoverable = [verified.id, disputed.id, anonymous.id, coAuthored.id, legacy.id];
        assert.deepEqual(
            DataHub.getWorksByMood('trầm lắng').map(work => work.id),
            expectedDiscoverable
        );
        assert.deepEqual(
            DataHub.getWorksByTag('thiên nhiên').map(work => work.id),
            expectedDiscoverable
        );
        assert.deepEqual(
            DataHub.getWorksByGenre('Thơ Lục Bát').map(work => work.id),
            expectedDiscoverable
        );

        // Author-work links require a confirmed authorship relation; disputed
        // works remain discoverable elsewhere with qualified attribution.
        assert.deepEqual(
            DataHub.getWorksByAuthor('Tác giả kiểm thử').map(work => work.id),
            [verified.id, legacy.id]
        );
        assert.deepEqual(
            DataHub.getGraph(author.id).works.map(work => work.id),
            [verified.id, legacy.id]
        );
        // Anonymous and co-authored works remain discoverable, but neither is
        // represented as a verified single-author relationship.
        assert.equal(DataHub.getGraph(anonymous.id).author, null);
        assert.equal(DataHub.getGraph(coAuthored.id).author, null);
        assert.deepEqual(DataHub.getWorksByAuthor(anonymous.id), []);
        assert.deepEqual(DataHub.getWorksByAuthor(coAuthored.id), []);

        // Related works keep disputed records discoverable, but do not present
        // explicitly unverified bibliographic records as established works.
        assert.deepEqual(
            DataHub.getGraph(verified.id).relatedWorks.map(work => work.id),
            [disputed.id, anonymous.id, coAuthored.id, legacy.id]
        );
        assert.equal(DataHub.getGraph(pendingSource.id).author, null);
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        APP_DATA.THE_LOAI_DATA = originalGenres;
        DataHub.clearCache();
    }
});

test('DataHub getEntity rejects prototype-sensitive projection keys from metadata', async () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const id = 'data-hub-prototype-field-fixture';
    const data = JSON.parse('{"title":"Bản ghi an toàn","__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}}}');
    const record = { id, group: 'tinh-hoa', data };

    try {
        STATE.GLOBAL_RECORDS = [record];
        STATE.GLOBAL_INDEX = new Map([[id, record]]);
        DataHub.clearCache();

        const result = await DataHub.getEntity(id, ['title', '__proto__', 'constructor', 'prototype']);
        assert.equal(result.title, 'Bản ghi an toàn');
        assert.equal(Object.getPrototypeOf(result), Object.prototype);
        assert.equal(Object.hasOwn(result, '__proto__'), false);
        assert.equal(Object.hasOwn(result, 'constructor'), false);
        assert.equal(Object.hasOwn(result, 'prototype'), false);
        assert.equal(Object.prototype.polluted, undefined);
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        DataHub.clearCache();
    }
});

test('DataHub separates confirmed works from disputed, unverified, curated and collective author relations', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const author = {
        id: 'author-relation-categories',
        group: 'ky-tai',
        data: { title: 'Chân Dung Tác Giả: Tác giả phân loại quan hệ' }
    };
    const makeWork = (id, extra = {}) => {
        const record = {
            id,
            group: 'tinh-hoa',
            data: { title: id, author: 'Tác giả phân loại quan hệ', ...extra }
        };
        addExactWorkPath(record);
        return record;
    };
    const direct = makeWork('relation-direct', {
        authorId: author.id,
        authorshipStatus: 'verified'
    });
    const disputed = makeWork('relation-disputed', {
        author: 'Tác giả phân loại quan hệ',
        traditionalAttributionId: author.id,
        authorshipStatus: 'disputed'
    });
    const unverified = makeWork('relation-unverified', {
        author: 'Tác giả phân loại quan hệ',
        attributionCandidateId: author.id,
        authorshipStatus: 'unverified'
    });
    const collection = makeWork('relation-collection', {
        author: 'Tuyển chọn tác phẩm của tác giả phân loại quan hệ',
        authorSubjectId: author.id,
        recordType: 'collection'
    });
    const collective = makeWork('relation-collective', {
        author: 'Dân gian',
        collectiveAuthorId: author.id,
        authorshipStatus: 'anonymous'
    });
    const records = [author, direct, disputed, unverified, collection, collective];

    try {
        STATE.GLOBAL_RECORDS = records;
        STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
        APP_DATA.AUTHOR_DATA = [{
            ...author,
            works: [exactAuthorReverseLink(direct)],
            attributedWorks: [exactAuthorReverseLink(disputed, 'traditionalAttributionId')],
            unverifiedAttributions: [exactAuthorReverseLink(unverified, 'attributionCandidateId')],
            collections: [exactAuthorReverseLink(collection, 'authorSubjectId')],
            collectiveWorks: [exactAuthorReverseLink(collective, 'collectiveAuthorId')]
        }];
        APP_DATA.WORKS_DATA = records.slice(1).map(record => ({ ...record.data, id: record.id }));
        DataHub.clearCache();

        const graph = DataHub.getGraph(author.id);
        assert.deepEqual(graph.works.map(work => work.id), [direct.id]);
        assert.deepEqual(graph.attributedWorks.map(work => work.id), [disputed.id]);
        assert.deepEqual(graph.unverifiedAttributions.map(work => work.id), [unverified.id]);
        assert.deepEqual(graph.collections.map(work => work.id), [collection.id]);
        assert.deepEqual(graph.collectiveWorks.map(work => work.id), [collective.id]);

        // The legacy single-author API remains strict: other relation kinds
        // are available on the graph but are never returned as confirmed works.
        assert.deepEqual(DataHub.getWorksByAuthor(author.id).map(work => work.id), [direct.id]);
        assert.deepEqual(DataHub.getWorksByAuthor(disputed.id), []);
        assert.deepEqual(DataHub.getWorksByAuthor(unverified.id), []);
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        DataHub.clearCache();
    }
});

test('DataHub resolves work-side disputed, unverified, collective, collection and excerpt relations distinctly', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const author = { id: 'author-side-author', group: 'ky-tai', data: { title: 'Chân Dung Tác Giả: Tác giả A' } };
    const collectiveAuthor = { id: 'author-side-collective', group: 'ky-tai', data: { title: 'Nhiều tác giả' } };
    const disputedWork = { id: 'work-side-disputed', group: 'tinh-hoa', data: {
        title: 'Tác phẩm tranh luận', author: 'Tác giả A',
        traditionalAttributionId: author.id, authorshipStatus: 'disputed'
    } };
    const unverifiedWork = { id: 'work-side-unverified', group: 'tinh-hoa', data: {
        title: 'Tác phẩm chưa xác minh', author: 'Tác giả A',
        attributionCandidateId: author.id, authorshipStatus: 'unverified'
    } };
    const collectiveWork = { id: 'work-side-collective', group: 'tinh-hoa', data: {
        title: 'Tác phẩm tập thể', author: 'Dân gian',
        collectiveAuthorId: collectiveAuthor.id, authorshipStatus: 'anonymous'
    } };
    const collectionWork = { id: 'work-side-collection', group: 'tinh-hoa', data: {
        title: 'Tuyển chọn của tác giả A', author: 'Tuyển chọn tác phẩm của Tác giả A',
        authorSubjectId: author.id, recordType: 'collection'
    } };
    const sourceWork = { id: 'work-side-source', group: 'tinh-hoa', data: {
        title: 'Tác phẩm gốc', author: 'Tác giả A', authorId: author.id,
        authorshipStatus: 'verified'
    } };
    const excerptWork = { id: 'work-side-excerpt', group: 'tinh-hoa', data: {
        title: 'Đoạn trích', author: 'Tác giả A', authorId: author.id,
        sourceWorkId: sourceWork.id, authorshipStatus: 'verified'
    } };
    const records = [author, collectiveAuthor, disputedWork, unverifiedWork, collectiveWork, collectionWork, sourceWork, excerptWork];
    const works = records.filter(record => record.group === 'tinh-hoa').map(record => ({ ...record.data, id: record.id }));

    try {
        STATE.GLOBAL_RECORDS = records;
        STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
        APP_DATA.AUTHOR_DATA = [author, collectiveAuthor];
        APP_DATA.WORKS_DATA = works;
        DataHub.clearCache();

        const disputedGraph = DataHub.getGraph(disputedWork.id);
        assert.deepEqual(disputedGraph.attributedAuthors.map(item => item.id), [author.id]);
        assert.equal(disputedGraph.author, null);

        const unverifiedGraph = DataHub.getGraph(unverifiedWork.id);
        assert.deepEqual(unverifiedGraph.candidateAuthors.map(item => item.id), [author.id]);
        assert.equal(unverifiedGraph.author, null);

        const collectiveGraph = DataHub.getGraph(collectiveWork.id);
        assert.deepEqual(collectiveGraph.collectiveAuthors.map(item => item.id), [collectiveAuthor.id]);
        assert.equal(collectiveGraph.author, null);

        const collectionGraph = DataHub.getGraph(collectionWork.id);
        assert.deepEqual(collectionGraph.collectionSubjects.map(item => item.id), [author.id]);
        assert.equal(collectionGraph.author, null);

        assert.equal(DataHub.getGraph(excerptWork.id).sourceWork.id, sourceWork.id);
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        DataHub.clearCache();
    }
});


test('DataHub resolves exact source, metadata and content paths through one canonical record ID', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const id = 'work-exact-path-resolution';
    const record = {
        id,
        group: 'tinh-hoa',
        data: {
            title: 'Tác phẩm định tuyến theo đường dẫn',
            file: `van/tac-pham/danh-gia/thi-ca/${id}.json`,
            metadataFile: `van/tac-pham/danh-gia/thi-ca/${id}.json`,
            contentFile: `van/tac-pham/van-ban/thi-ca/${id}.json`
        }
    };
    try {
        STATE.GLOBAL_RECORDS = [record];
        STATE.GLOBAL_INDEX = new Map([[id, record]]);
        DataHub.clearCache();

        assert.deepEqual(DataHub.resolveIdFromPath(`data/${record.data.file}`), {
            id,
            group: 'tinh-hoa',
            matchedPath: record.data.file,
            pathKind: 'source'
        });
        assert.deepEqual(DataHub.resolveIdFromPath(record.data.contentFile.replaceAll('/', String.fromCharCode(92))), {
            id,
            group: 'tinh-hoa',
            matchedPath: record.data.contentFile,
            pathKind: 'content'
        });
        assert.deepEqual(DataHub.resolveIdFromPath(`Đọc văn bản tại data/${record.data.contentFile}`), {
            id,
            group: 'tinh-hoa',
            matchedPath: record.data.contentFile,
            pathKind: 'content'
        }, 'a full exact path embedded in a natural-language request must resolve');
        assert.equal(DataHub.resolveIdFromPath(`${id}.json`), null, 'basename-only matches are not exact paths');
        assert.equal(DataHub.resolveIdFromPath('../' + record.data.file), null, 'path traversal is rejected');
        assert.equal(DataHub.resolveIdFromPath('/' + record.data.file), null, 'absolute paths are rejected');

        const duplicate = {
            id: 'work-exact-path-duplicate',
            group: 'tinh-hoa',
            data: { title: 'Bản ghi trùng đường dẫn', file: record.data.file }
        };
        STATE.GLOBAL_RECORDS = [record, duplicate];
        STATE.GLOBAL_INDEX = new Map([[id, record], [duplicate.id, duplicate]]);
        DataHub.clearCache();
        assert.equal(DataHub.resolveIdFromPath(record.data.file), null, 'ambiguous paths remain unresolved');
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        DataHub.clearCache();
    }
});
