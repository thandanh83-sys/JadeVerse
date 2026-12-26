import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MocCapabilityRegistry } from '../js/ai/capabilities/index.js';
import { SkillEngine } from '../js/ai/skills-engine.js';
import { MocAI } from '../js/ai/moc-master.js';

const index = JSON.parse(readFileSync(new URL('../data/ai/claude-skills-index.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(readFileSync(new URL('../data/ai/capability-catalog.json', import.meta.url), 'utf8'));

test('Claude-Skills: source pin and curated migration worklist are separate from native Mộc runtime', () => {
    assert.equal(index.sourceInventory.skillPackages, 411);
    assert.equal(index.selection.sourceSkillCount, 411);
    assert.equal(index.counts.skillPackages, 91);
    assert.equal(index.skills.length, 91);
    assert.equal(index.selection.excludedSkillCount, 320);
    assert.equal(index.counts.domains, 11);
    assert.equal(index.agents.length, 5);
    assert.equal(index.builtInSubagents.length, 6);
    assert.equal(index.sourceInventory.pythonToolsDeclared, 1099);
    assert.equal(index.pythonTools.paths.length, 273);
    assert.equal(index.counts.sourceTreeEntries, 9663);
    assert.equal(index.counts.sourceFileBlobs, 7589);
    assert.equal(index.source.snapshotCommit, '8af464db1719d78007b18bb60079f805ab857739');
    assert.equal(index.source.snapshotMethod, 'pinned-git-submodule');
    assert.equal(new Set(index.skills.map(skill => skill.id)).size, 91);
    assert.equal(new Set(index.skills.map(skill => skill.localSourcePath)).size, 91);
    assert.equal(index.duplicateDisplayNames.length, 3);
});

test('Source migration worklist retains provenance without enabling external skill loading', () => {
    const nativeIds = new Set(catalog.importedRegistries.claudeSkillsMigration.nativeImplementations.map(item => item.id));
    for (const skill of index.skills) {
        assert.ok(skill.localSourcePath.startsWith('third_party/claude-skills/'));
        assert.ok(skill.localSkillDocumentPath.endsWith('/SKILL.md'));
        assert.equal(skill.moc.owner, 'MocAI');
        if (nativeIds.has(skill.moc.nativeSkillId)) {
            assert.equal(skill.moc.activationStatus, 'native-implemented');
            assert.equal(skill.moc.nativeImplementation, true);
            assert.ok(skill.moc.nativeImplementationPath.startsWith('js/ai/'));
        } else {
            assert.equal(skill.moc.activationStatus, 'catalog-only');
            assert.equal(skill.moc.nativeImplementation, false);
        }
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

test('All 91 selected source Skills are implemented and registered as native JavaScript', () => {
    const migration = catalog.importedRegistries.claudeSkillsMigration;
    const nativeIds = new Set(migration.nativeImplementations.map(item => item.id));
    const registeredIds = new Set(SkillEngine.listNativeSkills().map(item => item.id));

    assert.equal(index.skills.length, 91);
    assert.equal(index.counts.nativeImplemented, 91);
    assert.equal(index.counts.pendingNativePort, 0);
    assert.equal(nativeIds.size, 79);
    assert.equal(migration.nativeImplementationCount, 79);
    assert.equal(migration.pendingNativePortCount, 0);
    assert.equal(migration.partialMergedSkillCount, 0);

    for (const source of index.skills) {
        assert.equal(source.moc.portStatus, 'complete', `${source.id} is not marked complete`);
        assert.equal(source.moc.runtimeExecution, 'native-js', `${source.id} is not marked native-js`);
        assert.equal(source.moc.nativeImplementation, true, `${source.id} lacks native implementation`);
        assert.ok(nativeIds.has(source.moc.nativeSkillId), `${source.id} has no canonical native implementation`);
        assert.ok(registeredIds.has(source.moc.nativeSkillId), `${source.moc.nativeSkillId} is not registered in SkillEngine`);
        assert.ok(MocAI.getNativeSkillInfo(source.moc.nativeSkillId), `${source.moc.nativeSkillId} is not callable by Mộc`);
        assert.ok(MocAI.getSkillInfo(source.moc.nativeSkillId), `${source.moc.nativeSkillId} is not exposed by Mộc's unified skill API`);
        assert.ok(source.moc.nativeImplementationPath.startsWith('js/ai/'));
        assert.ok(readFileSync(new URL(`../${source.moc.nativeImplementationPath}`, import.meta.url), 'utf8').length > 0);
    }

    const editorial = MocAI.invokeSkill('editorial-review', {
        genre: 'general',
        text: 'Tất cả người dùng đều hài lòng. Đây là kết quả rất tốt và quan trọng.'
    });
    assert.equal(editorial.ok, true);
    assert.equal(editorial.skill, 'native-editorial-review');
    assert.ok(editorial.passes.includes('clarity'));
    assert.ok(editorial.passes.includes('proof'));
});

test('Nguồn là thư viện Skills/tooling, không phải model checkpoint', () => {
    assert.equal(index.modelAssets.trainedModelIncluded, false);
    assert.equal(index.modelAssets.productionCheckpointIncluded, false);
    assert.match(index.source.license, /Commons Clause/);
    assert.match(index.source.requiredNotice, /Commons Clause/);
    assert.match(index.source.restriction, /prohibits selling/i);
    assert.equal(index.integrationStatus.sourceSubmodulePinned, true);
    assert.equal(index.integrationStatus.productionCapabilitiesActivated, false);
    assert.equal(index.integrationStatus.runtimeLoaderEnabled, false);
    assert.equal(index.integrationStatus.staticBundleEnabled, false);
    assert.equal(index.integrationStatus.nativeSkillImplementationCount, 79);
    assert.equal(new Set(index.skills.map(skill => skill.moc.nativeSkillId)).size, 79);
    assert.equal(index.integrationStatus.mergedSkillCount, 12);
    assert.equal(index.skills.filter(skill => skill.moc.nativeSkillId === 'evidence-research-workbench').length, 2);
    assert.equal(index.integrationStatus.selectedSkillPendingPortCount, 0);
});

test('All duplicate source Skills resolve to their canonical native Mộc handler', () => {
    const migration = catalog.importedRegistries.claudeSkillsMigration;
    assert.equal(migration.mergeGroups.length, 12);

    let sourceAliasCount = 0;
    for (const group of migration.mergeGroups) {
        const canonical = group.nativeSkillId;
        assert.ok(MocAI.getNativeSkillInfo(canonical), `Missing canonical handler: ${canonical}`);
        for (const sourcePath of group.sourceSkills) {
            const alias = MocAI.getNativeSkillInfo(sourcePath);
            assert.ok(alias, `Missing source alias: ${sourcePath}`);
            assert.equal(alias.aliasOf, canonical, `${sourcePath} must resolve to ${canonical}`);
            sourceAliasCount += 1;
        }
    }

    assert.equal(sourceAliasCount, 24);
    assert.equal(MocAI.getNativeSkillInfo('research/dossier').defaultMode, 'dossier');
    assert.equal(MocAI.getNativeSkillInfo('research/litreview').defaultMode, 'literature-review');
    assert.equal(MocAI.getNativeSkillInfo('research-dossier').aliasOf, 'evidence-research-workbench');
    assert.equal(MocAI.getNativeSkillInfo('literature-review').aliasOf, 'evidence-research-workbench');
});

test('MocAI exposes one canonical owner-controlled API for all native skills', () => {
    assert.equal(MocAI.listSkills().length, SkillEngine.listNativeSkills().length);
    assert.equal(MocAI.getSkillInfo('editorial-review').owner, 'MocAI');
    const result = MocAI.invokeSkill('editorial-review', {
        genre: 'general',
        text: 'Một đoạn văn cần được rà soát.'
    });
    assert.equal(result.ok, true);
    assert.equal(result.skill, 'native-editorial-review');
    assert.equal(MocAI.invokeSkill('missing-skill', {}).code, 'MOC_SKILL_NOT_FOUND');
    // Legacy APIs remain exact aliases of the same Mộc-owned registry.
    assert.equal(MocAI.runNativeSkill('editorial-review', {genre:'general', text:'Một câu.'}).skill, 'native-editorial-review');
});

test('Mộc là orchestrator duy nhất và registry 14 năng lực hiện hữu được giữ nguyên', () => {
    assert.equal(MocCapabilityRegistry.validate().totalCapabilities, 14);
    const migration = catalog.importedRegistries.claudeSkillsMigration;
    assert.equal(migration.status, 'NATIVE_MOC_SKILL_PORT_IMPLEMENTED_PENDING_FULL_VERIFICATION');
    assert.equal(migration.selection.skills, 91);
    assert.equal(migration.selection.excludedSkills, 320);
    assert.equal(migration.nativeImplementationCount, 79);
    assert.equal(migration.sourceSkillCount, 91);
    assert.equal(migration.mergedSourceSkillCount, 12);
    assert.equal(migration.mergedSkillCount, 12);
    assert.equal(migration.nativeImplementations.length, 79);
    assert.equal(new Set(migration.nativeImplementations.map(item => item.id)).size, 79);
    assert.equal(migration.mergeGroups.length, 12);
    assert.equal(migration.partialMergedSkillCount, 0);
    assert.equal(migration.pendingNativePortCount, 0);
    assert.equal(migration.runtimeLoaderEnabled, false);
    assert.equal(migration.staticBundleEnabled, false);
    const nativeSkills = SkillEngine.listNativeSkills();
    assert.equal(nativeSkills.length, 81);
    assert.ok(nativeSkills.some(skill => skill.id === 'editorial-review'));
    assert.ok(nativeSkills.every(skill => skill.owner === 'MocAI'));
    assert.equal(MocAI.getNativeSkillInfo('editorial-review').capability, 'language');
    assert.equal(MocAI.runNativeSkill('editorial-review', {genre:'general', text:'Một câu cần rà soát.'}).skill, 'native-editorial-review');
    assert.equal(MocAI.runNativeSkill('missing-skill', {}).code, 'MOC_SKILL_NOT_FOUND');
    assert.ok(MocAI.listCoreCapabilities().includes('evidence-calibration'));
    const evidence = MocAI.runCoreCapability('evidence-calibration', {claims:[{
        id:'moc-claim',text:'Claim',significance:'high',evidence:[
            {sourceId:'source-a',assessment:'supports',independence:'independent'},
            {sourceId:'source-b',assessment:'supports',independence:'independent'}
        ]
    }]});
    assert.equal(evidence.claims[0].corroborationStatus, 'independently-corroborated');
    assert.equal(MocAI.runCoreCapability('unknown-capability', {}).code, 'MOC_CORE_CAPABILITY_NOT_FOUND');
});
