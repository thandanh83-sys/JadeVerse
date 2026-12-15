import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';
import { normalizeRouteText } from '../js/utils.js';

const datasets = [
    ['van/tu-lieu/ly-thuyet.json', 'triet-thuyet'],
    ['van/tac-gia/danh-muc.json', 'ky-tai'],
    ['van/tac-pham/danh-muc.json', 'tinh-hoa'],
    ['van/the-loai/tu-dien-the-loai.json', 'the-loai']
];

function loadSearchCorpus() {
    return datasets.flatMap(([filename, group]) => {
        const records = JSON.parse(readFileSync(
            new URL('../data/' + filename, import.meta.url),
            'utf8'
        ));
        assert.ok(Array.isArray(records), filename + ' must contain a JSON array');
        return records
            .filter(item => item && item.referenceStatus !== 'blocked' && typeof item === 'object' && !Array.isArray(item)
                && typeof item.id === 'string' && item.id.trim()
                && (typeof item.title === 'string' && item.title.trim()
                    || typeof item.name === 'string' && item.name.trim()))
            .map(item => ({
                key: group + ':' + item.id,
                id: item.id,
                group,
                type: group,
                data: item
            }));
    });
}

test('Search regression matrix: every indexed record is discoverable by exact and accentless title', async t => {
    const records = loadSearchCorpus();
    assert.ok(records.length > 200,
        'The regression matrix must cover more than 200 real indexed records');
    assert.equal(new Set(records.map(record => record.key)).size, records.length,
        'Composite record keys must be unique across the search corpus');

    const originalRecords = STATE.GLOBAL_RECORDS;
    const originalIndex = STATE.GLOBAL_INDEX;
    const originalIndexByKey = STATE.GLOBAL_INDEX_BY_KEY;

    STATE.GLOBAL_RECORDS = records;
    STATE.GLOBAL_INDEX = new Map();
    STATE.GLOBAL_INDEX_BY_KEY = new Map();
    for (const record of records) {
        STATE.GLOBAL_INDEX_BY_KEY.set(record.key, record);
        if (!STATE.GLOBAL_INDEX.has(record.id)) STATE.GLOBAL_INDEX.set(record.id, record);
    }
    DataHub.clearCache();

    try {
        for (const record of records) {
            const title = record.data.title || record.data.name;
            const cases = [
                ['exact-title', title],
                ['accentless-title', normalizeRouteText(title)]
            ];

            for (const [caseName, query] of cases) {
                await t.test(caseName + ':' + record.group + ':' + record.id, () => {
                    const results = DataHub.search(query);
                    assert.ok(
                        results.some(result => result.id === record.id),
                        'Expected record ' + record.id + ' (' + record.group
                            + ') for query: ' + query
                    );
                });
            }
        }
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
        STATE.GLOBAL_INDEX = originalIndex;
        STATE.GLOBAL_INDEX_BY_KEY = originalIndexByKey;
        DataHub.clearCache();
    }
});
