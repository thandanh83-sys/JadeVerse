import test from 'node:test';
import assert from 'node:assert/strict';

import { STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';

test('getWorkContent reads only the dedicated verified contentFile, not textRecordFile metadata', async t => {
    const id = 'work-content-routing-regression';
    const title = 'Tác phẩm kiểm thử';
    const textRecordFile = 'van/tac-pham/van-ban/thi-ca/work-content-routing-metadata.json';
    const contentFile = 'van/tac-pham/van-ban/thi-ca/work-content-routing-original.json';

    const previousIndex = STATE.GLOBAL_INDEX;
    const previousRecords = STATE.GLOBAL_RECORDS;
    const previousFetch = globalThis.fetch;

    t.after(() => {
        STATE.GLOBAL_INDEX = previousIndex;
        STATE.GLOBAL_RECORDS = previousRecords;
        globalThis.fetch = previousFetch;
    });

    const work = {
        id,
        title,
        file: 'van/tac-pham/danh-gia/thi-ca/work-content-routing-regression.json',
        categoryId: 'thi-ca',
        loai_hinh: 'thi-ca',
        referenceStatus: 'verified',
        contentReferenceStatus: 'verified',
        textRecordFile,
        contentFile
    };

    STATE.GLOBAL_INDEX = new Map([
        [id, { id, group: 'tinh-hoa', data: work }]
    ]);
    STATE.GLOBAL_RECORDS = [
        { id, group: 'tinh-hoa', data: work }
    ];

    const requests = [];
    globalThis.fetch = async url => {
        const requestUrl = String(url);
        requests.push(requestUrl);

        if (requestUrl === './data/' + textRecordFile) {
            return {
                ok: true,
                json: async () => ({
                    id,
                    title,
                    content: null,
                    verificationStatus: 'metadata_only_pending_text_verification'
                })
            };
        }

        if (requestUrl === './data/' + contentFile) {
            return {
                ok: true,
                json: async () => ({
                    id,
                    title,
                    content: 'Nguyên văn đã được xác minh.',
                    verificationStatus: 'verified'
                })
            };
        }

        return { ok: false, status: 404 };
    };

    const result = await DataHub.getWorkContent(id);

    assert.deepEqual(requests, ['./data/' + contentFile]);
    assert.equal(result?.id, id);
    assert.equal(result?.content, 'Nguyên văn đã được xác minh.');
    assert.equal(result?.sourceFile, contentFile);
    assert.equal(result?.sourceType, 'original-text');
});
