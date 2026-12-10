import test from 'node:test';
import assert from 'node:assert/strict';
import { KnowledgeCapability } from '../js/ai/capabilities/knowledge.js';

function createAuthorHubFixture() {
    const author = {
        id: 'author-a',
        title: 'Chân Dung Tác Giả: Tác giả A',
        era: 'thời hiện đại',
        nationality: 'Việt Nam',
        style: ['hiện thực'],
        content: 'Tiểu sử tác giả A.'
    };
    const collectiveAuthor = {
        id: 'author-collective',
        title: 'Nhiều tác giả'
    };
    const direct = { id: 'work-direct', title: 'Tác phẩm xác nhận', author: 'Tác giả A' };
    const source = { id: 'work-source', title: 'Tập thơ nguồn', author: 'Tác giả A' };
    const excerpt = {
        id: 'work-excerpt', title: 'Đoạn trích', author: 'Tác giả A',
        sourceWorkId: source.id, recordType: 'excerpt'
    };
    const disputed = { id: 'work-disputed', title: 'Tác phẩm quy thuộc', author: 'Tác giả A', authorshipStatus: 'disputed' };
    const unverified = { id: 'work-unverified', title: 'Tác phẩm chờ xác minh', author: 'Tác giả A', authorshipStatus: 'unverified' };
    const collection = { id: 'work-collection', title: 'Tuyển chọn của tác giả A', author: 'Tác giả A', recordType: 'collection' };
    const collective = { id: 'work-collective', title: 'Truyện dân gian', author: 'Dân gian', authorshipStatus: 'anonymous' };
    const linkedWorks = [direct, source, excerpt];
    const graph = {
        works: linkedWorks,
        attributedWorks: [disputed],
        unverifiedAttributions: [unverified],
        collections: [collection],
        collectiveWorks: [collective]
    };
    const detail = {
        content: author.content,
        works: [
            { id: direct.id, title: direct.title, recordStatus: 'catalogued' },
            { id: 'work-profile-only', title: 'Tác phẩm chỉ có trong hồ sơ', recordStatus: 'profile-only' }
        ],
        attributedWorks: [{ id: disputed.id, title: disputed.title }],
        unverifiedAttributions: [{ id: unverified.id, title: unverified.title }],
        collections: [{ id: collection.id, title: collection.title }],
        collectiveWorks: [{ id: collective.id, title: collective.title }]
    };
    const allWorks = [...linkedWorks, disputed, unverified, collection, collective];
    const hub = {
        resolveIdFromQuery(query) {
            return query === 'Tác giả A' || query === author.id
                ? { id: author.id, group: 'ky-tai' }
                : null;
        },
        getMetadata(id) {
            if (id === author.id) return { id, group: 'ky-tai', data: author };
            return null;
        },
        getWorksByAuthor(id) {
            return id === author.id ? linkedWorks : [];
        },
        getDetail(id) {
            return id === author.id ? detail : null;
        },
        getGraph(id) {
            return id === author.id ? graph : null;
        },
        getAllWorks() {
            return allWorks;
        }
    };
    return { author, graph, hub };
}

test('listAuthorWorks keeps confirmed works, excerpts, profile-only titles and uncertain relations in separate sections', async () => {
    const { graph, hub } = createAuthorHubFixture();
    const result = await KnowledgeCapability.listAuthorWorks('Tác giả A', {
        mocServices: { dataHub: hub }
    });

    assert.match(result.answer, /Tác phẩm có quan hệ tác giả đơn đã xác nhận/);
    assert.match(result.answer, /Tác phẩm xác nhận/);
    assert.match(result.answer, /Đoạn trích (đoạn trích từ "Tập thơ nguồn")/);
    assert.match(result.answer, /Tên tác phẩm chỉ được nêu trong hồ sơ tác giả/);
    assert.match(result.answer, /Tác phẩm chỉ có trong hồ sơ/);
    assert.match(result.answer, /Quy thuộc theo truyền thống còn tranh luận/);
    assert.match(result.answer, /Tác phẩm quy thuộc/);
    assert.match(result.answer, /Liên hệ tác giả chưa xác minh/);
    assert.match(result.answer, /Tác phẩm chờ xác minh/);
    assert.match(result.answer, /Mục tuyển chọn hoặc nhóm tác phẩm/);
    assert.match(result.answer, /Tuyển chọn của tác giả A/);
    assert.match(result.answer, /Tác phẩm tập thể, khuyết danh hoặc truyền khẩu/);
    assert.match(result.answer, /Truyện dân gian/);

    const returnedIds = new Set(result.meta.map(item => item.id));
    for (const collection of [
        ...graph.works,
        ...graph.attributedWorks,
        ...graph.unverifiedAttributions,
        ...graph.collections,
        ...graph.collectiveWorks
    ]) {
        assert.ok(returnedIds.has(collection.id), `Missing metadata entry ${collection.id}`);
    }
});

test('author info and network exploration disclose qualified relationship categories', async () => {
    const { author, graph, hub } = createAuthorHubFixture();
    const context = { mocServices: { dataHub: hub } };

    const info = await KnowledgeCapability.getAuthorInfo('Tác giả A', context);
    assert.match(info.answer, /quy thuộc truyền thống còn tranh luận/);
    assert.match(info.answer, /chờ xác minh quy thuộc/);
    assert.match(info.answer, /mục tuyển chọn/nhóm tác phẩm/);
    assert.match(info.answer, /tác phẩm tập thể hoặc khuyết danh/);

    const exploration = await KnowledgeCapability.exploreEntity('Tác giả A', context);
    assert.match(exploration.answer, /tác phẩm đơn tác giả đã liên kết trực tiếp/);
    assert.match(exploration.detail, /quy thuộc truyền thống còn tranh luận/);
    assert.match(exploration.detail, /liên hệ chờ xác minh/);
    assert.match(exploration.detail, /mục tuyển chọn/nhóm tác phẩm/);
    assert.match(exploration.detail, /tác phẩm tập thể/khuyết danh/);
    assert.ok(exploration.meta.some(item => item.id === author.id) === false);
});
