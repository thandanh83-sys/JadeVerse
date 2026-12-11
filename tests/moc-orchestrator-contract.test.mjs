import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MocAI } from '../js/ai/moc-master.js';
import { DialogueEngine } from '../js/ai/dialogue-engine.js';
import { MasterAI, AIDispatcher } from '../js/ai/moc-master.js';
import { MocCapabilityRegistry, getMocCapabilityInfo } from '../js/ai/capabilities/index.js';
import { InputAI } from '../js/ai/input-ai.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { AnalysisCapability } from '../js/ai/capabilities/analysis.js';
import { PoeticsCapability } from '../js/ai/capabilities/poetics.js';
import { ContemplativeEngine } from '../js/ai/contemplative-engine.js';
import { DataHub } from '../js/network/data-hub.js';
import { LiteratureCapability } from '../js/ai/capabilities/literature.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Mộc validates production system module methods and dependencies', () => {
    const invalid = MocAI.registerSystemModule('moc-fixture-validation', {}, {
        path: 'js/fixtures/moc-validation.js',
        methods: ['missingMethod'],
        dependencies: ['moc-fixture-missing-dependency']
    });
    assert.equal(invalid.ok, true);
    const rejected = MocAI.validateSystemModules();
    assert.equal(rejected.ok, false);
    assert.ok(rejected.errors.some(message => message.includes('missingMethod')));
    assert.ok(rejected.errors.some(message => message.includes('moc-fixture-missing-dependency')));

    const repaired = MocAI.registerSystemModule('moc-fixture-validation', {
        read() { return true; }
    }, {
        path: 'js/fixtures/moc-validation.js',
        methods: ['read']
    });
    assert.equal(repaired.ok, true);
    assert.equal(MocAI.validateSystemModules().ok, true);
});

test('Mộc là orchestrator duy nhất; MasterAI và AIDispatcher chỉ là alias cùng object', () => {
    assert.strictEqual(MocAI, MasterAI);
    assert.strictEqual(MocAI, AIDispatcher);
    for (const method of ['parseIntent', 'analyzeInput', 'dispatch', 'processQuery', 'validate', 'connectWorkspace', 'switchView', 'navigateToRecord', 'prepareSearchIndex', 'searchCatalog', 'getRecordDetail', 'attachLocalModelRuntime', 'getModelRuntimeStatus', 'invokeLocalModel']) {
        assert.equal(typeof MocAI[method], 'function', 'Mộc thiếu API ' + method);
    }
});

test('Mộc owns the diagnostics entry point and invokes it through the system capability gateway', () => {
    const main = read('../js/main.js');
    assert.match(main, /registerSystemModule\('diagnostics',[\s\S]*?methods: MocAI\.getSystemCapabilityMethods\('diagnostics'\)/);
    assert.match(main, /window\.audit = \(\) => MocAI\.invokeCapability\('system:diagnostics', 'runFullDiagnosis'/);
    assert.doesNotMatch(main, /window\.audit = runFullDiagnosis/);
});

test('Mộc owns offline lifecycle operations and the UI invokes them through its system capability', () => {
    const main = read('../js/main.js');
    assert.match(main, /registerSystemModule\('offline',[\s\S]*?methods: MocAI\.getSystemCapabilityMethods\('offline'\)/);
    assert.match(main, /MocAI\.invokeCapability\('system:offline', 'downloadAllOffline'/);
    assert.match(main, /MocAI\.invokeCapability\('system:offline', 'clearOfflineData'/);
    assert.match(main, /MocAI\.invokeCapability\('system:offline', 'checkStorageSize'/);
    assert.match(main, /MocAI\.invokeCapabilitySync\('system:offline', 'cancelDownload'/);
    assert.doesNotMatch(main, /\b(?:downloadAllOffline|clearOfflineData|cancelDownload|checkStorageSize)\s*\(/);
});

test('Mộc sở hữu các module giao diện, hạ tầng và tiện ích trong bootstrap', () => {
    const main = read('../js/main.js');
    for (const [moduleId, path] of [
        ['ai-facade', 'js/ai.js'],
        ['moc-memory', 'js/ai/memory-engine.js'],
        ['moc-input', 'js/ai/smart-input-parser.js'],
        ['moc-native-core', 'js/runtime/moc-core.js'],
        ['moc-rag', 'js/runtime/rag-engine.js'],
        ['moc-output', 'js/ai/output-ai.js'],
        ['core-state', 'js/config.js'],
        ['shared-utils', 'js/utils.js'],
        ['ui-search', 'js/ask-dao.js'],
        ['diagnostics', 'js/audit.js'],
        ['offline', 'js/offline.js'],
        ['ui-renderer', 'js/render.js'],
        ['ui-router', 'js/router.js'],
        ['search', 'js/search.js'],
        ['application-index', 'js/main.js']
    ]) {
        assert.ok(
            main.includes("MocAI.registerSystemModule('" + moduleId + "'")
                && main.includes("path: '" + path + "'"),
            'Mộc chưa đăng ký module ' + path
        );
    }

    const audit = read('../js/audit.js');
    assert.ok(audit.includes("import { MocAI } from '" + "./ai/moc-master.js';"));
    assert.ok(audit.includes('const validation = MocAI.validate()'));
    assert.doesNotMatch(audit, /MocCapabilityRegistry/);
});

test('Mộc giữ đầy đủ API công khai đang được giao diện sử dụng', () => {
    for (const method of [
        'parseIntent',
        'analyzeInput',
        'dispatch',
        'processQuery',
        'cancelPendingQuery',
        'clearConversationMemory',
        'analyzePoem',
        'analyzeWork',
        'calculateFortune',
        'synthesizeFortune',
        'invokeCapability',
        'invokeCapabilitySync',
        'validate'
    ]) {
        assert.equal(typeof MocAI[method], 'function', 'Thiếu API giao diện đang sử dụng: MocAI.' + method);
    }

    const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
    const askDao = read('../js/ask-dao.js');
    assert.match(main, /MocAI\.analyzePoem\(/);
    assert.match(main, /MocAI\.analyzeWork\(/);
    assert.match(main, /MocAI\.calculateFortune\(/);
    assert.match(main, /MocAI\.synthesizeFortune\(/);
    assert.match(main, /MocAI\.clearConversationMemory\(/);
    assert.match(askDao, /MocAI\.processQuery\(/);
    assert.match(askDao, /MocAI\.cancelPendingQuery\(/);
});

test('Mộc routes standalone poem analysis through its composite Analysis and Poetics capabilities', async () => {
    const originalAnalyze = AnalysisCapability.analyze;
    const originalExtractSymbols = PoeticsCapability.extractSymbols;
    const originalGenerate = ContemplativeEngine.generate;
    const called = [];
    try {
        AnalysisCapability.analyze = async (work, options) => {
            called.push('analysis');
            assert.equal(work.title, 'Bài thơ kiểm thử');
            assert.equal(work.content, 'Dòng sông lặng lẽ trôi qua miền ký ức.');
            assert.equal(options.includePoemReport, true);
            assert.equal(typeof options.runCapabilityOnce, 'function');
            return {
                _raw: {
                    praiseCommentary: 'Khúc tán thưởng có căn cứ.',
                    goiMoCommentary: 'Lời gợi mở có căn cứ.',
                    poemReport: {
                        bangTrac: [{ lineNum: 1, text: 'Dòng sông', count: 2, pattern: 'B - B', lastSyllable: 'sông' }],
                        form: { form: 'Thơ tự do', confidence: 'free-verse', note: 'Dấu hiệu hình thức.' },
                        rhymes: { lastSyllables: ['sông'], rhymeParts: ['ong'], details: { chan: [], lung: [], lien: [], cach: [] } }
                    }
                }
            };
        };
        PoeticsCapability.extractSymbols = async (text, limit) => {
            called.push('poetics');
            assert.equal(text, 'Dòng sông lặng lẽ trôi qua miền ký ức.');
            assert.equal(limit, 8);
            return [{ keyword: 'dòng sông', type: 'Biểu tượng', mean: 'Dòng chảy thời gian.' }];
        };
        ContemplativeEngine.generate = (text, prompts) => {
            called.push('contemplative');
            assert.equal(text, 'Dòng sông lặng lẽ trôi qua miền ký ức.');
            assert.deepEqual(prompts, {});
            return ['Câu hỏi chiêm nghiệm'];
        };

        const result = await MocAI.analyzePoem(
            'Dòng sông lặng lẽ trôi qua miền ký ức.',
            { title: 'Bài thơ kiểm thử' }
        );
        assert.equal(typeof result.praiseCommentary, 'string');
        assert.equal(typeof result.goiMoCommentary, 'string');
        assert.deepEqual(result.contemplativeQuestions, ['Câu hỏi chiêm nghiệm']);
        assert.equal(result.report.form.form, 'Thơ tự do');
        assert.deepEqual(result.report.symbols, [{ keyword: 'dòng sông', type: 'Biểu tượng', mean: 'Dòng chảy thời gian.' }]);
        assert.deepEqual(called.sort(), ['analysis', 'contemplative', 'poetics']);
    } finally {
        AnalysisCapability.analyze = originalAnalyze;
        PoeticsCapability.extractSymbols = originalExtractSymbols;
        ContemplativeEngine.generate = originalGenerate;
    }
});

test('Standalone poem UI no longer owns a parallel poetry-analysis implementation', () => {
    const main = read('../js/main.js');
    assert.doesNotMatch(main, /POETRY_ANALYZER|function analyzeBangTrac|function checkRhymeDetails/);
    assert.match(main, /const reflection = await MocAI\.analyzePoem\(/);
    assert.match(main, /const report = reflection\?\.report/);
});

test('Năng lực nhận adapter dịch vụ theo request và mọi truy xuất dữ liệu dùng chung cổng Mộc', async () => {
    const { AnalysisCapability } = await import('../js/ai/capabilities/analysis.js');
    const originalAnalyze = AnalysisCapability.analyze;
    const originalMetadata = DataHub.getMetadata;
    const fixture = { id: 'moc-service-fixture', group: 'tinh-hoa', data: { title: 'Fixture' } };
    let hubReads = 0;
    try {
        DataHub.getMetadata = id => {
            hubReads += 1;
            return id === fixture.id ? fixture : null;
        };
        AnalysisCapability.analyze = async (_work, context) => ({
            answer: context.mocServices.dataHub.getMetadata(fixture.id).data.title,
            source: 'analysis',
            meta: []
        });
        const requestContext = MocAI.createRequestContext('service adapter');
        const result = await MocAI.invokeCapability('analysis', 'analyze', [{}, {}], {
            requestContext, target: 'service-adapter-fixture'
        });
        assert.equal(result.answer, 'Fixture');
        assert.equal(hubReads, 1);
        assert.ok(requestContext.capabilityLedger.has('system:data-hub:getMetadata:moc-service-fixture'));
    } finally {
        AnalysisCapability.analyze = originalAnalyze;
        DataHub.getMetadata = originalMetadata;
    }
});

test('Các tham chiếu thực thể trong Mộc tiếp tục dùng DataHub qua Request Context', () => {
    const master = read('../js/ai/moc-master.js');
    assert.match(master, /EntityExtractor\.resolveEntity\(understanding\.reference\.primaryId, \{ mocServices: createMocServiceContext\(requestContext\) \}\)/);
    assert.match(master, /EntityExtractor\.resolveEntity\(context\.targetEntity, \{ mocServices: createMocServiceContext\(requestContext\) \}\)/);
});

test('Diagnostics and conversation rendering route DataHub/Memory/Output through Mộc', () => {
    const audit = read('../js/audit.js');
    const output = read('../js/ai/output-ai.js');
    const dialogue = read('../js/ai/dialogue-engine.js');
    const master = read('../js/ai/moc-master.js');

    assert.doesNotMatch(audit, /DataHub\./);
    assert.match(audit, /MocAI\.getRecordMetadata\(/);
    assert.match(audit, /system:moc-output/);
    assert.match(output, /DialogueEngine\.processConversation\(query, result, options\)/);
    assert.match(dialogue, /options\?\.mocServices\?\.memory/);
    assert.match(master, /\[container, result, text, \{ requestContext, mocServices: createMocServiceContext\(requestContext\) \}\]/);
    assert.match(master, /if \(nextArgs\.length > 3\) nextArgs\[3\] = attach\(nextArgs\[3\]\)/);
});

test('Legacy InputAI diagnostics use Mộc request-scoped Memory and DataHub adapters', () => {
    const source = read('../js/ai/input-ai.js');
    assert.doesNotMatch(source, /MemoryEngine/);
    assert.match(source, /MocAI\.getRequestServices\(requestContext\)/);
    assert.match(source, /mocServices\.memory\.resolveContext\(/);
    assert.match(source, /EntityExtractor\.extract\(clean, serviceOptions\)/);
    assert.match(source, /EntityExtractor\.resolveEntity\(context\.targetEntity, serviceOptions\)/);
    assert.equal(typeof InputAI.parseIntent('Ai viết Truyện Kiều?').type, 'string');
});

test('Mộc sở hữu cổng Input và chuyển Memory/DataHub qua Request Context', () => {
    const main = read('../js/main.js');
    const master = read('../js/ai/moc-master.js');
    const input = read('../js/ai/input-understanding.js');
    const entity = read('../js/ai/nlp/entity-extractor.js');

    assert.match(main, /registerSystemModule\('moc-input', MocAI\.getInputService\(\)/);
    assert.match(main, /getSystemCapabilityMethods\('moc-input'\)/);
    assert.match(master, /invokeCapabilitySync\('system:moc-input', 'parse'/);
    assert.match(master, /invokeCapabilitySync\('system:moc-memory', 'clear'/);
    assert.match(input, /options\?\.mocServices\?\.memory/);
    assert.match(entity, /context\?\.mocServices\?\.dataHub/);
    assert.deepEqual(MocAI.getSystemCapabilityMethods('moc-input'), ['parse', 'analyze']);

    const requestContext = MocAI.createRequestContext('Ai viết Truyện Kiều?');
    const parsed = MocAI.invokeCapabilitySync('system:moc-input', 'parse', [
        'Ai viết Truyện Kiều?', { requestContext }
    ], { requestContext, target: 'Ai viết Truyện Kiều?' });
    assert.equal(typeof parsed.intent, 'string');
    assert.ok(requestContext.capabilityLedger.has('system:moc-input:parse:Ai viết Truyện Kiều?'));
    assert.ok(requestContext.capabilityLedger.has('system:moc-memory:getData:global'));
});

test('Request Context giữ input gốc bất biến xuyên suốt các lần gọi capability', () => {
    const original = 'Trăng trong Truyện Kiều?';
    const requestContext = MocAI.createRequestContext(original);
    assert.equal(requestContext.input.raw, original);
    assert.equal(requestContext.input.preservedText, original);
    assert.equal(Object.isFrozen(requestContext.input), true);
    assert.equal(Object.getOwnPropertyDescriptor(requestContext, 'input').writable, false);
    assert.equal(Reflect.set(requestContext.input, 'raw', 'Trang trong Truyện Kiều?'), false);
    assert.equal(requestContext.input.raw, original);
});

test('Mộc cung cấp một cổng gọi capability đã đăng ký và chia sẻ Promise trong cùng request', async () => {
    const capability = (await import('../js/ai/capabilities/analysis.js')).AnalysisCapability;
    const original = capability.analyze;
    const requestContext = MocAI.createRequestContext('fixture request');
    let calls = 0;
    const expected = { answer: 'Kết quả fixture' };
    try {
        capability.analyze = async () => {
            calls += 1;
            await new Promise(resolve => setImmediate(resolve));
            return expected;
        };
        const args = [{ id: 'fixture-work', title: 'Tác phẩm kiểm thử' }];
        const [first, second] = await Promise.all([
            MocAI.invokeCapability('analysis', 'analyze', args, { requestContext, target: 'fixture-work' }),
            MocAI.invokeCapability('analysis', 'analyze', args, { requestContext, target: 'fixture-work' })
        ]);
        assert.strictEqual(first, expected);
        assert.strictEqual(second, expected);
        assert.equal(calls, 1);
        assert.equal(requestContext.capabilityLedger.size, 1);
    } finally {
        capability.analyze = original;
    }
});

test('Cổng gọi capability từ chối method không được registry công bố', async () => {
    await assert.rejects(
        MocAI.invokeCapability('analysis', 'method-not-registered', [], {
            requestContext: MocAI.createRequestContext('invalid method')
        }),
        /chưa được Mộc đăng ký/
    );
});

test('Mộc điều phối hai chế độ lời bình qua một quick literary comment capability', () => {
    const originalQuickComment = LiteratureCapability.quickComment;
    const calls = [];
    try {
        LiteratureCapability.quickComment = (_work, { mode }) => {
            calls.push(mode);
            return mode === 'praise' ? 'Vẻ đẹp có căn cứ.' : 'Một hướng suy ngẫm.';
        };
        const requestContext = MocAI.createRequestContext('fortune fixture');
        const result = MocAI.synthesizeFortune(
            { id: 'fixture-fortune', title: 'Tác phẩm kiểm thử' },
            'binh-hoa',
            null,
            { requestContext }
        );
        assert.deepEqual(calls.sort(), ['open-depth', 'praise']);
        assert.equal(result.praiseCommentary, 'Vẻ đẹp có căn cứ.');
        assert.equal(result.goiMoCommentary, 'Một hướng suy ngẫm.');
        assert.equal(requestContext.capabilityLedger.size, 2);
    } finally {
        LiteratureCapability.quickComment = originalQuickComment;
    }
});


test('MocAI.invokeTask preserves mode when dispatching legacy quick-comment aliases', async () => {
    const originalQuickComment = LiteratureCapability.quickComment;
    let receivedMode = null;
    try {
        LiteratureCapability.quickComment = (_work, { mode }) => {
            receivedMode = mode;
            return 'Đã nhận đúng chế độ.';
        };
        const result = await MocAI.invokeTask(
            'quick-open-depth',
            [{ id: 'quick-comment-alias-fixture', cam_xuc: ['bình yên'] }],
            {
                requestContext: MocAI.createRequestContext('quick-comment-alias-fixture'),
                target: 'quick-comment-alias-fixture'
            }
        );
        assert.equal(receivedMode, 'open-depth');
        assert.equal(result, 'Đã nhận đúng chế độ.');
    } finally {
        LiteratureCapability.quickComment = originalQuickComment;
    }
});

test('Registry công bố đủ method phục vụ pipeline phân tích và truy xuất tác phẩm', () => {
    assert.equal(MocCapabilityRegistry.getMethodName('literature', 'get-work-info'), 'getWorkInfo');
    assert.equal(MocCapabilityRegistry.getMethodName('poetics', 'extract-symbols'), 'extractSymbols');
    assert.deepEqual(MocCapabilityRegistry.validate().invalid, []);
});

test('Các helper chuyên môn được công bố trong registry trước khi Mộc gọi', () => {
    assert.equal(MocCapabilityRegistry.getMethodName('literature', 'quick-literary-comment'), 'quickComment');
    assert.equal(MocCapabilityRegistry.getMethodName('comparison', 'find-common-thread'), 'findCommonThread');
    assert.deepEqual(MocCapabilityRegistry.validate().invalid, []);
});

test('RAG production path delegates every DataHub read through Mộc', () => {
    const rag = read('../js/runtime/rag-engine.js');
    const master = read('../js/ai/moc-master.js');
    assert.match(rag, /invokeCapability\('system:data-hub', method, args/);
    assert.match(master, /invokeCapability: \(capabilityId, methodName, args, invocationOptions = \{\}\)/);
    assert.doesNotMatch(rag, /await DataHub\.search\(question\)/);
    assert.doesNotMatch(rag, /DataHub\.getMetadata\?\./);
    assert.doesNotMatch(rag, /DataHub\.getDetail\(/);
});

test('Mọi lời gọi năng lực bất đồng bộ trong Master đều đi qua cổng Mộc', () => {
    const source = read('../js/ai/moc-master.js');
    assert.match(source, /async invokeCapability\(/);
    assert.match(source, /executeMocTaskOnce\(/);
    assert.doesNotMatch(source, /runMocTaskOnce\(/);
    assert.match(source, /MocAI\.invokeCapability\('analysis', 'analyze'/);
    assert.match(source, /MocAI\.invokeCapability\('system:data-hub', 'getMetadata'/);
});

test('Mộc dùng cùng cổng và cùng Request Context để gọi dịch vụ hệ thống', async () => {
    const service = {
        calls: 0,
        async read(key) {
            this.calls += 1;
            await new Promise(resolve => setImmediate(resolve));
            return { key, calls: this.calls };
        },
        forbidden() { throw new Error('must-not-run'); }
    };
    const registration = MocAI.registerSystemModule('moc-fixture-service', service, {
        path: 'tests/fixtures/moc-service.js',
        methods: ['read']
    });
    assert.equal(registration.ok, true);
    const requestContext = MocAI.createRequestContext('system capability fixture');
    const [first, second] = await Promise.all([
        MocAI.invokeCapability('system:moc-fixture-service', 'read', ['record-1'], {
            requestContext, target: 'record-1'
        }),
        MocAI.invokeCapability('system:moc-fixture-service', 'read', ['record-1'], {
            requestContext, target: 'record-1'
        })
    ]);
    assert.strictEqual(first, second);
    assert.equal(service.calls, 1);
    assert.equal(requestContext.capabilityLedger.size, 1);
    await assert.rejects(
        MocAI.invokeCapability('system:moc-fixture-service', 'forbidden', [], { requestContext }),
        /chưa được Mộc đăng ký/
    );
});

test('Các capability dữ liệu dùng adapter Mộc theo Request Context thay vì gọi DataHub trực tiếp', () => {
    for (const path of [
        '../js/ai/capabilities/knowledge.js',
        '../js/ai/capabilities/history.js',
        '../js/ai/capabilities/comparison.js',
        '../js/ai/capabilities/character.js',
        '../js/ai/capabilities/literature.js'
    ]) {
        const source = read(path);
        assert.match(source, /context\?\.mocServices\?\.dataHub/);
        assert.doesNotMatch(source, /(?<!get)DataHub\.(?:getMetadata|getDetail|getGraph|getWorksByAuthor|getWorksByGenre|resolveIdFromQuery)\(/);
    }
    const core = read('../js/ai/core.js');
    assert.match(core, /resolveAndFetch\(idOrTitle, options = \{\}\)/);
    assert.match(core, /const dataHub = options\?\.dataHub \|\| options\?\.mocServices\?\.dataHub \|\| DataHub/);
});

test('Mộc kiểm chứng hợp đồng đầu ra và không tự nhận đã xác minh sự thật khi thiếu bằng chứng', () => {
    const grounded = MocAI.verifyResult({
        answer: 'Kết quả có bản ghi đối chiếu.',
        source: 'moc-rag',
        meta: [{ id: 'fixture-work', title: 'Tác phẩm kiểm thử' }]
    });
    assert.equal(grounded.ok, true);
    assert.equal(grounded.status, 'evidence-linked');
    assert.deepEqual(grounded.evidenceIds, ['fixture-work']);

    const nonEvidentiary = MocAI.verifyResult({
        answer: 'Chưa đủ dữ liệu để xác minh.',
        source: 'moc-rag-empty',
        meta: []
    });
    assert.equal(nonEvidentiary.ok, true);
    assert.equal(nonEvidentiary.status, 'no-evidence-required-or-available');

    const malformed = MocAI.verifyResult({
        answer: '',
        source: 'moc-rag',
        meta: 'not-an-array'
    });
    assert.equal(malformed.ok, false);
    assert.ok(malformed.issues.includes('answer-missing-or-empty'));
    assert.ok(malformed.issues.includes('metadata-not-array'));
});

test('Mộc công bố một chủ thể điều phối và một chủ sở hữu năng lực', () => {
    const status = MocAI.getArchitectureStatus();
    assert.equal(status.orchestrator, 'moc');
    assert.equal(status.orchestratorCount, 1);
    assert.equal(status.capabilityOwner, 'moc');
    assert.equal(status.capabilityCount, 11);
    assert.deepEqual(status.invalidCapabilities, []);
});

test('Bản đồ kiến trúc công bố một cổng gọi chung cho capability và system service', () => {
    const status = MocAI.getArchitectureStatus();
    assert.equal(status.invocationGateway.name, 'MocAI.invokeCapability');
    assert.equal(status.invocationGateway.requestScoped, true);
    assert.equal(status.invocationGateway.sharesInFlightPromises, true);
    assert.ok(status.invocationGateway.systemServiceCount >= 1);
    assert.ok(status.invocationGateway.systemMethodCount >= 1);
    assert.ok(status.systemModules.some(module =>
        module.id === 'moc-fixture-service' && module.methods.includes('read')
    ));
});

test('Mộc điều phối qua capability registry và xác thực đủ 11 năng lực', () => {
    const validation = MocAI.validate();
    assert.equal(validation.ok, true, JSON.stringify(validation.errors));
    assert.equal(validation.totalCapabilities, 11);
    assert.deepEqual(validation.capabilityRegistry.invalid, []);
    assert.equal(MocCapabilityRegistry.getAllCapabilityIds().length, 11);
});

test('MocAI.validate gọi capability registry đúng một lần và bắt lỗi tại cùng một cổng', () => {
    const originalValidate = MocCapabilityRegistry.validate;
    let calls = 0;
    try {
        MocCapabilityRegistry.validate = () => {
            calls += 1;
            return originalValidate.call(MocCapabilityRegistry);
        };
        const result = MocAI.validate();
        assert.equal(calls, 1);
        assert.equal(result.ok, true, JSON.stringify(result.errors));
    } finally {
        MocCapabilityRegistry.validate = originalValidate;
    }

    calls = 0;
    try {
        MocCapabilityRegistry.validate = () => {
            calls += 1;
            throw new Error('registry-fixture-failure');
        };
        const result = MocAI.validate();
        assert.equal(calls, 1);
        assert.equal(result.ok, false);
        assert.ok(result.errors.some(error => error.includes('registry-fixture-failure')));
    } finally {
        MocCapabilityRegistry.validate = originalValidate;
    }
});

test('Không còn import Hybrid router trong Mộc Master; UI đi qua cùng dispatch', () => {
    const source = read('../js/ai/moc-master.js');
    const canonical = read('../js/ai/moc-master.js');
    const ui = read('../js/ask-dao.js');
    assert.doesNotMatch(source, /from ['"].*moc-hybrid\.js['"]/);
    assert.match(source, /await this\.dispatch\(text,\s*\{/);
    assert.match(canonical, /export const MasterAI = MocAI/);
    assert.match(ui, /MocAI\.processQuery/);
});

test('Mộc giữ hợp đồng phân biệt tìm kiếm danh mục và câu trả lời AI', async () => {
    const originalDispatch = MocAI.dispatch;
    try {
        MocAI.dispatch = async () => ({
            answer: 'Kết quả tra cứu danh mục.',
            source: 'agent-guided-search',
            meta: [{ id: 'truyen-kieu', title: 'Truyện Kiều' }]
        });
        assert.deepEqual(
            await MocAI.processQuery({ value: 'Truyện Kiều' }, null),
            { type: 'search' }
        );

        MocAI.dispatch = async () => ({
            answer: 'Chưa tìm thấy dữ liệu đủ phù hợp.',
            source: 'agent-guided-search',
            meta: []
        });
        assert.deepEqual(
            await MocAI.processQuery({ value: 'Từ khóa không có trong kho' }, null),
            { type: 'answered' }
        );

        MocAI.dispatch = async () => ({
            answer: 'Câu trả lời có đối chiếu.',
            source: 'moc-rag',
            meta: []
        });
        assert.deepEqual(
            await MocAI.processQuery({ value: 'Truyện Kiều được viết khi nào?' }, null),
            { type: 'answered' }
        );
    } finally {
        MocAI.dispatch = originalDispatch;
    }
});

test('Legacy Hybrid module chỉ forward sang Mộc, không giữ cache hay template router', () => {
    const source = read('../js/ai/moc-hybrid.js');
    assert.match(source, /await MocAI\.dispatch\(sanitizedQuestion, enrichedOptions\)/);
    assert.doesNotMatch(source, /answerCache|TEMPLATES|tryAgentResponse|callMoc/);
});

test('typing or clearing a search invalidates an older in-flight Mộc response', async () => {
    const container = {};
    const originalDispatch = MocAI.dispatch;
    let finishDispatch;
    try {
        MocAI.dispatch = () => new Promise(resolve => { finishDispatch = resolve; });
        const pending = MocAI.processQuery({ value: 'Câu hỏi cũ' }, container);
        while (!finishDispatch) await new Promise(resolve => setImmediate(resolve));
        assert.equal(MocAI.cancelPendingQuery(container), true);
        finishDispatch({ answer: 'Phản hồi cũ không được phép hiển thị.', source: 'moc-rag', meta: [] });
        assert.deepEqual(await pending, { type: 'superseded' });
    } finally {
        MocAI.dispatch = originalDispatch;
    }
});

test('Mộc cancellation API safely ignores missing containers', () => {
    assert.equal(MocAI.cancelPendingQuery(null), false);
    assert.equal(MocAI.cancelPendingQuery(undefined), false);
});

test('pressing Enter cancels the pending debounced catalogue render before Mộc responds', () => {
    const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
    assert.match(main, /renderInputState\.cancel\(\);\s*handleSmartSearch\(config\);/);
});

test('empty search submission invalidates any older pending Mộc request', () => {
    const askDao = read('../js/ask-dao.js');
    assert.match(askDao, /if \(!text\) \{\s*MocAI\.cancelPendingQuery\(container\);/);
});

test('diagnostic InputAI continues when one registered capability detector throws', () => {
    const capabilityId = MocCapabilityRegistry.getAllCapabilityIds()[0];
    const info = getMocCapabilityInfo(capabilityId);
    const originalDetector = info.specialDetector;
    let receivedOptions = null;
    info.specialDetector = (_text, options) => {
        receivedOptions = options;
        throw new Error('fixture detector failure');
    };
    try {
        const result = InputAI.parseIntent('một câu chưa phân loại');
        assert.equal(result.type, 'search');
        assert.equal(result.mode, 'search');
        assert.ok(receivedOptions?.requestContext);
        assert.ok(receivedOptions?.mocServices);
    } finally {
        info.specialDetector = originalDetector;
    }
});


test('Router adapters are invoked only through Mộc capability gateway', () => {
    const source = read('../js/ai/moc-master.js');
    assert.match(source, /invokeCapability\('system:ui-router', 'switchView'/);
    assert.match(source, /invokeCapability\('system:ui-router', 'gotoEncyclopediaById'/);
    assert.match(source, /invokeCapabilitySync\('system:ui-router', 'setCancelSearch'/);
});

test('Mộc is the single gateway to the router through injected workspace adapters', async () => {
    const calls = [];
    const connected = MocAI.connectWorkspace({
        switchView: async viewId => { calls.push(['view', viewId]); return true; },
        navigateToRecord: async target => { calls.push(['record', target.id]); return { ok: true, id: target.id }; },
        setCancelNavigationSearch: callback => { calls.push(['cancel-adapter', typeof callback]); }
    });

    assert.equal(connected.ok, true);
    assert.deepEqual(connected.connected, {
        router: true,
        recordNavigation: true,
        navigationCancellation: true
    });
    assert.equal(await MocAI.switchView('encyclopedia'), true);
    assert.deepEqual(
        await MocAI.navigateToRecord({ id: 'work-moc-fixture' }),
        { ok: true, id: 'work-moc-fixture' }
    );
    assert.equal(MocAI.setNavigationSearchCanceller(() => {}), true);
    assert.deepEqual(calls, [
        ['view', 'encyclopedia'],
        ['record', 'work-moc-fixture'],
        ['cancel-adapter', 'function']
    ]);

    MocAI.connectWorkspace({});
    assert.equal(await MocAI.switchView('home'), false);
    assert.deepEqual(await MocAI.navigateToRecord('work-moc-fixture'), {
        ok: false,
        reason: 'workspace-router-not-connected'
    });
});

test('Mộc exposes a local Ngọc Thanh model port but does not pretend a model is installed', async () => {
    assert.deepEqual(MocAI.getModelRuntimeStatus(), {
        connected: false,
        kind: 'local',
        product: 'ngoc-thanh',
        modelId: null
    });
    assert.deepEqual(
        await MocAI.invokeLocalModel('literary-analysis', { text: 'fixture' }),
        { status: 'unavailable', reason: 'no-local-ngoc-thanh-model-connected' }
    );

    const rejected = MocAI.attachLocalModelRuntime({
        kind: 'remote',
        product: 'ngoc-thanh',
        modelId: 'remote-fixture',
        infer: async () => ({ text: 'not allowed' })
    });
    assert.equal(rejected.ok, false);

    const attached = MocAI.attachLocalModelRuntime({
        kind: 'local',
        product: 'ngoc-thanh',
        modelId: 'ngoc-thanh-fixture',
        infer: async request => ({ task: request.task, accepted: true })
    });
    assert.equal(attached.ok, true);
    assert.equal(MocAI.getModelRuntimeStatus().modelId, 'ngoc-thanh-fixture');
    assert.deepEqual(
        await MocAI.invokeLocalModel('literary-analysis', { text: 'fixture' }),
        {
            status: 'ok',
            modelId: 'ngoc-thanh-fixture',
            result: { task: 'literary-analysis', accepted: true }
        }
    );

    assert.deepEqual(MocAI.attachLocalModelRuntime(null), { ok: true, connected: false });
});

test('Mộc điều phối module theo dependency và kiểm tra sức khỏe theo thứ tự', async () => {
    const calls = [];
    const foundation = {};
    const retrieval = {};

    assert.equal(MocAI.registerSystemModule('moc-fixture-foundation', foundation, {
        path: 'tests/fixtures/foundation.js',
        layer: 'fixture',
        phases: ['moc-fixture-phase'],
        initialize: () => { calls.push('foundation:init'); return true; },
        healthCheck: (_context, instance) => { calls.push('foundation:health'); return instance === foundation; }
    }).ok, true);

    assert.equal(MocAI.registerSystemModule('moc-fixture-retrieval', retrieval, {
        path: 'tests/fixtures/retrieval.js',
        layer: 'fixture',
        dependencies: ['moc-fixture-foundation'],
        phases: ['moc-fixture-phase'],
        initialize: () => { calls.push('retrieval:init'); return true; },
        healthCheck: (_context, instance) => { calls.push('retrieval:health'); return instance === retrieval; }
    }).ok, true);

    const result = await MocAI.coordinateSystem('moc-fixture-phase', { test: true });
    assert.equal(result.ok, true, JSON.stringify(result.modules));
    assert.deepEqual(calls, [
        'foundation:init',
        'foundation:health',
        'retrieval:init',
        'retrieval:health'
    ]);
    assert.equal(result.total, 2);
    assert.equal(result.ready, 2);
});



test('System module đăng ký là nguồn allowlist có thẩm quyền, kể cả khi danh sách rỗng', async () => {
    const methods = MocAI.getSystemCapabilityMethods('data-hub');
    assert.ok(methods.includes('getMetadata'));
    assert.ok(methods.includes('getDetail'));

    // Use an isolated fixture ID: replacing the production "search" module
    // would leak an empty allowlist into later tests that exercise Mộc-owned RAG.
    const registration = MocAI.registerSystemModule('moc-fixture-empty-allowlist', {
        search() { return []; }
    }, { methods: [] });
    assert.equal(registration.ok, true);

    await assert.rejects(
        MocAI.invokeCapability('system:moc-fixture-empty-allowlist', 'search', ['không được gọi']),
        /chưa được Mộc đăng ký/
    );

    const main = read('../js/main.js');
    assert.match(main, /methods: MocAI\.getSystemCapabilityMethods\('data-hub'\)/);
    assert.match(main, /methods: MocAI\.getSystemCapabilityMethods\('search'\)/);
});


test('Mộc truyền Request Context và service adapters vào toàn bộ bước hiểu đầu vào', () => {
    const master = read('../js/ai/moc-master.js');
    const input = read('../js/ai/input-understanding.js');
    const entities = read('../js/ai/nlp/entity-extractor.js');
    const main = read('../js/main.js');

    const inputContexts = master.match(
        /const mocServices = createMocServiceContext\(requestContext\);\s+const inputOptions = \{\s+requestContext,\s+mocServices,\s+memoryData: mocServices\.memory\.getData\(\)\s+\};/g
    ) || [];
    assert.equal(inputContexts.length, 2, 'dispatch and UI entry must share Mộc service adapters');
    assert.match(input, /options\?\.mocServices\?\.memory \|\| MemoryEngine/);
    assert.match(entities, /context\?\.mocServices\?\.dataHub \|\| DataHub/);
    assert.match(main, /getSystemCapabilityMethods\('moc-input'\)/);
    assert.match(main, /registerSystemModule\('moc-input',[\s\S]*?methods: MocAI\.getSystemCapabilityMethods\('moc-input'\)/);
});


test('Giao diện Bách Khoa gọi Search và DataHub qua cổng Mộc, không gọi service trực tiếp', () => {
    const render = read('../js/render.js');
    assert.match(render, /MocAI\.getRecordDetail\(/);
    assert.match(render, /MocAI\.getRecordMetadata\(/);
    assert.match(render, /MocAI\.getRecordGraph\(/);
    assert.match(render, /MocAI\.invokeCapability\('system:search', 'search'/);
    assert.match(render, /MocAI\.prepareSearchIndex\(/);
    assert.doesNotMatch(render, /\bDataHub\s*\./);
    assert.doesNotMatch(render, /\bVDSearchEngine\s*\./);
});


test('Mộc injects request-scoped service adapters into OutputAI and DialogueEngine', () => {
    const master = read('../js/ai/moc-master.js');
    assert.match(
        master,
        /this\.invokeCapability\('system:moc-output', 'render', \[container, result, text, \{ requestContext, mocServices: createMocServiceContext\(requestContext\) \}\]/
    );
    assert.match(master, /target: 'render:' \+ text/);
});

test('Dialogue output uses the request-scoped Mộc memory adapter instead of opening a second memory path', () => {
    const calls = [];
    const memory = {
        resolveContext(query, options) {
            calls.push({ method: 'resolveContext', query, options });
            return { targetEntity: 'work-test' };
        },
        logKnowledgeGap(query) {
            calls.push({ method: 'logKnowledgeGap', query });
            return true;
        }
    };
    DialogueEngine.processConversation('câu hỏi tiếp nối', {
        source: 'error',
        answer: ''
    }, { mocServices: { memory } });

    assert.deepEqual(calls.map(call => call.method), ['resolveContext', 'logKnowledgeGap']);
    assert.equal(calls[0].query, 'câu hỏi tiếp nối');
    assert.deepEqual(calls[0].options, { excludeLatest: true });

    calls.length = 0;
    for (const [source, answer] of [
        ['moc-rag-empty', 'Không đủ căn cứ.'],
        ['moc-rag-error', 'Lỗi truy xuất.'],
        ['agent-guided-search', 'Chưa tìm thấy dữ liệu đủ phù hợp.']
    ]) {
        DialogueEngine.processConversation('truy vấn ' + source, { source, answer }, { mocServices: { memory } });
    }
    assert.deepEqual(calls.filter(call => call.method === 'logKnowledgeGap').map(call => call.query), [
        'truy vấn moc-rag-empty', 'truy vấn moc-rag-error', 'truy vấn agent-guided-search'
    ]);
    for (const source of ['moc-rag-empty', 'moc-rag-error', 'moc-rag-cancelled', 'moc-verification-fallback']) {
        assert.equal(DialogueEngine.generateFollowUp({ source, answer: 'x' }), '');
    }

    const output = read('../js/ai/output-ai.js');
    assert.match(output, /DialogueEngine\.processConversation\(query, result, options\)/);
});


test('Cổng async và sync dùng chung một bộ phân giải capability, allowlist và Request Context', () => {
    const master = read('../js/ai/moc-master.js');
    const asyncStart = master.indexOf('    async invokeCapability(');
    const syncStart = master.indexOf('    invokeCapabilitySync(');
    const syncEnd = master.indexOf('// Mọi suy luận, quyết định và kiểm chứng đầu ra', syncStart);
    assert.ok(asyncStart >= 0 && syncStart > asyncStart && syncEnd > syncStart);
    const asyncGateway = master.slice(asyncStart, syncStart);
    const syncGateway = master.slice(syncStart, syncEnd);

    assert.match(master, /function prepareMocCapabilityInvocation\(/);
    assert.match(asyncGateway, /prepareMocCapabilityInvocation\(capabilityId, methodName, args, options\)/);
    assert.match(syncGateway, /prepareMocCapabilityInvocation\(capabilityId, methodName, args, options\)/);
    assert.doesNotMatch(asyncGateway, /MocCapabilityRegistry\.getCapabilityInfo/);
    assert.doesNotMatch(syncGateway, /MocCapabilityRegistry\.getCapabilityInfo/);
});


test('SmartInputParser forwards request-scoped Mộc services to registered special detectors', () => {
    const info = getMocCapabilityInfo('character');
    const originalDetector = info.specialDetector;
    const sentinelServices = { dataHub: {} };
    let receivedOptions = null;
    info.specialDetector = (_text, options) => {
        receivedOptions = options;
        return null;
    };
    try {
        SmartInputParser.parse('Nguyễn Du là ai', { mocServices: sentinelServices });
        assert.equal(receivedOptions?.mocServices, sentinelServices);
    } finally {
        info.specialDetector = originalDetector;
    }
});

test('AnalysisCapability rejects arrays instead of treating them as work records', async () => {
    const result = await AnalysisCapability.analyze(['not', 'a', 'work']);
    assert.equal(result.source, 'analysis');
    assert.equal(result._raw.strength, 'Yếu');
    assert.match(result.answer, /Chưa có đủ nội dung để phân tích/);
});

test('Contemplative prompts remain domain data and are not polluted with request services', async () => {
    const prompts = { imagery: ['ánh trăng'] };
    const requestContext = MocAI.createRequestContext('Bài thơ có ánh trăng');
    const original = ContemplativeEngine.generate;
    let received;
    try {
        ContemplativeEngine.generate = (text, value) => {
            received = value;
            return ['Câu hỏi gắn với hình ảnh ánh trăng'];
        };
        const result = await MocAI.invokeCapability(
            'system:contemplative',
            'generate',
            ['Bài thơ có ánh trăng', prompts],
            { requestContext, target: 'Bài thơ có ánh trăng' }
        );
        assert.deepEqual(received, prompts);
        assert.deepEqual(result, ['Câu hỏi gắn với hình ảnh ánh trăng']);
    } finally {
        ContemplativeEngine.generate = original;
    }
});


test('Pipeline phân tích liên kết thêm tác phẩm cùng nhãn cảm xúc từ DataHub, không tự suy diễn', () => {
    const master = read('../js/ai/moc-master.js');
    const start = master.indexOf('async function runMultiPerspectivePipeline');
    const end = master.indexOf('// PHẦN 5: XỬ LÝ CÂU HỎI NGẮN', start);
    assert.ok(start >= 0 && end > start, 'Không tìm thấy pipeline phân tích đa chiều');
    const pipeline = master.slice(start, end);
    assert.ok(pipeline.includes('getWorksByMood'));
    assert.ok(pipeline.includes('item.id !== work.id'));
    assert.ok(pipeline.includes('.slice(0, 3)'));
    assert.ok(pipeline.includes('findRelated'));
    assert.ok(pipeline.includes('Liên kết cảm xúc'));
    assert.ok(pipeline.includes('Mạng lưới quan hệ'));
    assert.ok(pipeline.includes('relatedInfo.meta'));
});
