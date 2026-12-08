import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA, STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';
import { VDSearchEngine } from '../js/search.js';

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


test('DataHub delegates production ranking to the request-scoped Mộc Search adapter', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const record = {
        id: 'moc-search-adapter-fixture',
        group: 'tinh-hoa',
        data: { title: 'Tìm kiếm qua Mộc', desc: 'Bản ghi kiểm tra adapter.' }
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
    const confirmed = { id: 'work-relation-confirmed', group: 'tinh-hoa', data: { title: 'Tác phẩm đã xác nhận', author: 'Tác giả A', authorshipStatus: 'verified' } };
    const disputed = { id: 'work-relation-disputed', group: 'tinh-hoa', data: { title: 'Tác phẩm tranh luận', author: 'Tác giả A', authorshipStatus: 'disputed' } };
    const unverified = { id: 'work-relation-unverified', group: 'tinh-hoa', data: { title: 'Tác phẩm chưa xác minh', author: 'Tác giả A', authorshipStatus: 'unverified' } };
    const records = [author, confirmed, disputed, unverified];
    try {
        STATE.GLOBAL_RECORDS = records;
        STATE.GLOBAL_INDEX = new Map(records.map(record => [record.id, record]));
        APP_DATA.AUTHOR_DATA = [{ id: author.id, title: 'Tác giả A' }];
        APP_DATA.WORKS_DATA = [
            { id: confirmed.id, title: 'Tác phẩm đã xác nhận', author: 'Tác giả A', authorshipStatus: 'verified' },
            { id: disputed.id, title: 'Tác phẩm tranh luận', author: 'Tác giả A', authorshipStatus: 'disputed' },
            { id: unverified.id, title: 'Tác phẩm chưa xác minh', author: 'Tác giả A', authorshipStatus: 'unverified' }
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
