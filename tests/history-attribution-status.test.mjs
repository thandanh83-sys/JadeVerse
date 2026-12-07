import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_DATA } from '../js/config.js';
import { DataHub } from '../js/network/data-hub.js';
import { HistoryCapability } from '../js/ai/capabilities/history.js';

test('HistoryCapability does not treat disputed attribution as confirmed author-work evidence', async () => {
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const originalResolve = DataHub.resolveIdFromQuery;
    const originalMetadata = DataHub.getMetadata;
    APP_DATA.WORKS_DATA = [
        { id: 'work-confirmed', title: 'Tác phẩm đã xác nhận', author: 'Tác giả A', era: 'Thế kỷ 19', authorshipStatus: 'verified' },
        { id: 'work-disputed', title: 'Tác phẩm tranh luận', author: 'Tác giả B', era: 'Thế kỷ 19', authorshipStatus: 'disputed', attributionNote: 'Có nhiều giả thuyết quy thuộc.' },
        { id: 'work-unverified', title: 'Tác phẩm chưa xác minh', author: 'Tác giả C', era: 'Thế kỷ 19', authorshipStatus: 'unverified' }
    ];
    APP_DATA.AUTHOR_DATA = [];
    DataHub.resolveIdFromQuery = name => ({ id: name === 'Tác giả A' ? 'author-a' : 'author-b', group: 'ky-tai' });
    DataHub.getMetadata = id => ({ data: { id, title: id === 'author-a' ? 'Tác giả A' : 'Tác giả B' } });
    try {
        const worksResult = await HistoryCapability.findWorksByEra('thế kỷ 19');
        assert.match(worksResult.answer, /1 bản ghi tác phẩm/);
        assert.match(worksResult.detail, /1 bản ghi có quy thuộc còn tranh luận/);
        assert.deepEqual(worksResult.meta.map(item => item.id), ['work-confirmed']);

        const authorsResult = await HistoryCapability.findAuthorsByEra('thế kỷ 19');
        assert.deepEqual(authorsResult.meta.map(author => author.id), ['author-a']);
    } finally {
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        DataHub.resolveIdFromQuery = originalResolve;
        DataHub.getMetadata = originalMetadata;
    }
});
