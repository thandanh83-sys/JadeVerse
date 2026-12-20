import test from 'node:test';
import assert from 'node:assert/strict';

import { STATE } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';

test('getWorkContent reads a verified contentFile at the exact work ID path', async t => {
    const id = 'work-content-routing-regression';
    const title = 'Tác phẩm kiểm thử';
    const contentFile = `van/tac-pham/van-ban/thi-ca/${id}.json`;

    const previousIndex = STATE.GLOBAL_INDEX;
    const previousRecords = STATE.GLOBAL_RECORDS;
    const previousFetch = globalThis.fetch;

    t.after(() => {
        STATE.GLOBAL_INDEX = previousIndex;
        STATE.GLOBAL_RECORDS = previousRecords;
        globalThis.fetch = previousFetch;
        DataHub.clearCache();
    });

    const work = {
        id,
        title,
        file: `van/tac-pham/danh-gia/thi-ca/${id}.json`,
        categoryId: 'thi-ca',
        loai_hinh: 'thi-ca',
        referenceStatus: 'verified',
        contentReferenceStatus: 'verified',
        contentFile
    };

    const record = { id, group: 'tinh-hoa', data: work };
    STATE.GLOBAL_INDEX = new Map([[id, record]]);
    STATE.GLOBAL_RECORDS = [record];

    const requests = [];
    globalThis.fetch = async url => {
        const requestUrl = String(url);
        requests.push(requestUrl);
        if (requestUrl !== './data/' + contentFile) {
            return { ok: false, status: 404 };
        }
        return {
            ok: true,
            json: async () => ({
                id,
                title,
                content: 'Nguyên văn đã được xác minh.',
                verificationStatus: 'verified'
            })
        };
    };

    DataHub.clearCache();
    const result = await DataHub.getWorkContent(id);

    assert.deepEqual(requests, ['./data/' + contentFile]);
    assert.equal(result?.id, id);
    assert.equal(result?.content, 'Nguyên văn đã được xác minh.');
    assert.equal(result?.sourceFile, contentFile);
    assert.equal(result?.sourceType, 'original-text');
});

test('getWorkContent never treats textRecordFile metadata as original text', async t => {
    const id = 'work-metadata-only-regression';
    const textRecordFile = `van/tac-pham/van-ban/thi-ca/${id}.json`;
    const previousIndex = STATE.GLOBAL_INDEX;
    const previousRecords = STATE.GLOBAL_RECORDS;
    const previousFetch = globalThis.fetch;

    t.after(() => {
        STATE.GLOBAL_INDEX = previousIndex;
        STATE.GLOBAL_RECORDS = previousRecords;
        globalThis.fetch = previousFetch;
        DataHub.clearCache();
    });

    const record = {
        id,
        group: 'tinh-hoa',
        data: {
            id,
            title: 'Tác phẩm chỉ có metadata',
            categoryId: 'thi-ca',
            loai_hinh: 'thi-ca',
            referenceStatus: 'verified',
            contentReferenceStatus: 'metadata-only-pending-text-verification',
            textRecordFile
        }
    };
    STATE.GLOBAL_INDEX = new Map([[id, record]]);
    STATE.GLOBAL_RECORDS = [record];

    let fetchCalled = false;
    globalThis.fetch = async () => {
        fetchCalled = true;
        throw new Error('Metadata must not be fetched as original text.');
    };

    DataHub.clearCache();
    assert.equal(await DataHub.getWorkContent(id), null);
    assert.equal(fetchCalled, false);
});
