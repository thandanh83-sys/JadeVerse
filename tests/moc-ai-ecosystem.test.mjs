import test from 'node:test';
import assert from 'node:assert/strict';
import { createMocEcosystem } from '../js/ai/ai-ecosystem.js';
import { MocAI, MasterAI } from '../js/ai/moc-master.js';

function fixture() {
    const methods = {
        literature: { findAuthor: 'findAuthor' },
        knowledge: { lookup: 'lookup' },
        analysis: { analyze: 'analyze' }
    };
    const calls = [];
    const capabilityRegistry = {
        getCapabilityInfo(id) {
            return methods[id] ? { name: id, methods: methods[id] } : null;
        },
        validate() {
            return { ok: true, totalCapabilities: 3, invalid: [] };
        }
    };
    const ecosystem = createMocEcosystem({
        capabilityRegistry,
        invokeCapability: async (...args) => {
            calls.push(args);
            return { answer: 'fixture', source: args[0], meta: [{ id: 'fixture-record' }] };
        },
        invokeCapabilitySync: (...args) => {
            calls.push(args);
            return { ok: true };
        },
        verifyResult: result => ({ ok: Boolean(result?.answer), status: 'checked' }),
        internalModuleHandlers: {
            inference: {
                infer: async args => ({ status: 'unavailable', task: args[0] }),
                getStatus: () => ({ connected: false })
            },
            games: {
                getModes: () => ['fixture'],
                start: async args => ({ ok: true, args }),
                next: async args => ({ ok: true, args }),
                submit: async args => ({ ok: true, args }),
                respond: async args => ({ ok: true, args }),
                finish: args => ({ ok: true, args }),
                getSession: args => ({ id: args[0] })
            },
            'data-extraction': {
                getDatasetSummary: () => [],
                extractRecords: args => ({ ok: true, dataset: args[0], records: [] }),
                extractRecordById: args => ({ ok: true, id: args[1], found: false, record: null }),
                extractDetailById: async args => ({ ok: true, id: args[0], record: {} }),
                validateExtractedRecords: args => ({ ok: true, total: args[0].length })
            }
        }
    });
    return { ecosystem, calls };
}

test('Mộc remains the only root and registers eight specialist groups', () => {
    const { ecosystem } = fixture();
    assert.deepEqual(ecosystem.listAgents().map(agent => agent.id), [
        'van-hoc', 'ngu-lieu', 'trich-xuat', 'hoc-thuat', 'kiem-dinh', 'suy-luan', 'ngon-ngu', 'game'
    ]);
    assert.ok(ecosystem.listAgents().every(agent => agent.master.reportsTo === 'moc'));
    assert.equal(ecosystem.root.id, 'moc');
    assert.equal(ecosystem.getMaster('van-hoc').authorize('knowledge', 'lookup').allowed, false);
    assert.equal(ecosystem.getMaster('trich-xuat').authorize('data-extraction', 'extractRecords').allowed, true);
    assert.match(ecosystem.getAgent('trich-xuat').collaborationGuidance, /DataHub/);
    assert.match(ecosystem.getAgent('game').collaborationGuidance, /chế độ sáng tác/);
});

test('AI Điều phối forwards prior results, role guidance and collaboration context sequentially', async () => {
    const { ecosystem, calls } = fixture();
    const result = await ecosystem.coordinateFromMoc({
        task: 'Tra cứu và phân tích',
        context: { recordId: 'fixture-record' },
        participants: [
            { agentId: 'ngu-lieu', moduleId: 'knowledge', methodName: 'lookup', args: ['fixture'] },
            { agentId: 'van-hoc', moduleId: 'literature', methodName: 'findAuthor', args: ['fixture'] },
            { agentId: 'hoc-thuat', moduleId: 'analysis', methodName: 'analyze', args: ['fixture'] }
        ]
    });
    assert.equal(result.ok, true);
    assert.equal(result.results.length, 3);
    assert.equal(calls.length, 3);
    assert.equal(calls[1][3].collaboration.previousResults.length, 1);
    assert.equal(calls[2][3].collaboration.previousResults.length, 2);
    assert.match(calls[1][3].collaboration.instructions, /AI Học thuật/);
    assert.equal(result.coordinator, 'ai-dieu-phoi');
});

test('AI Điều phối owns message identity and exposes routed inbox messages', () => {
    const { ecosystem } = fixture();
    const denied = ecosystem.sendMessageFromMoc({
        fromAgentId: 'ngu-lieu',
        toAgentId: 'van-hoc',
        message: 'Không được giả danh nhóm khác.'
    });
    assert.equal(denied.ok, false);
    const sent = ecosystem.sendMessageFromMoc({
        toAgentId: 'van-hoc',
        taskId: 'broker-message-1',
        message: 'Dùng nguồn có ID để phân tích.'
    });
    assert.equal(sent.ok, true);
    assert.equal(sent.message.from, 'moc');
    assert.equal(ecosystem.getMessagesForAgent('van-hoc').length, 1);
    assert.equal(ecosystem.getMessagesForAgent('ngu-lieu').length, 0);
});

test('AI Điều phối rejects unauthorized plans before running any module', async () => {
    const { ecosystem, calls } = fixture();
    const result = await ecosystem.coordinateFromMoc({
        task: 'Unauthorized plan',
        participants: [{ agentId: 'van-hoc', moduleId: 'knowledge', methodName: 'lookup', args: [] }]
    });
    assert.equal(result.ok, false);
    assert.equal(calls.length, 0);
});

test('specialist Masters cannot dispatch across groups or mutate root permissions', () => {
    const { ecosystem } = fixture();
    const master = ecosystem.getMaster('ngu-lieu');
    assert.equal(master.delegateFromMoc, undefined);
    assert.equal(master.coordinate, undefined);
    assert.equal(master.setPermissions, undefined);
    assert.equal(ecosystem.masterTruong.delegateFromMoc, undefined);
});

test('MocAI production exposes broker, games, extraction and eight groups', () => {
    assert.equal(MasterAI, MocAI);
    assert.equal(MocAI.getEcosystemStatus().agents.length, 8);
    assert.equal(MocAI.aiCoordinator.id, 'ai-dieu-phoi');
    assert.equal(MocAI.aiCoordinator.reportsTo, 'moc');
    assert.equal(typeof MocAI.coordinateSpecialists, 'function');
    assert.equal(typeof MocAI.dataExtraction.extractRecords, 'function');
    assert.equal(typeof MocAI.games.getModes, 'function');
});
