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
    const nativeIds = new Set(["editorial-review","a11y-audit","agent-transcript-evaluation","bug-diagnosis-validation","changelog-generation","assumption-mapping","dependency-mapping","skill-intent-routing","product-idea-ranking","interview-evidence-synthesis","blameless-postmortem","release-notes","test-scenario-audit","project-status-update","issue-triage-audit","meeting-summary","experiment-design","plan-decision-audit","agent-system-design","tool-protocol-schema","agent-evaluation","ai-security-audit","code-review-precheck","focused-fix-scope","pipeline-audit","dependency-inventory-audit","performance-analysis","playwright-report-audit","prompt-governance-audit","spec-requirements-audit","context-budget-plan","runbook-audit","security-audit-ledger","architecture-review","test-quality-audit","technical-debt-plan","tech-stack-evaluation","skill-package-audit","code-tour","codebase-onboarding","data-quality-audit","module-depth-analysis","design-system-audit","documentation-drift-audit","domain-glossary-audit","git-command-safety","interface-refinement-audit","pr-description","pr-review-analysis","rag-pipeline-design","release-management","roadmap-communication","story-map","agile-product-owner","design-direction-spec","design-token-system","user-research-design","product-management-toolkit","product-strategy-audit","spec-to-repo-plan","ux-copy-audit","business-intelligence","data-analyst","data-storytelling","statistical-analyst","survey-analyzer","learning-workspace","docx-toolkit","pdf-toolkit","pptx-toolkit","xlsx-toolkit","knowledge-ops","process-mapper","md-document","md-review","md-slides","handoff","session-retro"]);
    for (const skill of index.skills) {
        assert.ok(skill.localSourcePath.startsWith('third_party/claude-skills/'));
        assert.ok(skill.localSkillDocumentPath.endsWith('/SKILL.md'));
        assert.equal(skill.moc.owner, 'MocAI');
        if (['research/dossier', 'research/litreview'].includes(skill.id)) {
            assert.equal(skill.moc.activationStatus, 'partially-merged');
            assert.equal(skill.moc.portStatus, 'partial-merge');
            assert.equal(skill.moc.mergedIntoCapability, 'evidence-calibration');
            assert.equal(skill.moc.nativeImplementation, false);
        } else if (nativeIds.has(skill.moc.nativeSkillId)) {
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
    assert.equal(index.integrationStatus.nativeSkillImplementationCount, 89);
    assert.equal(index.integrationStatus.selectedSkillPendingPortCount, 0);
});

test('Mộc là orchestrator duy nhất và registry 11 năng lực hiện hữu được giữ nguyên', () => {
    assert.equal(MocCapabilityRegistry.validate().totalCapabilities, 11);
    const migration = catalog.importedRegistries.claudeSkillsMigration;
    assert.equal(migration.status, 'NATIVE_MOC_SKILL_PORT_IMPLEMENTED_PENDING_FULL_VERIFICATION');
    assert.equal(migration.selection.skills, 91);
    assert.equal(migration.selection.excludedSkills, 320);
    assert.equal(migration.nativeImplementationCount, 89);
    assert.equal(migration.partialMergedSkillCount, 2);
    assert.equal(migration.pendingNativePortCount, 0);
    assert.equal(migration.runtimeLoaderEnabled, false);
    assert.equal(migration.staticBundleEnabled, false);
    const nativeSkills = SkillEngine.listNativeSkills();
    assert.equal(nativeSkills.length, 80);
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
