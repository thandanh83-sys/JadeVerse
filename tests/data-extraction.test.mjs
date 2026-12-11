import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA, STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';

test('DataHub exposes an allowlisted summary of currently loaded extraction datasets', () => {
    const summary = DataHub.getExtractionDatasetSummary();
    assert.ok(Array.isArray(summary));
    assert.ok(summary.some(item => item.dataset === 'works'));
    assert.ok(summary.some(item => item.dataset === 'authors'));
    assert.ok(summary.every(item => Number.isInteger(item.count) && item.count >= 0));
});

test('DataHub extracts matching records with field projection and bounded pagination without mutating source data', () => {
    const original = APP_DATA.WORKS_DATA;
    try {
        APP_DATA.WORKS_DATA = [
            { id: 'work-1', title: 'Truyện Kiều', author: 'Nguyễn Du', tags: ['truyện thơ'], internal: { source: 'catalog' } },
            { id: 'work-2', title: 'Lục Vân Tiên', author: 'Nguyễn Đình Chiểu' },
            null,
            'not-a-record'
        ];

        const result = DataHub.extractRecords('works', {
            query: 'nguyễn du',
            fields: ['id', 'title', 'author'],
            limit: 1
        });
        assert.equal(result.ok, true);
        assert.equal(result.total, 1);
        assert.equal(result.returned, 1);
        assert.deepEqual(result.records, [
            { id: 'work-1', title: 'Truyện Kiều', author: 'Nguyễn Du' }
        ]);

        result.records[0].title = 'Changed copy';
        assert.equal(APP_DATA.WORKS_DATA[0].title, 'Truyện Kiều');

        const page = DataHub.extractRecords('works', { limit: 1, offset: 1 });
        assert.equal(page.records[0].id, 'work-2');
        assert.equal(page.truncated, false);
    } finally {
        APP_DATA.WORKS_DATA = original;
    }
});

test('DataHub extracts a single record by its existing ID and does not invent missing records', () => {
    const original = APP_DATA.AUTHOR_DATA;
    try {
        APP_DATA.AUTHOR_DATA = [
            { id: 'author-1', title: 'Nguyễn Du', works: ['work-1'] }
        ];
        const found = DataHub.extractRecordById('authors', 'author-1');
        const missing = DataHub.extractRecordById('authors', 'unknown-author');
        assert.equal(found.found, true);
        assert.deepEqual(found.record, { id: 'author-1', title: 'Nguyễn Du', works: ['work-1'] });
        assert.equal(missing.found, false);
        assert.equal(missing.record, null);
    } finally {
        APP_DATA.AUTHOR_DATA = original;
    }
});

test('DataHub extracts fields from a detail record by ID while reporting unavailable fields', async () => {
    const previousIndex = STATE.GLOBAL_INDEX;
    const id = 'data-extraction-detail-fixture';
    try {
        STATE.GLOBAL_INDEX = new Map([
            [id, {
                id,
                group: 'triet-thuyet',
                data: { id, title: 'Fixture detail', author: 'Fixture author', content: 'Verified fixture content.' }
            }]
        ]);
        const full = await DataHub.extractDetailById(id);
        assert.equal(full.ok, true);
        assert.equal(full.group, 'triet-thuyet');
        assert.equal(full.record.content, 'Verified fixture content.');

        const projected = await DataHub.extractDetailById(id, ['title', 'notPresent']);
        assert.equal(projected.ok, true);
        assert.deepEqual(projected.record, { title: 'Fixture detail' });
        assert.deepEqual(projected.missingFields, ['notPresent']);

        const missing = await DataHub.extractDetailById('unknown-detail-fixture');
        assert.equal(missing.ok, false);
        assert.equal(missing.code, 'RECORD_NOT_FOUND');
    } finally {
        STATE.GLOBAL_INDEX = previousIndex;
    }
});

test('DataHub validates extracted record shapes, IDs and duplicates', () => {
    const result = DataHub.validateExtractedRecords([
        { id: 'record-1' },
        { id: 'record-1' },
        { title: 'Missing identifier' },
        null
    ]);
    assert.equal(result.ok, false);
    assert.deepEqual(result.invalidIndexes, [3]);
    assert.deepEqual(result.missingIdIndexes, [2]);
    assert.deepEqual(result.duplicateIds, ['record-1']);
});

test('DataHub rejects unknown datasets and malformed extraction options', () => {
    assert.equal(DataHub.extractRecords('filesystem', {}).code, 'UNKNOWN_DATASET');
    assert.equal(DataHub.extractRecords('works', { fields: '__proto__' }).code, 'INVALID_FIELDS');
    assert.equal(DataHub.extractRecords('works', { limit: 0 }).code, 'INVALID_PAGINATION');
    assert.equal(DataHub.validateExtractedRecords({}).code, 'RECORDS_MUST_BE_ARRAY');
});
