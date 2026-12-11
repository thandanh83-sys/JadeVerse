import test from 'node:test';
import assert from 'node:assert/strict';
import { DictionaryDB } from '../js/network/dictionary-db.js';

function createMemoryDatabase(initialRecords = []) {
    const records = new Map(initialRecords.map(record => [record.id, record]));
    const store = {
        clear() { records.clear(); },
        put(record) { records.set(record.id, record); },
        index() {
            return {
                getAll(key) {
                    const request = {};
                    queueMicrotask(() => {
                        request.result = [...records.values()].filter(record => record.normalized === key);
                        request.onsuccess?.({ target: request });
                    });
                    return request;
                }
            };
        },
        openCursor() {
            const request = {};
            const values = [...records.values()];
            let index = 0;
            const emit = () => {
                const value = values[index];
                request.result = value ? {
                    value,
                    continue() { index += 1; queueMicrotask(emit); }
                } : null;
                request.onsuccess?.({ target: request });
            };
            queueMicrotask(emit);
            return request;
        }
    };
    return {
        records,
        db: {
            transaction() {
                const tx = { objectStore: () => store };
                queueMicrotask(() => tx.oncomplete?.());
                return tx;
            }
        }
    };
}

test('DictionaryDB normalizes Vietnamese diacritics on import and query', async () => {
    const original = DictionaryDB.db;
    const memory = createMemoryDatabase();
    DictionaryDB.db = memory.db;
    try {
        const count = await DictionaryDB.importData({
            'Nhân sinh': { mean: 'Cuộc đời và đời sống con người.' },
            'Hồng trần': { mean: 'Cõi đời trần tục.' }
        });
        assert.equal(count, 2);
        assert.equal(memory.records.get('han_viet_Nhân sinh').normalized, 'nhan sinh');
        const exact = await DictionaryDB.getExact('NHÂN SINH');
        assert.equal(exact.keyword, 'Nhân sinh');
        const partial = await DictionaryDB.searchPartial('hong tran', 5);
        assert.equal(partial[0].keyword, 'Hồng trần');
    } finally {
        DictionaryDB.db = original;
    }
});

test('DictionaryDB can still find legacy IndexedDB rows with accent-preserving normalized values', async () => {
    const original = DictionaryDB.db;
    const memory = createMemoryDatabase([{
        id: 'legacy-han-viet',
        keyword: 'Nhân sinh',
        normalized: 'nhân sinh',
        mean: 'Cuộc đời và đời sống con người.'
    }]);
    DictionaryDB.db = memory.db;
    try {
        const exact = await DictionaryDB.getExact('nhan sinh');
        assert.equal(exact.id, 'legacy-han-viet');
        const partial = await DictionaryDB.searchPartial('nhan sinh', 5);
        assert.equal(partial[0].id, 'legacy-han-viet');
    } finally {
        DictionaryDB.db = original;
    }
});
