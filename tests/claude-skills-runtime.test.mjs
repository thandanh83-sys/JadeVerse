import test from 'node:test';
import assert from 'node:assert/strict';
import { createClaudeSkillsRuntime } from '../js/ai/claude-skills-runtime.js';

function fixture({ connected = true, skillPath = 'third_party/claude-skills/engineering/sample/SKILL.md' } = {}) {
    const requests = [];
    const index = {
        skills: [{
            id: 'engineering/sample',
            name: 'sample',
            domain: 'engineering',
            description: 'A sample procedural skill',
            tags: ['review'],
            tools_count: 1,
            localSkillDocumentPath: skillPath,
            moc: { activationStatus: 'catalog-only' }
        }],
        agents: [{
            name: 'cs-sample',
            domain: 'engineering',
            description: 'A supervised sample workflow',
            skills: ['sample'],
            localSourcePath: 'third_party/claude-skills/engineering/agents/cs-sample.md',
            moc: { representation: 'supervised-workflow-template' }
        }],
        builtInSubagents: [{ id: 'sample-subagent' }],
        pythonTools: { paths: ['third_party/claude-skills/engineering/sample/tool.py'] },
        slashCommands: [],
        standards: [],
        counts: { domains: 21 },
        integrationStatus: { sourceSubmodulePinned: true }
    };
    const fetchImpl = async url => {
        requests.push(url);
        if (url.endsWith('/data/ai/claude-skills-index.json')) {
            return { ok: true, json: async () => index };
        }
        if (url.endsWith('/assets/claude-skills/engineering/sample/SKILL.md')) {
            return { ok: true, text: async () => '# Sample Skill\nFollow the review checklist.' };
        }
        if (url.endsWith('/assets/claude-skills/engineering/agents/cs-sample.md')) {
            return { ok: true, text: async () => '# Sample Agent\nCoordinate a bounded review.' };
        }
        return { ok: false, status: 404 };
    };
    let invoked = null;
    const runtime = createClaudeSkillsRuntime({
        fetchImpl,
        baseUrl: 'https://example.test/van_hien/',
        getModelStatus: () => ({ connected }),
        invokeLocalModel: async (task, input) => {
            invoked = { task, input };
            return { status: 'ok', modelId: 'test-local-model', result: { answer: 'verified test output' } };
        }
    });
    return { runtime, requests, getInvoked: () => invoked };
}

test('discovers indexed skills by domain and query', async () => {
    const { runtime } = fixture();
    const skills = await runtime.listSkills({ query: 'review', domain: 'engineering' });
    assert.equal(skills.length, 1);
    assert.equal(skills[0].id, 'engineering/sample');
    assert.equal(skills[0].toolsNeedSeparateHostAdapters, true);
});

test('does not pretend to run a skill without a connected local model', async () => {
    const { runtime, requests } = fixture({ connected: false });
    const result = await runtime.runSkill('engineering/sample', 'Review this text');
    assert.equal(result.code, 'LOCAL_MODEL_NOT_CONNECTED');
    assert.equal(requests.some(url => url.includes('/assets/claude-skills/')), false);
});

test('runs skill guidance through Mộc local-model adapter only', async () => {
    const { runtime, requests, getInvoked } = fixture();
    const result = await runtime.runSkill('engineering/sample', { target: 'Review this text' });
    assert.equal(result.ok, true);
    assert.equal(result.status, 'completed');
    assert.equal(result.toolsExecuted, false);
    assert.equal(result.toolAdapterStatus, 'not-connected');
    assert.equal(result.modelId, 'test-local-model');
    assert.ok(requests.some(url => url.endsWith('/assets/claude-skills/engineering/sample/SKILL.md')));
    assert.equal(getInvoked().task, 'moc.claude-skills.skill');
    assert.match(getInvoked().input.systemPolicy, /Mộc là bộ điều phối duy nhất/);
});

test('runs agent definitions as supervised workflows, not independent agents', async () => {
    const { runtime, getInvoked } = fixture();
    const result = await runtime.runAgent('cs-sample', 'Prepare a bounded review');
    assert.equal(result.ok, true);
    assert.equal(result.kind, 'supervised-agent-workflow');
    assert.equal(result.toolsExecuted, false);
    assert.equal(getInvoked().task, 'moc.claude-skills.supervised-agent-workflow');
});

test('rejects unsafe upstream paths from imported metadata', async () => {
    const { runtime } = fixture({ skillPath: 'third_party/claude-skills/../../secrets/SKILL.md' });
    const result = await runtime.runSkill('engineering/sample', 'Do work');
    assert.equal(result.ok, false);
    assert.equal(result.code, 'UNSAFE_SOURCE_PATH');
});
