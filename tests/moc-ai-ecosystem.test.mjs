import test from 'node:test';
import assert from 'node:assert/strict';
import { createMocEcosystem } from '../js/ai/ai-ecosystem.js';
import { MocAI, MasterAI } from '../js/ai/moc-master.js';
import { MocCapabilityMap } from '../js/ai/capabilities/index.js';

function createFixture() {
    const methods = {
        literature: { findAuthor: 'findAuthor' },
        poetics: { analyze: 'analyze' },
        character: { getCharacter: 'getCharacter' },
        'khuc-tan-thuong': { praise: 'praise' },
        'goi-mo': { suggest: 'suggest' },
        fortune: { calculate: 'calculate' },
        knowledge: { lookup: 'lookup' },
        history: { findWorksByEra: 'findWorksByEra' },
        analysis: { analyze: 'analyze' },
        comparison: { compare: 'compare' },
        translation: { translate: 'translate' }
    };
    const calls = [];
    const capabilityRegistry = {
        getCapabilityInfo(id) {
            return methods[id] ? { name: id, methods: methods[id] } : null;
        },
        validate() {
            return { ok: true, totalCapabilities: 11, invalid: [] };
        }
    };
    const ecosystem = createMocEcosystem({
        capabilityRegistry,
        invokeCapability: async (...args) => {
            calls.push(args);
            return { answer: 'fixture-result', source: args[0], meta: [] };
        },
        verifyResult: result => ({ ok: Boolean(result?.answer), status: 'checked' }),
        getGovernanceSnapshot: () => ({ ok: true, owner: 'moc' }),
        internalModuleHandlers: {
            inference: {
                infer: async args => ({ status: 'ok', task: args[0] }),
                getStatus: () => ({ connected: false })
            },
            games: {
                getModes: () => ['fixture-mode'],
                start: async args => ({ ok: true, args }),
                next: async args => ({ ok: true, args }),
                submit: async args => ({ ok: true, args }),
                respond: async args => ({ ok: true, args }),
                finish: args => ({ ok: true, args }),
                getSession: args => ({ id: args[0] })
            },
            'data-extraction': {
                getDatasetSummary: () => [{ dataset: 'works', loaded: true, count: 2, fields: ['id', 'title'] }],
                extractRecords: args => ({ ok: true, dataset: args[0], records: [{ id: 'work-1', title: 'Fixture' }] }),
                extractRecordById: args => ({ ok: true, dataset: args[0], id: args[1], found: true, record: { id: args[1] } }),
                extractDetailById: async args => ({ ok: true, id: args[0], group: 'triet-thuyet', record: { id: args[0], title: 'Fixture detail' } }),
                validateExtractedRecords: args => ({ ok: true, total: args[0].length, invalidIndexes: [], missingIdIndexes: [], duplicateIds: [] })
            }
        }
    });
    return { ecosystem, calls };
}

test('Mộc ecosystem registers eight specialist groups with their own Masters and module bundles', () => {
    const { ecosystem } = createFixture();
    const agents = ecosystem.listAgents();
    assert.deepEqual(agents.map(agent => agent.id), ['van-hoc', 'ngu-lieu', 'trich-xuat', 'hoc-thuat', 'kiem-dinh', 'suy-luan', 'ngon-ngu', 'game']);
    for (const agent of agents) {
        assert.ok(agent.master.id);
        assert.equal(agent.master.reportsTo, 'moc');
        assert.ok(agent.modules.length > 0);
        assert.ok(agent.modules.every(module => module.available));
    }
    const literatureMaster = ecosystem.getMaster('van-hoc');
    assert.equal(literatureMaster.id, 'master-van-hoc');
    assert.equal(literatureMaster.authorize('literature', 'findAuthor').allowed, true);
    assert.equal(literatureMaster.authorize('knowledge', 'lookup').allowed, false);
    assert.match(ecosystem.getAgent('van-hoc').collaborationGuidance, /AI Ngữ liệu/);
    assert.match(ecosystem.getAgent('trich-xuat').collaborationGuidance, /DataHub/);
    assert.equal(ecosystem.getMaster('trich-xuat').authorize('data-extraction', 'extractRecords').allowed, true);
    assert.equal(ecosystem.getMaster('trich-xuat').authorize('data-extraction', 'extractDetailById').allowed, true);
    assert.equal(ecosystem.getMaster('trich-xuat').authorize('knowledge', 'lookup').allowed, false);
    assert.equal(typeof literatureMaster.delegateFromMoc, 'undefined');
});

test('Mộc can delegate a registered module through the specialist Master', async () => {
    const { ecosystem, calls } = createFixture();
    const response = await ecosystem.delegateFromMoc('van-hoc', 'literature', 'findAuthor', ['Truyện Kiều']);
    assert.equal(response.ok, true);
    assert.equal(response.masterId, 'master-van-hoc');
    assert.equal(response.result.answer, 'fixture-result');
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], 'literature');
});

test('specialist AI cannot receive modules outside its own bundle', async () => {
    const { ecosystem, calls } = createFixture();
    const response = await ecosystem.delegateFromMoc('van-hoc', 'knowledge', 'lookup', ['test']);
    assert.equal(response.ok, false);
    assert.equal(response.code, 'MODULE_OUT_OF_SCOPE');
    assert.equal(calls.length, 0);
});

test('specialist AI cannot invoke an unregistered method', async () => {
    const { ecosystem, calls } = createFixture();
    const response = await ecosystem.delegateFromMoc('ngu-lieu', 'knowledge', 'deleteAll', []);
    assert.equal(response.ok, false);
    assert.equal(response.code, 'METHOD_NOT_REGISTERED');
    assert.equal(calls.length, 0);
});

test('verification group uses Mộc-provided verification and registry validation only', async () => {
    const { ecosystem } = createFixture();
    const checked = await ecosystem.delegateFromMoc('kiem-dinh', 'verification', 'verifyResult', [{ answer: 'ok' }]);
    const registry = await ecosystem.delegateFromMoc('kiem-dinh', 'verification', 'validateCapabilityRegistry', []);
    assert.equal(checked.ok, true);
    assert.equal(checked.result.status, 'checked');
    assert.equal(registry.result.ok, true);
});

test('Master Trường can audit and report but has no delegation or mutation authority', () => {
    const { ecosystem } = createFixture();
    const master = ecosystem.masterTruong;
    assert.equal(master.reportsTo, 'moc');
    assert.equal(master.audit().owner, 'moc');
    assert.equal(typeof master.getReport, 'function');
    assert.equal(master.delegateFromMoc, undefined);
    assert.equal(master.setPermissions, undefined);
});

test('Mộc receives an audit trail for delegation decisions', async () => {
    const { ecosystem } = createFixture();
    await ecosystem.delegateFromMoc('van-hoc', 'literature', 'findAuthor', ['Truyện Kiều']);
    await ecosystem.delegateFromMoc('van-hoc', 'knowledge', 'lookup', []);
    const log = ecosystem.getAuditLog();
    assert.ok(log.some(item => item.status === 'completed'));
    assert.ok(log.some(item => item.status === 'denied'));
    assert.equal(ecosystem.getStatus().root, 'moc');
});

test('AI Điều phối relays messages and exposes inboxes only through the Mộc-owned broker', () => {
    const { ecosystem } = createFixture();
    const sent = ecosystem.sendMessageFromMoc({
        toAgentId: 'van-hoc',
        taskId: 'task-1',
        message: 'Phân tích hình tượng nhân vật.',
        context: { source: 'moc' }
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.message.from, 'moc');
    assert.equal(sent.message.to, 'van-hoc');
    assert.equal(sent.message.channel, 'ai-dieu-phoi');
    assert.equal(ecosystem.getMessagesForAgent('van-hoc').length, 1);
    assert.equal(ecosystem.getMessagesForAgent('ngu-lieu').length, 0);
    assert.equal(ecosystem.getMaster('van-hoc').sendMessage, undefined);
    assert.equal(ecosystem.getMaster('van-hoc').coordinate, undefined);
});

test('AI Điều phối runs a validated collaboration plan sequentially and passes prior results to the next specialist', async () => {
    const { ecosystem, calls } = createFixture();
    const response = await ecosystem.coordinateFromMoc({
        task: 'Đối chiếu thông tin tác phẩm và phân tích ý nghĩa.',
        context: { workId: 'fixture-work' },
        participants: [
            { agentId: 'ngu-lieu', moduleId: 'knowledge', methodName: 'lookup', args: ['fixture-work'] },
            { agentId: 'van-hoc', moduleId: 'literature', methodName: 'findAuthor', args: ['fixture-work'] },
            { agentId: 'hoc-thuat', moduleId: 'analysis', methodName: 'analyze', args: ['fixture-work'] }
        ]
    });
    assert.equal(response.ok, true);
    assert.equal(response.coordinator, 'ai-dieu-phoi');
    assert.equal(response.results.length, 3);
    assert.equal(calls.length, 3);
    assert.equal(calls[1][3].collaboration.coordinator, 'ai-dieu-phoi');
    assert.equal(calls[1][3].collaboration.previousResults.length, 1);
    assert.match(calls[1][3].collaboration.instructions, /AI Học thuật/);
    assert.ok(calls[1][3].collaboration.sharedRules.length >= 5);
    assert.equal(calls[2][3].collaboration.previousResults.length, 2);
    assert.equal(ecosystem.getMessagesForAgent('ngu-lieu').length, 1);
    assert.equal(ecosystem.getMessagesForAgent('van-hoc').length, 1);
    assert.equal(ecosystem.getMessagesForAgent('hoc-thuat').length, 1);
    assert.ok(ecosystem.getAuditLog().some(item =>
        item.actor === 'ai-dieu-phoi' && item.action === 'collaboration' && item.status === 'completed'
    ));
});

test('AI Điều phối rejects unauthorized plans before running any specialist', async () => {
    const { ecosystem, calls } = createFixture();
    const response = await ecosystem.coordinateFromMoc({
        task: 'Invalid plan',
        participants: [
            { agentId: 'van-hoc', moduleId: 'knowledge', methodName: 'lookup', args: [] }
        ]
    });
    assert.equal(response.ok, false);
    assert.equal(response.code, 'COLLABORATION_PLAN_NOT_AUTHORIZED');
    assert.equal(calls.length, 0);
});

test('production Mộc exposes the hierarchy while legacy MasterAI remains the same root object', () => {
    assert.equal(MasterAI, MocAI);
    const status = MocAI.getEcosystemStatus();
    assert.equal(status.root, 'moc');
    assert.equal(status.agents.length, 8);
    assert.ok(status.agents.every(agent => agent.ready));
    assert.equal(status.ok, true);
    assert.equal(status.operational, false);
    assert.ok(status.degradedModules.some(module => module.moduleId === 'inference' && module.status === 'runtime-disconnected'));
    assert.ok(status.degradedModules.some(module => module.moduleId === 'translation' && module.status === 'limited'));
    assert.equal(MocAI.validate().ecosystemStatus.ok, true);
    assert.equal(MocAI.getFullModuleCatalog().capabilities.length, 11);
    assert.equal(MocAI.getFullModuleCatalog().modules.length, 15);
    assert.equal(MocAI.masterTruong.reportsTo, 'moc');
    assert.equal(MocAI.aiCoordinator.id, 'ai-dieu-phoi');
    assert.equal(MocAI.aiCoordinator.reportsTo, 'moc');
    assert.equal(typeof MocAI.coordinateSpecialists, 'function');
    assert.equal(MocAI.getFullModuleCatalog().coordinator.id, 'ai-dieu-phoi');
    assert.equal(typeof MocAI.getSpecialistMaster('ngu-lieu').getStatus, 'function');
});

test('Mộc exposes read-only data extraction through Master Trích xuất', async () => {
    const summary = MocAI.dataExtraction.getDatasetSummary();
    assert.ok(Array.isArray(summary));
    assert.ok(summary.some(item => item.dataset === 'works'));
    const extracted = MocAI.dataExtraction.extractRecords('works', { limit: 2, fields: ['id', 'title'] });
    assert.equal(extracted.ok, true);
    assert.equal(extracted.dataset, 'works');
    assert.ok(Array.isArray(extracted.records));
    const byId = MocAI.dataExtraction.extractRecordById('works', 'fixture-id');
    assert.equal(byId.ok, true);
    assert.equal(byId.id, 'fixture-id');
    const detail = await MocAI.dataExtraction.extractDetailById('fixture-detail-id', ['title']);
    assert.equal(detail.ok, true);
    assert.equal(detail.group, 'triet-thuyet');
    const validation = MocAI.dataExtraction.validateRecords([{ id: 'fixture-id' }]);
    assert.equal(validation.ok, true);
    assert.ok(MocAI.getEcosystemAuditLog().some(item =>
        item.actor === 'master-trich-xuat' && item.action === 'execute-module-sync' && item.status === 'completed'
    ));
    assert.equal(MocAI.getSpecialistMaster('trich-xuat').authorize('data-extraction', 'extractRecords').allowed, true);
    assert.equal(MocAI.getSpecialistMaster('trich-xuat').authorize('games', 'start').allowed, false);
});

test('production capability gateway automatically delegates through the owning specialist Master', async () => {
    const capability = MocCapabilityMap.literature;
    const original = capability.findAuthor;
    capability.findAuthor = async () => ({
        answer: 'Delegated fixture answer.',
        source: 'literature',
        meta: [{ id: 'fixture-work' }]
    });
    try {
        const result = await MocAI.invokeCapability('literature', 'findAuthor', ['fixture']);
        assert.equal(result.answer, 'Delegated fixture answer.');
        const log = MocAI.getEcosystemAuditLog();
        assert.ok(log.some(item =>
            item.actor === 'master-van-hoc'
            && item.action === 'execute-module'
            && item.status === 'completed'
        ));
    } finally {
        capability.findAuthor = original;
    }
});

test('Mộc delegates verification tasks to the verification specialist without granting root controls', async () => {
    const result = await MocAI.delegateToAI('kiem-dinh', 'verification', 'verifyResult', [
        { answer: 'grounded', source: 'fixture', meta: [{ id: 'record-1' }] }
    ]);
    assert.equal(result.ok, true);
    assert.equal(result.result.ok, true);
    assert.equal(MocAI.getSpecialistMaster('kiem-dinh').delegateToAI, undefined);
    assert.equal(MocAI.getSpecialistMaster('kiem-dinh').setPermissions, undefined);
});

test('synchronous specialist capability calls also pass through their Master', () => {
    const capability = MocCapabilityMap.literature;
    const original = capability.quickComment;
    capability.quickComment = () => 'Synchronous specialist result.';
    try {
        const result = MocAI.invokeCapabilitySync('literature', 'quickComment', [{}]);
        assert.equal(result, 'Synchronous specialist result.');
        assert.ok(MocAI.getEcosystemAuditLog().some(item =>
            item.actor === 'master-van-hoc'
            && item.action === 'execute-module-sync'
            && item.status === 'completed'
        ));
    } finally {
        capability.quickComment = original;
    }
});

test('AI Suy luận uses only Mộc-provided local inference and reports no model when disconnected', async () => {
    const profile = MocAI.getSpecialistAI('suy-luan');
    assert.equal(profile.modules[0].status, 'runtime-disconnected');
    const result = await MocAI.delegateToAI('suy-luan', 'inference', 'infer', ['reasoning', { question: 'fixture' }]);
    assert.equal(result.ok, true);
    assert.equal(result.result.status, 'unavailable');
    const publicCall = await MocAI.invokeLocalModel('reasoning', { question: 'fixture' });
    assert.equal(publicCall.status, 'unavailable');
    const groundedResponseCall = await MocAI.invokeLocalModel('moc-response', { question: 'fixture' });
    assert.equal(groundedResponseCall.status, 'unavailable');
    const legacyLiteraryCall = await MocAI.invokeLocalModel('literary-analysis', { question: 'fixture' });
    assert.equal(legacyLiteraryCall.status, 'unavailable');
    assert.ok(MocAI.getEcosystemAuditLog().some(item => item.actor === 'master-suy-luan' && item.status === 'completed'));
    const status = await MocAI.delegateToAI('suy-luan', 'inference', 'getStatus', []);
    assert.equal(status.ok, true);
    assert.equal(status.result.connected, false);
    const denied = await MocAI.delegateToAI('suy-luan', 'inference', 'infer', ['arbitrary-task', {}]);
    assert.equal(denied.result.status, 'denied');
});

test('AI Game owns the existing Mộc game API behind its specialist Master', async () => {
    const result = await MocAI.delegateToAI('game', 'games', 'getModes', []);
    assert.equal(result.ok, true);
    assert.ok(Array.isArray(result.result));
    assert.ok(result.result.length > 0);
    const publicModes = MocAI.games.getModes();
    assert.ok(Array.isArray(publicModes));
    assert.ok(MocAI.getEcosystemAuditLog().some(item =>
        item.actor === 'master-game' && item.action === 'execute-module-sync'
    ));
    const master = MocAI.getSpecialistMaster('game');
    assert.equal(master.authorize('games', 'start').allowed, true);
    assert.equal(master.authorize('inference', 'infer').allowed, false);
});

test('AI Ngôn ngữ owns translation while preserving its explicitly limited runtime status', () => {
    const profile = MocAI.getSpecialistAI('ngon-ngu');
    assert.equal(profile.master.id, 'master-ngon-ngu');
    assert.equal(profile.modules[0].id, 'translation');
    assert.equal(profile.modules[0].status, 'limited');
    assert.equal(MocAI.getSpecialistMaster('ngon-ngu').authorize('translation', 'translate').allowed, true);
});
