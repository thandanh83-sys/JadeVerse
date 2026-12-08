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


test('HistoryCapability keeps bibliographic review states out of established-work and author relations', async () => {
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const originalResolve = DataHub.resolveIdFromQuery;
    const originalMetadata = DataHub.getMetadata;
    APP_DATA.WORKS_DATA = [
        { id: 'work-confirmed', title: 'Tác phẩm đã xác nhận', author: 'Tác giả A', era: 'Thế kỷ 19', authorshipStatus: 'verified', verificationStatus: 'verified' },
        { id: 'work-disputed', title: 'Tác phẩm tranh luận', author: 'Tác giả B', era: 'Thế kỷ 19', authorshipStatus: 'disputed', verificationStatus: 'verified', attributionNote: 'Có nhiều giả thuyết quy thuộc.' },
        { id: 'work-unverified', title: 'Tác phẩm chưa xác minh', author: 'Tác giả C', era: 'Thế kỷ 19', authorshipStatus: 'unverified', verificationStatus: 'verified' },
        { id: 'work-needs-source', title: 'Tác phẩm thiếu nguồn', author: 'Tác giả D', era: 'Thế kỷ 19', authorshipStatus: 'verified', verificationStatus: 'needs-source', verificationNote: 'Cần nguồn thư mục.' },
        { id: 'work-source-unreviewed', title: 'Tác phẩm nguồn chưa rà soát', author: 'Tác giả E', era: 'Thế kỷ 19', authorshipStatus: 'verified', verificationStatus: 'source-listed-unreviewed', verificationNote: 'Nguồn chưa được rà soát.' }
    ];
    APP_DATA.AUTHOR_DATA = [];
    DataHub.resolveIdFromQuery = name => ({ id: name === 'Tác giả A' ? 'author-a' : 'author-other', group: 'ky-tai' });
    DataHub.getMetadata = id => ({ data: { id, title: id === 'author-a' ? 'Tác giả A' : 'Tác giả khác' } });
    try {
        const worksResult = await HistoryCapability.findWorksByEra('thế kỷ 19');
        assert.match(worksResult.answer, /1 bản ghi tác phẩm/);
        assert.match(worksResult.detail, /1 bản ghi có quy thuộc còn tranh luận/);
        assert.match(worksResult.detail, /thiếu nguồn hoặc chưa đạt kiểm chứng thư mục/);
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

test('HistoryCapability only derives author lists from explicitly verified single-author records', async () => {
    const originalWorks = APP_DATA.WORKS_DATA;
    const originalAuthors = APP_DATA.AUTHOR_DATA;
    const originalResolve = DataHub.resolveIdFromQuery;
    const originalMetadata = DataHub.getMetadata;
    APP_DATA.WORKS_DATA = [
        { id: 'work-verified', title: 'Tác phẩm xác minh', author: 'Tác giả A', era: 'Thế kỷ 19', authorshipStatus: 'verified' },
        { id: 'work-anonymous', title: 'Tác phẩm vô danh', author: 'Tác giả B', era: 'Thế kỷ 19', authorshipStatus: 'anonymous' },
        { id: 'work-coauthored', title: 'Tác phẩm đồng tác giả', author: 'Tác giả C', authors: ['Tác giả C', 'Tác giả D'], era: 'Thế kỷ 19', authorshipStatus: 'co-authored' },
        { id: 'work-legacy', title: 'Tác phẩm hồ sơ cũ', author: 'Tác giả E', era: 'Thế kỷ 19' },
        { id: 'work-disputed-2', title: 'Tác phẩm tranh luận', author: 'Tác giả F', era: 'Thế kỷ 19', authorshipStatus: 'disputed' }
    ];
    APP_DATA.AUTHOR_DATA = [];
    DataHub.resolveIdFromQuery = name => ({
        id: ({ 'Tác giả A': 'author-a', 'Tác giả B': 'author-b', 'Tác giả C': 'author-c', 'Tác giả E': 'author-e', 'Tác giả F': 'author-f' })[name] || 'author-other',
        group: 'ky-tai'
    });
    DataHub.getMetadata = id => ({ data: { id, title: id } });
    try {
        const worksResult = await HistoryCapability.findWorksByEra('thế kỷ 19');
        assert.deepEqual(new Set(worksResult.meta.map(item => item.id)), new Set([
            'work-verified', 'work-anonymous', 'work-coauthored', 'work-legacy'
        ]));
        assert.match(worksResult.answer, /Tác giả A/);
        assert.doesNotMatch(worksResult.answer, /Tác giả B|Tác giả C|Tác giả E/);

        const authorsResult = await HistoryCapability.findAuthorsByEra('thế kỷ 19');
        assert.deepEqual(authorsResult.meta.map(author => author.id), ['author-a']);
    } finally {
        APP_DATA.WORKS_DATA = originalWorks;
        APP_DATA.AUTHOR_DATA = originalAuthors;
        DataHub.resolveIdFromQuery = originalResolve;
        DataHub.getMetadata = originalMetadata;
    }
});
