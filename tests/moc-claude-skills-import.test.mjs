import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MocCapabilityRegistry } from '../js/ai/capabilities/index.js';

const index = JSON.parse(readFileSync(new URL('../data/ai/claude-skills-index.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(readFileSync(new URL('../data/ai/capability-catalog.json', import.meta.url), 'utf8'));

test('Claude-Skills: nhập đủ metadata skill, domain, agent và tool paths', () => {
    assert.equal(index.counts.skillPackages, 411);
    assert.equal(index.skills.length, 411);
    assert.equal(index.counts.domains, 21);
    assert.equal(Object.keys(index.domainCounts).length, 21);
    assert.equal(index.counts.domainAgents, 16);
    assert.equal(index.agents.length, 16);
    assert.equal(index.counts.builtInSubagents, 6);
    assert.equal(index.builtInSubagents.length, 6);
    assert.equal(index.counts.pythonToolsDeclared, 1099);
    assert.equal(index.pythonTools.paths.length, 1099);
    assert.equal(new Set(index.skills.map(skill => skill.id)).size, 411);
    assert.equal(new Set(index.skills.map(skill => skill.upstreamPath)).size, 411);
    assert.equal(index.duplicateDisplayNames.length, 3);
    assert.equal(new Set(index.pythonTools.paths).size, 1099);
});

test('Mọi skill và agent đều thuộc quyền quản lý của Mộc, không tạo Agent runtime độc lập', () => {
    const skillPaths = new Set(index.skills.map(skill => skill.upstreamPath));
    for (const skill of index.skills) {
        assert.equal(skill.id, skill.upstreamPath);
        assert.equal(skill.moc.owner, 'MocAI');
        assert.ok(skill.moc.capabilityFamily);
        assert.equal(skill.moc.activationStatus, 'catalog-only');
        assert.equal(skill.moc.nativeImplementation, false);
        assert.equal(skill.moc.runtimeExecution, 'disabled-until-reviewed-and-adapted');
        assert.ok(skill.upstreamFiles.every(url => url.startsWith('https://github.com/borghei/Claude-Skills/blob/main/')));
    }
    for (const agent of index.agents) {
        assert.equal(agent.moc.owner, 'MocAI');
        assert.equal(agent.moc.independentAgentRuntime, false);
        for (const path of agent.moc.resolvedSkillPaths) {
            assert.ok(skillPaths.has(path), 'Agent tham chiếu skill path không tồn tại: ' + path);
        }
    }
    for (const agent of index.builtInSubagents) {
        assert.equal(agent.mocOwner, 'MocAI');
        assert.equal(agent.independentAgentRuntime, false);
    }
});

test('Python tools, model assets và giấy phép có ranh giới rõ ràng', () => {
    assert.equal(index.pythonTools.browserRuntimeEnabled, false);
    assert.equal(index.ownershipPolicy.independentAgentsAllowed, false);
    assert.equal(index.modelAssets.trainedModelIncluded, false);
    assert.equal(index.modelAssets.productionCheckpointIncluded, false);
    assert.match(index.source.license, /Commons Clause/);
    assert.match(index.source.requiredNotice, /Commons Clause/);
    assert.match(index.source.restriction, /prohibits selling/i);
});

test('Capability registry production của Mộc không bị thay thế hoặc nhân đôi', () => {
    assert.equal(MocCapabilityRegistry.validate().totalCapabilities, 11);
    assert.equal(index.integrationStatus.productionCapabilitiesActivated, false);
    const imported = catalog.importedRegistries.claudeSkillsLibrary;
    assert.equal(imported.index, 'data/ai/claude-skills-index.json');
    assert.equal(imported.owner, 'MocAI');
    assert.equal(imported.skillCount, 411);
    assert.equal(imported.domainAgentCount, 16);
    assert.equal(imported.pythonToolCount, 1099);
    assert.equal(imported.duplicateDisplayNameCount, 3);
    assert.equal(imported.status, 'IMPORTED_INDEX_ONLY_NOT_RUNTIME_ACTIVATED');
});
