import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA, STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';

test('DataHub lists allowlisted data sets and loaded states', () => {
    const summary = DataHub.getExtractionDatasetSummary();
    assert.ok(Array.isArray(summary));
    assert.ok(summary.some(item => item.dataset === 'works'));
    assert.ok(summary.some(item => item.dataset === 'authors'));
    assert.ok(summary.every(item => Number.isInteger(item.count) && item.count >= 0));
});

test('DataHub filters, projects and paginates records without mutating APP_DATA', () => {
    const original = APP_DATA.WORKS_DATA;
    try {
        APP_DATA.WORKS_DATA = [
            { id: 'work-1', title: 'Truyện Kiều', author: 'Nguyễn Du', tags: ['truyện thơ'] },
            { id: 'work-2', title: 'Lục Vân Tiên', author: 'Nguyễn Đình Chiểu' }
        ];
        const result = DataHub.extractRecords('works', {
            query: 'nguyễn du', fields: ['id', 'title', 'author'], limit: 1
        });
        assert.equal(result.ok, true);
        assert.equal(result.total, 1);
        assert.deepEqual(result.records, [{ id: 'work-1', title: 'Truyện Kiều', author: 'Nguyễn Du' }]);
        result.records[0].title = 'changed-copy';
        assert.equal(APP_DATA.WORKS_DATA[0].title, 'Truyện Kiều');
        assert.equal(DataHub.extractRecords('works', { limit: 1, offset: 1 }).records[0].id, 'work-2');
    } finally {
        APP_DATA.WORKS_DATA = original;
    }
});

test('DataHub extracts catalogue records by ID and does not invent missing records', () => {
    const original = APP_DATA.AUTHOR_DATA;
    try {
        APP_DATA.AUTHOR_DATA = [{ id: 'author-1', title: 'Nguyễn Du', works: ['work-1'] }];
        assert.equal(DataHub.extractRecordById('authors', 'author-1').found, true);
        const missing = DataHub.extractRecordById('authors', 'unknown');
        assert.equal(missing.found, false);
        assert.equal(missing.record, null);
    } finally {
        APP_DATA.AUTHOR_DATA = original;
    }
});

test('DataHub extracts detail by ID and reports fields that are absent', async () => {
    const previous = STATE.GLOBAL_INDEX;
    const previousRecords = STATE.GLOBAL_RECORDS;
    const id = 'extraction-detail-fixture';
    try {
        const record = { id, group: 'triet-thuyet', data: { id, title: 'Chi tiết', content: 'Nội dung fixture.' } };
        STATE.GLOBAL_RECORDS = [record];
        STATE.GLOBAL_INDEX = new Map([[id, record]]);
        const full = await DataHub.extractDetailById(id);
        assert.equal(full.ok, true);
        assert.equal(full.record.content, 'Nội dung fixture.');
        const projected = await DataHub.extractDetailById(id, ['title', 'missingField']);
        assert.deepEqual(projected.record, { title: 'Chi tiết' });
        assert.deepEqual(projected.missingFields, ['missingField']);
        assert.equal((await DataHub.extractDetailById('unknown')).code, 'RECORD_NOT_FOUND');
    } finally {
        STATE.GLOBAL_INDEX = previous;
        STATE.GLOBAL_RECORDS = previousRecords;
    }
});

test('DataHub detects invalid record shapes, missing IDs and duplicate IDs', () => {
    const result = DataHub.validateExtractedRecords([
        { id: 'x' }, { id: 'x' }, { title: 'missing id' }, null
    ]);
    assert.equal(result.ok, false);
    assert.deepEqual(result.duplicateIds, ['x']);
    assert.deepEqual(result.missingIdIndexes, [2]);
    assert.deepEqual(result.invalidIndexes, [3]);
});

test('DataHub rejects unknown datasets and malformed extraction options', () => {
    assert.equal(DataHub.extractRecords('filesystem', {}).code, 'UNKNOWN_DATASET');
    assert.equal(DataHub.extractRecords('works', { fields: '__proto__' }).code, 'INVALID_FIELDS');
    assert.equal(DataHub.extractRecords('works', { limit: 0 }).code, 'INVALID_PAGINATION');
    assert.equal(DataHub.validateExtractedRecords({}).code, 'RECORDS_MUST_BE_ARRAY');
});
