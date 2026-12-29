import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    AgenticRagPlanner,
    buildLocalGenerationRequest,
    claimSingleGeneration,
    preservesEvidenceCitations
} from '../js/runtime/agentic-rag.js';
import { RagEngine, buildEvidenceContract, buildLocalAgentInputContract } from '../js/runtime/rag-engine.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';

test('Agentic RAG plans bounded queries from the actual input and resolved entity', () => {
    const plan = AgenticRagPlanner.plan('So sánh nghệ thuật của tác phẩm này', {
        retrievalQuery: 'Truyện Kiều So sánh nghệ thuật của tác phẩm này',
        targetEntity: { id: 'truyen-kieu', name: 'Truyện Kiều' },
        entities: [{ id: 'nguyen-du', name: 'Nguyễn Du' }]
    });
    assert.equal(plan.strategy, 'bounded-agentic-rag');
    assert.equal(plan.intent, 'comparison');
    assert.equal(plan.targetEntity.id, 'truyen-kieu');
    assert.equal(plan.graphExpansion, true);
    assert.ok(plan.queryVariants.length <= 2);
    assert.equal(plan.limits.maxSearchQueries, 3);
    assert.equal(plan.limits.maxRelatedRecords, 6);
    assert.equal(plan.generation.callsPerRequest, 1);
});

test('Agentic RAG does not invent a target entity or unrelated search terms', () => {
    const question = 'Nêu nội dung chính của văn bản';
    const plan = AgenticRagPlanner.plan(question);
    assert.equal(plan.targetEntity, null);
    assert.equal(plan.intent, 'summary');
    assert.ok(plan.queryVariants.every(query => query.includes(question) || query === question));
    assert.equal(plan.graphExpansion, false);
});

test('Agentic RAG plans graph expansion for author and authorship questions', () => {
    assert.equal(AgenticRagPlanner.plan('Ai viết Truyện Kiều?').graphExpansion, true);
    assert.equal(AgenticRagPlanner.plan('Nhà thơ Nguyễn Du có phong cách gì?').graphExpansion, true);
});

test('Agentic RAG assesses evidence without treating empty retrieval as success', () => {
    const plan = AgenticRagPlanner.plan('So sánh hai tác phẩm');
    const empty = AgenticRagPlanner.assess(plan, []);
    assert.equal(empty.decision, 'insufficient-evidence');
    assert.equal(empty.sufficientForComparison, false);
    const evidence = AgenticRagPlanner.assess(plan, [
        { id: 'work-a', title: 'Tác phẩm A', data: { desc: 'Mô tả A' } },
        { id: 'work-b', title: 'Tác phẩm B', data: { desc: 'Mô tả B' } }
    ]);
    assert.equal(evidence.decision, 'synthesize');
    assert.equal(evidence.uniqueRecordCount, 2);
    assert.equal(evidence.sufficientForComparison, true);
});

test('Local generation request is shaped around the original input and bounded evidence', () => {
    const request = buildLocalGenerationRequest({
        query: 'Phân tích Truyện Kiều',
        result: {
            answer: 'Dữ kiện nền [work-a].',
            meta: [{
                id: 'work-a',
                title: 'Truyện Kiều',
                content: 'Nội dung có căn cứ.',
                privateField: 'must not enter the prompt'
            }]
        },
        requestContext: { activeEntity: { id: 'work-a', name: 'Truyện Kiều' } },
        plan: AgenticRagPlanner.plan('Phân tích Truyện Kiều', {
            targetEntity: { id: 'work-a', name: 'Truyện Kiều' }
        })
    });
    const prompt = request.messages.map(message => message.content).join('\n');
    assert.match(prompt, /Phân tích Truyện Kiều/);
    assert.match(prompt, /ĐỐI TƯỢNG ĐÃ ĐỊNH DANH/);
    assert.match(prompt, /work-a/);
    assert.match(prompt, /Nội dung có căn cứ/);
    assert.doesNotMatch(prompt, /must not enter the prompt/);
    assert.equal(request.temperature, 0.25);
    assert.ok(request.maxNewTokens <= 512);

    const contextBounded = buildLocalGenerationRequest({
        query: 'Phân tích Truyện Kiều',
        result: { answer: 'Nền [work-a].', meta: [{ id: 'work-a', title: 'Truyện Kiều', content: 'Nội dung.' }] },
        requestContext: {},
        plan: AgenticRagPlanner.plan('Phân tích Truyện Kiều'),
        contextWindow: 2048
    });
    assert.ok(contextBounded);
    assert.ok(new TextEncoder().encode(contextBounded.messages.map(message => message.content).join('\\n')).length <= 2008);
    assert.equal(buildLocalGenerationRequest({ query: 'x', result: { answer: 'x', meta: [] }, contextWindow: 256 }), null,
        'OM-0 default context is too small for a grounded prompt and must not be invoked');
});

test('A request context can claim local model generation exactly once', () => {
    const context = {};
    assert.equal(claimSingleGeneration(context), true);
    assert.equal(claimSingleGeneration(context), false);
    assert.equal(context.localModelGenerationAttempted, true);
});

test('Generated answer must preserve all evidence citations from the grounded answer', () => {
    assert.equal(preservesEvidenceCitations('Kết luận theo hồ sơ [work-a] và [author-a].', 'Nền [work-a] và [author-a].'), true);
    assert.equal(preservesEvidenceCitations('Kết luận theo hồ sơ [work-a].', 'Nền [work-a] và [author-a].'), false);
    assert.equal(preservesEvidenceCitations('', 'Nền [work-a].'), false);
    assert.equal(preservesEvidenceCitations('Kết luận [invented-id].', 'Nền [work-a].', [{ id: 'work-a' }]), false);
    assert.equal(preservesEvidenceCitations('Kết luận [work-a].', 'Nền [work-a].', [{ id: 'work-a' }]), true);
});

test('RagEngine applies the agentic plan and records bounded retrieval assessment', async () => {
    const engine = new RagEngine();
    let received = null;
    engine.retrieve = async (_query, options) => {
        received = options;
        return {
            records: [{ id: 'work-a', title: 'Tác phẩm A', type: 'tinh-hoa', sourcePath: 'van/work-a.json', identityStatus: 'verified', contentSourcePath: 'van/work-a.txt', contentSourceType: 'original-text', content: 'Văn bản gốc.', data: { title: 'Tác phẩm A', referenceStatus: 'verified', contentReferenceStatus: 'verified' } }],
            assessment: { decision: 'synthesize', recordCount: 1, usefulRecordCount: 1 }
        };
    };
    engine.moc = {
        answer: (question, records, context) => ({
            answer: 'Tác phẩm A [work-a].',
            source: 'moc-native-grounded',
            meta: records,
            context
        })
    };
    const requestContext = { trace: [] };
    const result = await engine.ask('Nêu nội dung chính của tác phẩm này', {
        requestContext,
        resolveConversationContext: () => ({
            retrievalQuery: 'Tác phẩm A Nêu nội dung chính',
            targetEntity: { id: 'work-a', name: 'Tác phẩm A' }
        })
    });
    assert.equal(result.source, 'moc-native-grounded');
    assert.equal(result.evidenceContract.version, 'moc.evidence.v2');
    assert.deepEqual(result.evidenceContract.selectedIds, ['work-a']);
    assert.equal(result.evidenceContract.items[0].sourcePath, 'van/work-a.json');
    assert.equal(result.evidenceContract.items[0].contentVerified, true);
    assert.equal(requestContext.evidenceContract.status, 'available');
    assert.equal(received.plan.strategy, 'bounded-agentic-rag');
    assert.equal(received.plan.targetEntity.id, 'work-a');
    assert.equal(requestContext.agenticPlan.intent, 'summary', JSON.stringify({
        parserIntent: SmartInputParser.parse('Nêu nội dung chính của tác phẩm này').intent,
        parserContract: SmartInputParser.parse('Nêu nội dung chính của tác phẩm này').requestContract,
        plan: requestContext.agenticPlan
    }));
    assert.equal(requestContext.agenticAssessment.decision, 'synthesize');
    assert.ok(requestContext.trace.some(item => item.stage === 'agentic-rag-planning'));
    assert.ok(requestContext.trace.some(item => item.stage === 'agentic-rag-assessment'));
});

test('Canonical MocAI dispatch remains deterministic and never invokes model weights', () => {
    const source = readFileSync(new URL('../js/ai/moc-master.js', import.meta.url), 'utf8');
    const start = source.indexOf('    async dispatch(rawQuery, options = {})');
    const end = source.indexOf('    verifyResult(result)', start);
    assert.ok(start >= 0 && end > start, 'Mộc dispatch boundary must exist');
    const dispatch = source.slice(start, end);
    assert.doesNotMatch(dispatch, /invokeLocalModel\\s*\\(/);
    assert.doesNotMatch(dispatch, /buildLocalGenerationRequest|claimSingleGeneration|preservesEvidenceCitations/);
    assert.match(dispatch, /reason: 'canonical-model-free-runtime'/);
    assert.match(dispatch, /modelWeights: false/);
    assert.match(dispatch, /externalInference: false/);
});


test('RagEngine resolves an exact file path before title search and hydrates verified original text', async () => {
    const engine = new RagEngine();
    const id = 'work-rag-exact-path';
    const contentPath = `van/tac-pham/van-ban/thi-ca/${id}.json`;
    const calls = [];
    const invokeCapability = async (_capability, method, args) => {
        calls.push(method);
        if (method === 'resolveIdFromPath') {
            assert.equal(args[0], `data/${contentPath}`);
            return { id, group: 'tinh-hoa', matchedPath: contentPath, pathKind: 'content' };
        }
        if (method === 'getMetadata') {
            return {
                id,
                group: 'tinh-hoa',
                data: {
                    id,
                    title: 'Tác phẩm truy xuất theo đường dẫn',
                    author: 'Tác giả thử nghiệm',
                    file: `van/tac-pham/danh-gia/thi-ca/${id}.json`,
                    contentFile: contentPath,
                    referenceStatus: 'verified',
                    contentReferenceStatus: 'verified'
                }
            };
        }
        if (method === 'getDetail') return { content: 'Nội dung đánh giá.' };
        if (method === 'getWorkContent') {
            return {
                id,
                title: 'Tác phẩm truy xuất theo đường dẫn',
                content: 'Văn bản gốc đã xác minh.',
                sourceFile: contentPath,
                sourceType: 'original-text'
            };
        }
        if (method === 'getGraph') return {};
        throw new Error('Unexpected DataHub method: ' + method);
    };
    const result = await engine.retrieve(`data/${contentPath}`, {
        invokeCapability,
        requestContext: {},
        plan: {
            intent: 'lookup',
            graphExpansion: false,
            limits: { maxPrimaryRecords: 3, maxGraphSeeds: 1, maxRelatedRecords: 1 }
        }
    });

    assert.equal(calls[0], 'resolveIdFromPath');
    assert.equal(calls.includes('resolveIdFromQuery'), false);
    assert.equal(calls.includes('search'), false);
    assert.equal(result.records.length, 1);
    assert.equal(result.records[0].id, id);
    assert.equal(result.records[0].matchedPath, contentPath);
    assert.equal(result.records[0].pathKind, 'content');
    assert.equal(result.records[0].content, 'Văn bản gốc đã xác minh.');
    assert.equal(result.records[0].contentSourcePath, contentPath);

    const master = readFileSync(new URL('../js/ai/moc-master.js', import.meta.url), 'utf8');
    assert.match(master, /methods: \['resolveIdFromPath', 'resolveIdFromQuery'/);
    assert.match(master, /resolveIdFromPath: \(\.\.\.args\) => invokeSync\('data-hub', 'resolveIdFromPath', args\)/);
});



test('RagEngine marks original-text hydration failures as DataHub degradation', async () => {
    const engine = new RagEngine();
    const id = 'work-datahub-failure';
    const invokeCapability = async (_capability, method) => {
        if (method === 'resolveIdFromPath') {
            return { id, group: 'tinh-hoa', matchedPath: 'van-ban/work.json', pathKind: 'content' };
        }
        if (method === 'getMetadata') {
            return {
                id,
                group: 'tinh-hoa',
                data: {
                    id,
                    title: 'Tác phẩm cần xác minh',
                    contentFile: 'van-ban/work.json',
                    referenceStatus: 'verified'
                }
            };
        }
        if (method === 'getDetail') return { content: 'Metadata chi tiết chưa thay thế văn bản gốc.' };
        if (method === 'getWorkContent') throw new Error('source file unavailable');
        throw new Error('Unexpected DataHub method: ' + method);
    };
    const result = await engine.retrieve('data/van-ban/work.json', {
        invokeCapability,
        requestContext: {},
        plan: {
            intent: 'lookup',
            graphExpansion: false,
            limits: { maxPrimaryRecords: 3, maxGraphSeeds: 1, maxRelatedRecords: 1 }
        }
    });
    assert.equal(result.records.length, 1);
    assert.equal(result.datahub.status, 'degraded');
    assert.equal(result.datahub.failures.some(item =>
        item.method === 'getWorkContent' && item.critical === true
    ), true);
});

test('RagEngine refuses synthesis after a critical DataHub evidence failure', async () => {
    const engine = new RagEngine();
    let synthesisCalled = false;
    engine.retrieve = async () => ({
        records: [{ id: 'work-a', title: 'Tác phẩm A', content: 'Unverified fallback text.' }],
        assessment: { decision: 'synthesize', recordCount: 1, usefulRecordCount: 1 },
        datahub: {
            status: 'degraded',
            failures: [{ method: 'getWorkContent', id: 'work-a', critical: true }]
        }
    });
    engine.moc = {
        answer: () => {
            synthesisCalled = true;
            return { answer: 'Không được phép tổng hợp.', source: 'moc-native-grounded', meta: [] };
        }
    };
    const result = await engine.ask('Phân tích Tác phẩm A');
    assert.equal(synthesisCalled, false);
    assert.equal(result.source, 'moc-rag-degraded');
    assert.equal(result.datahubStatus, 'degraded');
    assert.match(result.answer, /dừng tổng hợp/i);
});


test('Agentic RAG consumes the structured Input Understanding query, intent, reference and entities', () => {
    const plan = AgenticRagPlanner.plan('Còn nghệ thuật thì sao?', {
        retrievalQuery: 'Còn nghệ thuật thì sao?',
        inputIntent: 'analyze',
        inputFocus: 'rhetoric',
        normalizedQuery: 'con nghe thuat thi sao',
        coreKeyword: 'nghe thuat',
        facetQuery: 'nghe thuat',
        targetEntity: { id: 'truyen-kieu', name: 'Truyện Kiều' },
        inputEntities: [
            { id: 'truyen-kieu', name: 'Truyện Kiều', group: 'tinh-hoa' },
            { id: 'tac-gia-nguyen-du', name: 'Nguyễn Du', group: 'ky-tai' }
        ],
        inputReference: { resolved: true, primaryId: 'truyen-kieu' },
        inputAmbiguity: { detected: false }
    });

    assert.equal(plan.intent, 'analysis', 'the Input Parser intent must override weaker lexical reclassification');
    assert.equal(plan.targetEntity.id, 'truyen-kieu');
    assert.equal(plan.input.intent, 'analyze');
    assert.equal(plan.input.focus, 'rhetoric');
    assert.equal(plan.input.referenceResolved, true);
    assert.equal(plan.input.ambiguous, false);
    assert.ok(plan.queryVariants[0].includes('Truyện Kiều'), 'follow-up retrieval must retain the resolved work');
    assert.match(plan.queryVariants[0], /nghệ thuật|tu từ|hình ảnh/, 'the parser focus must shape the entity-aware query');
    assert.ok(plan.queryVariants.some(query => query.includes('nghe thuat')), 'retrieval must include the extracted core/facet query');
    assert.ok(plan.queryVariants.length <= 2);
});

test('Agentic RAG maps source-verification and comparison intents from Input Understanding', () => {
    assert.equal(AgenticRagPlanner.plan('Kiểm tra nguồn', { inputIntent: 'SOURCE_VERIFICATION' }).intent, 'source');
    assert.equal(AgenticRagPlanner.plan('Đối chiếu hai tác phẩm', { inputIntent: 'compare' }).intent, 'comparison');
});


test('Agentic RAG retains lexical intent classification when no Input Parser intent is supplied', () => {
    assert.equal(AgenticRagPlanner.plan('So sánh hai tác phẩm').intent, 'comparison');
    assert.equal(AgenticRagPlanner.plan('Nêu nội dung chính của tác phẩm').intent, 'summary');
    assert.equal(AgenticRagPlanner.plan('Phân tích nghệ thuật Truyện Kiều').intent, 'analysis');
});


test('JS graph expansion admits only explicitly verified attribution lanes', () => {
    const ragSource = readFileSync(new URL('../js/runtime/rag-engine.js', import.meta.url), 'utf8');
    const dataHubSource = readFileSync(new URL('../js/network/data-hub.js', import.meta.url), 'utf8');
    assert.match(dataHubSource, /verified: true, verificationBasis: 'explicit_source_metadata'/);
    assert.doesNotMatch(ragSource, /\['candidateAuthors',\s*'possible_attribution'\]/);
    assert.doesNotMatch(ragSource, /\['unverifiedAttributions',\s*'possible_attribution'\]/);
});

test('Evidence Contract v2 carries canonical identity, source and rights status', () => {
    const contract = buildEvidenceContract([{
        id: 'poem-a',
        sourceId: 'source-a',
        sourcePath: 'thi-ca/poem-a.json',
        repositoryPath: 'data/thi-ca/poem-a.json',
        identityStatus: 'verified',
        referenceStatus: 'verified',
        contentReferenceStatus: 'verified',
        content: 'Câu thơ gốc',
        contentSourcePath: 'data/thi-ca/poem-a.txt',
        contentSourceType: 'original-text',
        rightsStatus: 'public_domain',
        rightsNote: 'Public domain',
        sourceReferences: ['https://example.org/source']
    }]);
    assert.equal(contract.version, 'moc.evidence.v2');
    assert.deepEqual(contract.selected_ids, ['poem-a']);
    const item = contract.items[0];
    assert.equal(item.source_store, 'datahub');
    assert.equal(item.canonical_id, 'poem-a');
    assert.equal(item.evidence_lane, 'literary_evidence');
    assert.equal(item.identity_status, 'verified');
    assert.equal(item.source_status, 'available');
    assert.equal(item.content_status, 'original_text_verified');
    assert.equal(item.rights_status, 'public_domain');
    assert.equal(item.content_verified, true);
    assert.equal(item.provenance.source_path, 'thi-ca/poem-a.json');
});

test('Evidence Contract v2 does not infer public-domain rights from missing metadata', () => {
    const contract = buildEvidenceContract([{ id: 'poem-unknown', content: 'Excerpt' }]);
    assert.equal(contract.items[0].source_status, 'unknown');
    assert.equal(contract.items[0].content_status, 'available_unverified');
    assert.equal(contract.items[0].rights_status, 'unknown');
    assert.equal(contract.items[0].content_verified, false);
});

test('SmartInputParser keeps empty input on the canonical moc.input.v2 contract', () => {
    const original = '   ';
    const parsed = SmartInputParser.parse(original, {
        excludeIds: ['work-a', 'work-a', 7],
        contextEntities: [{ id: 'work-b', name: 'Bài thơ B', type: 'work' }]
    });
    const contract = parsed.requestContract;
    assert.equal(contract.version, 'moc.input.v2');
    assert.equal(contract.original_query, original);
    assert.equal(contract.analysis_query, '');
    assert.equal(contract.retrieval_query, '');
    assert.equal(contract.request_query, '');
    assert.equal(contract.subject_query, '');
    assert.equal(contract.intent, 'search');
    assert.ok(Array.isArray(contract.entities));
    assert.equal(contract.ambiguity_status, 'not_evaluated');
    assert.deepEqual(contract.exclude_ids, ['work-a']);
    assert.deepEqual(contract.context_entities, [{ id: 'work-b', name: 'Bài thơ B', type: 'work' }]);
    assert.deepEqual(contract.query_variants, []);
    assert.equal(contract.originalQuery, original);
    assert.equal(contract.retrievalQuery, '');
});

test('SmartInputParser emits the canonical cross-runtime request contract without truncation', () => {
    const original = '  Phân tích Truyện Kiều  ';
    const parsed = SmartInputParser.parse(original);
    assert.equal(parsed.requestContract.version, 'moc.input.v2');
    assert.equal(parsed.requestContract.original_query, original);
    assert.equal(parsed.requestContract.analysis_query, parsed.normalized);
    assert.equal(parsed.requestContract.retrieval_query, 'Truyện Kiều');
    assert.equal(parsed.requestContract.request_query, original.trim());
    assert.equal(parsed.requestContract.subject_query, 'Truyện Kiều');
    assert.equal(parsed.requestContract.intent, parsed.intent);
    assert.ok(Array.isArray(parsed.requestContract.entities));
    assert.ok(['detected', 'clear', 'not_evaluated'].includes(parsed.requestContract.ambiguity_status));
    assert.deepEqual(parsed.requestContract.exclude_ids, []);
    assert.deepEqual(parsed.requestContract.context_entities, []);
    assert.equal(parsed.requestContract.originalQuery, original);
    assert.equal(parsed.requestContract.retrievalQuery, 'Truyện Kiều');
    assert.equal(parsed.requestContract.requestQuery, original.trim());
    assert.ok(parsed.requestContract.queryVariants.length <= 3);
    assert.throws(() => SmartInputParser.parse('x'.repeat(5001)), /MOC_INPUT_TOO_LONG/);
});

test('SmartInputParser normalizes canonical snake_case options before InputUnderstanding', () => {
    const parsed = SmartInputParser.parse('Phân tích Truyện Kiều', {
        exclude_ids: ['work-a', 'work-a', '   ', 7],
        context_entities: [
            { id: 'work-b', name: 'Bài thơ B', type: 'work', ignored: true },
            null,
            'not-an-entity',
            { id: 7, name: 'Tác giả C', type: 'author' }
        ]
    });

    assert.deepEqual(parsed.requestContract.exclude_ids, ['work-a']);
    assert.deepEqual(parsed.requestContract.context_entities, [
        { id: 'work-b', name: 'Bài thơ B', type: 'work' },
        { id: null, name: 'Tác giả C', type: 'author' }
    ]);
    assert.equal(parsed.requestContract.original_query, 'Phân tích Truyện Kiều');
    assert.equal(parsed.requestContract.version, 'moc.input.v2');
});

test('SmartInputParser accepts null options without breaking empty-input contracts', () => {
    const parsed = SmartInputParser.parse('   ', null);
    assert.equal(parsed.requestContract.version, 'moc.input.v2');
    assert.deepEqual(parsed.requestContract.exclude_ids, []);
    assert.deepEqual(parsed.requestContract.context_entities, []);
});

test('AgenticRagPlanner consumes canonical request-contract fields', () => {
    const contract = {
        version: 'moc.input.v1', originalQuery: 'Tóm tắt Truyện Kiều',
        normalizedQuery: 'tom tat truyen kieu', retrievalQuery: 'Truyện Kiều',
        intent: 'summary', coreKeyword: 'truyen kieu', facetQuery: 'truyen kieu',
        queryVariants: ['Truyện Kiều', 'truyen kieu']
    };
    const plan = AgenticRagPlanner.plan(contract.originalQuery, { requestContract: contract });
    assert.equal(plan.intent, 'summary');
    assert.equal(plan.retrievalQuery, 'Truyện Kiều');
    assert.equal(plan.input.normalizedQuery, contract.normalizedQuery);
});


test('Generic search intent from an upstream parser cannot override a specific planner intent', () => {
    const plan = AgenticRagPlanner.plan('Nêu nội dung chính của tác phẩm', {
        requestContract: { version: 'moc.input.v1', intent: 'search', retrievalQuery: 'Nêu nội dung chính của tác phẩm' }
    });
    assert.equal(plan.intent, 'summary');
});

test('Evidence contract keeps metadata excerpts distinct from verified original text', () => {
 const contract = buildEvidenceContract([{id:'meta-a',content:'metadata excerpt',sourcePath:'catalogue/a.json',data:{referenceStatus:'verified',contentReferenceStatus:'unverified'}}]);
 assert.equal(contract.version,'moc.evidence.v2');
 assert.equal(contract.items[0].contentAvailable,true);
 assert.equal(contract.items[0].contentVerified,false);
 assert.equal(contract.items[0].content_status,'available_unverified');
 assert.equal(contract.items[0].identity_status,'unverified');
 assert.equal(contract.items[0].identityStatus,'unverified');
});

test('Shared moc.input.v2 parity fixture: browser parser follows the shared contract subset', () => {
    const fixture = JSON.parse(readFileSync(new URL('./fixtures/moc-input-contract-parity.json', import.meta.url), 'utf8'));
    assert.equal(fixture.version, 'moc.input-contract-parity.v1');
    assert.equal(fixture.review_status, 'regression_only_not_independently_human_reviewed');
    for (const scenario of fixture.scenarios) {
        const contract = SmartInputParser.parse(scenario.query, scenario.options || {}).requestContract;
        for (const field of fixture.shared_fields) {
            assert.equal(contract[field], scenario.expected[field], scenario.id + ': ' + field);
        }
        if (Object.hasOwn(scenario.expected, 'exclude_ids')) {
            assert.deepEqual(contract.exclude_ids, scenario.expected.exclude_ids);
            assert.deepEqual(contract.context_entities, scenario.expected.context_entities);
        }
        assert.equal(contract.version, 'moc.input.v2');
        assert.ok(Array.isArray(contract.entities));
        assert.ok(Array.isArray(contract.query_variants));
    }
});


test('Evidence Contract v2 does not treat a rights note as export permission', () => {
    const contract = buildEvidenceContract([{
        id: 'poem-rights-note-only',
        content: 'Văn bản nguồn.',
        rightsNote: 'Public domain',
        license: 'CC-BY'
    }]);
    assert.equal(contract.items[0].rights_status, 'unknown');
});

test('Evidence Contract v2 normalizes legacy permission_granted status', () => {
    const contract = buildEvidenceContract([{
        id: 'poem-authorized',
        rightsStatus: 'permission_granted',
        content: 'Văn bản được cho phép sử dụng.'
    }]);
    assert.equal(contract.items[0].rights_status, 'authorized');
});


test('dual-runtime request contract carries referents without promoting conversation context to evidence', () => {
    const parsed = SmartInputParser.parse('Còn nghệ thuật thì sao?');
    const original = structuredClone(parsed.requestContract);
    const contract = buildLocalAgentInputContract(parsed, {
        targetEntity: { id: 'work-truyen-kieu', name: 'Truyện Kiều', group: 'tinh-hoa' },
        inputEntities: [{ id: 'facet-nghe-thuat', name: 'nghệ thuật', type: 'facet' }],
        entities: [{ id: 'author-nguyen-du', name: 'Nguyễn Du', group: 'ky-tai' }],
        inputAmbiguity: { detected: false }
    });

    assert.equal(contract.version, 'moc.input.v2');
    assert.equal(contract.original_query, 'Còn nghệ thuật thì sao?');
    assert.match(contract.retrieval_query, /^Truyện Kiều /);
    assert.equal(contract.retrievalQuery, contract.retrieval_query);
    assert.equal(contract.subject_query, contract.retrieval_query);
    assert.ok(contract.entities.some(entity => entity.id === 'facet-nghe-thuat'));
    assert.ok(contract.context_entities.some(entity => entity.id === 'work-truyen-kieu'));
    assert.ok(contract.context_entities.some(entity => entity.id === 'author-nguyen-du'));
    assert.ok(contract.query_variants.includes(contract.retrieval_query));
    assert.deepEqual(parsed.requestContract, original, 'building a transport contract must not mutate parser output');
    assert.equal(Object.hasOwn(contract, 'literary_evidence'), false);
});

test('dual-runtime request contract does not force a target when the reference is ambiguous', () => {
    const parsed = SmartInputParser.parse('Còn nghệ thuật thì sao?');
    const contract = buildLocalAgentInputContract(parsed, {
        targetEntity: { id: 'work-ambiguous', name: 'Tác phẩm mơ hồ', group: 'tinh-hoa' },
        inputAmbiguity: { detected: true }
    });
    assert.equal(contract.retrieval_query, parsed.requestContract.retrieval_query);
    assert.deepEqual(contract.context_entities, parsed.requestContract.context_entities);
});
