import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA, STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';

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
