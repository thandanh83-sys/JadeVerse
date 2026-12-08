import test from 'node:test';
import assert from 'node:assert/strict';
import { DataHub } from '../js/network/data-hub.js';
import { clearAccordionContent, ensureAccordionContent } from '../js/render.js';

function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
}

test('a stale accordion request cannot clear or overwrite a newer request', async () => {
    const original = {
        getDetail: DataHub.getDetail,
        getMetadata: DataHub.getMetadata,
        getGraph: DataHub.getGraph
    };
    const requests = [];
    const item = { id: 'work-race-test', title: 'Tác phẩm thử nghiệm' };
    const content = {
        dataset: {},
        innerHTML: '',
        querySelector: () => null,
        replaceChildren() { this.innerHTML = ''; }
    };
    const details = {
        dataset: { id: item.id, group: 'tinh-hoa' },
        isConnected: true,
        open: true,
        querySelector: () => content
    };

    DataHub.getMetadata = () => ({ id: item.id, group: 'tinh-hoa', data: item });
    DataHub.getGraph = () => ({ author: null, works: [], relatedWorks: [] });
    DataHub.getDetail = (_id, { signal } = {}) => {
        const request = deferred();
        requests.push({ ...request, signal });
        return request.promise;
    };

    try {
        const staleRequest = ensureAccordionContent(details);
        // Mộc's async invocation gateway schedules service execution in a microtask.
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(requests.length, 1);
        assert.equal(content.dataset.loading, 'true');

        clearAccordionContent(details);
        assert.equal(requests[0].signal.aborted, true);
        assert.equal(content.dataset.loading, undefined);

        const currentRequest = ensureAccordionContent(details);
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(requests.length, 2);
        assert.equal(content.dataset.loading, 'true');

        // Simulate a fetch implementation that resolves despite abort.
        requests[0].resolve({ content: 'Nội dung cũ không được hiển thị.' });
        await staleRequest;
        assert.equal(content.dataset.loading, 'true');
        assert.equal(content.dataset.contentLoaded, undefined);
        assert.doesNotMatch(content.innerHTML, /Nội dung cũ/);

        requests[1].resolve({ content: '' });
        await currentRequest;
        assert.equal(content.dataset.loading, undefined);
        assert.equal(content.dataset.contentLoaded, 'true');
        assert.match(content.innerHTML, /đang được Văn Đạo hiệu đính/);
    } finally {
        DataHub.getDetail = original.getDetail;
        DataHub.getMetadata = original.getMetadata;
        DataHub.getGraph = original.getGraph;
    }
});
