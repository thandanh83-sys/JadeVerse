import test from 'node:test';
import assert from 'node:assert/strict';
import { createMocEcosystem } from '../js/ai/ai-ecosystem.js';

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
        getGovernanceSnapshot: () => ({ ok: true, owner: 'moc' })
    });
    return { ecosystem, calls };
}

test('Mộc ecosystem registers four specialist groups with their own Masters and module bundles', () => {
    const { ecosystem } = createFixture();
    const agents = ecosystem.listAgents();
    assert.deepEqual(agents.map(agent => agent.id), ['van-hoc', 'ngu-lieu', 'hoc-thuat', 'kiem-dinh']);
    for (const agent of agents) {
        assert.ok(agent.master.id);
        assert.equal(agent.master.reportsTo, 'moc');
        assert.ok(agent.modules.length > 0);
        assert.ok(agent.modules.every(module => module.available));
    }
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
