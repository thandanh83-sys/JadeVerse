import test from 'node:test';
import assert from 'node:assert/strict';
import { MocAI, MasterAI } from '../js/ai/moc-master.js';

test('Mộc validates skill profiles and MasterAI remains a strict compatibility alias', () => {
    assert.equal(MasterAI, MocAI);
    const result = MocAI.validate();
    assert.equal(result.totalCapabilities, 11);
    assert.equal(result.skillRegistry.expectedCapabilityCount, 11);
    assert.equal(result.skillRegistry.ok, true);
});
