import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MocCapabilityRegistry } from '../js/ai/capabilities/index.js';

const index = JSON.parse(readFileSync(new URL('../data/ai/claude-skills-index.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(readFileSync(new URL('../data/ai/capability-catalog.json', import.meta.url), 'utf8'));

test('Claude-Skills: pin đầy đủ nguồn upstream và chỉ kích hoạt danh mục đã chọn cho Mộc', () => {
    assert.equal(index.sourceInventory.skillPackages, 411);
    assert.equal(index.selection.sourceSkillCount, 411);
    assert.equal(index.counts.skillPackages, 91);
    assert.equal(index.skills.length, 91);
    assert.equal(index.selection.excludedSkillCount, 320);
    assert.equal(index.counts.domains, 11);
    assert.equal(index.agents.length, 5);
    assert.equal(index.builtInSubagents.length, 6);
    assert.equal(index.sourceInventory.pythonToolsDeclared, 1099);\n    assert.equal(index.pythonTools.paths.length, 273);
    assert.equal(index.counts.sourceTreeEntries, 9663);
    assert.equal(index.counts.sourceFileBlobs, 7589);
    assert.equal(index.source.snapshotCommit, '8af464db1719d78007b18bb60079f805ab857739');
    assert.equal(index.source.snapshotMethod, 'pinned-git-submodule');
    assert.equal(new Set(index.skills.map(skill => skill.id)).size, 91);
    assert.equal(new Set(index.skills.map(skill => skill.localSourcePath)).size, 91);
    assert.equal(index.duplicateDisplayNames.length, 3);
});

test('Mọi skill, agent, subagent và tool có đường dẫn nguồn nội bộ', () => {
    for (const skill of index.skills) {
        assert.ok(skill.localSourcePath.startsWith('third_party/claude-skills/'));
        assert.ok(skill.localSkillDocumentPath.endsWith('/SKILL.md'));
        assert.equal(skill.moc.owner, 'MocAI');
        assert.equal(skill.moc.activationStatus, 'catalog-only');
        assert.equal(skill.moc.nativeImplementation, false);
    }
    for (const agent of index.agents) {
        assert.equal(agent.moc.owner, 'MocAI');
        assert.equal(agent.moc.independentAgentRuntime, false);
        assert.ok(agent.localSourcePath.startsWith('third_party/claude-skills/'));
        assert.ok(agent.moc.resolvedSkillPaths.every(p => p.startsWith('third_party/claude-skills/')));
    }
    for (const agent of index.builtInSubagents) {
        assert.equal(agent.mocOwner, 'MocAI');
        assert.equal(agent.independentAgentRuntime, false);
        assert.ok(agent.localSourcePath.startsWith('third_party/claude-skills/'));
    }
    assert.ok(index.pythonTools.paths.every(p => p.startsWith('third_party/claude-skills/')));
    assert.ok(index.standards.every(p => p.startsWith('third_party/claude-skills/')));
});

test('Nguồn là thư viện Skills/tooling, không phải model checkpoint', () => {
    assert.equal(index.modelAssets.trainedModelIncluded, false);
    assert.equal(index.modelAssets.productionCheckpointIncluded, false);
    assert.match(index.source.license, /Commons Clause/);
    assert.match(index.source.requiredNotice, /Commons Clause/);
    assert.match(index.source.restriction, /prohibits selling/i);
    assert.equal(index.integrationStatus.sourceSubmodulePinned, true);
    assert.equal(index.integrationStatus.productionCapabilitiesActivated, false);
});

test('Mộc là orchestrator duy nhất và registry 11 năng lực hiện hữu được giữ nguyên', () => {
    assert.equal(MocCapabilityRegistry.validate().totalCapabilities, 11);
    const imported = catalog.importedRegistries.claudeSkillsLibrary;
    assert.equal(imported.owner, 'MocAI');
    assert.equal(imported.skillCount, 91);\n    assert.equal(imported.sourceSkillCount, 411);\n    assert.equal(imported.excludedSkillCount, 320);\n    assert.equal(imported.pythonToolCount, 273);\n    assert.equal(imported.domainAgentCount, 5);
    assert.equal(imported.sourceSubmodulePinned, true);
    assert.equal(imported.status, 'PINNED_SOURCE_SUBMODULE_RUNTIME_ADAPTATION_PENDING');
});
