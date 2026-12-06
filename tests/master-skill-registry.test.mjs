import test from 'node:test';
import assert from 'node:assert/strict';
import { MasterAI } from '../js/ai/master.js';

test('MasterAI validates that skill profiles match its existing AgentRegistry', () => {
    const result=MasterAI.validate();
    assert.equal(result.totalAgents,11);
    assert.equal(result.skillRegistry.expectedAgentCount,11);
    assert.equal(result.skillRegistry.ok,true);
});
