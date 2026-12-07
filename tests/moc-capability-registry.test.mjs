import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MocCapabilityMap,
    MocCapabilityRegistry,
    getMocCapabilityInfo
} from '../js/ai/capabilities/index.js';
import { AgentMap, AgentRegistry } from '../js/ai/agents/index.js';

const EXPECTED_CAPABILITIES = [
    'analysis',
    'character',
    'comparison',
    'fortune',
    'goi-mo',
    'history',
    'khuc-tan-thuong',
    'knowledge',
    'literature',
    'poetics',
    'translation'
];

test('Mộc registry có đủ các năng lực chuyên môn hiện hữu, không tự tạo registry song song', () => {
    assert.deepEqual(MocCapabilityRegistry.getAllCapabilityIds().sort(), EXPECTED_CAPABILITIES);
    assert.deepEqual(Object.keys(MocCapabilityMap).sort(), EXPECTED_CAPABILITIES);
    assert.deepEqual(MocCapabilityRegistry.getAllCapabilityIds().sort(), AgentRegistry.getAllAgentKeys().sort());
});

test('Capability modules là implementation chuẩn; AgentMap chỉ re-export cùng implementation', () => {
    for (const id of EXPECTED_CAPABILITIES) {
        const source = AgentMap[id];
        const capability = MocCapabilityMap[id];
        const info = getMocCapabilityInfo(id);

        assert.ok(source, `Thiếu compatibility export: ${id}`);
        assert.ok(capability, `Thiếu capability implementation: ${id}`);
        assert.strictEqual(source, capability, `Legacy AgentMap phải trỏ đúng implementation ${id}`);
        assert.equal(info.id, id);

        for (const methodName of Object.values(info.methods)) {
            assert.equal(typeof source[methodName], 'function', `Nguồn thiếu ${id}.${methodName}`);
            assert.equal(typeof capability[methodName], 'function', `Capability thiếu ${id}.${methodName}`);
        }
    }
});

test('Mộc registry xác thực toàn bộ method và giữ quan hệ ủy thác phân tích', () => {
    const validation = MocCapabilityRegistry.validate();

    assert.equal(validation.totalCapabilities, 11);
    assert.deepEqual(validation.invalid, [], JSON.stringify(validation.reasons));
    assert.equal(MocCapabilityRegistry.canDelegateWithin('analysis', 'khuc-tan-thuong'), true);
    assert.equal(MocCapabilityRegistry.canDelegateWithin('analysis', 'goi-mo'), true);
});

test('Task lookup trả về capability và method đã đăng ký, không suy đoán tên hàm', () => {
    assert.equal(MocCapabilityRegistry.findCapabilityForTask('analyze-work'), 'analysis');
    assert.equal(MocCapabilityRegistry.getMethodName('literature', 'summarize-work'), 'summarize');
    assert.equal(MocCapabilityRegistry.getMethodName('literature', 'task-khong-ton-tai'), null);
});


test('Production parsers và context enrichment không phụ thuộc Agent compatibility facade', async () => {
    const { readFileSync } = await import('node:fs');
    const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
    for (const path of [
        '../js/ai/smart-input-parser.js',
        '../js/ai/input-ai.js',
        '../js/ai/agent-context-provider.js'
    ]) {
        const source = read(path);
        assert.doesNotMatch(source, /from ['\"][^'\"]*agents\\/index\\.js['\"]/,
            path + ' không được import Agent compatibility facade');
        assert.doesNotMatch(source, /from ['\"][^'\"]*agents\\/agent-semantics\\.js['\"]/,
            path + ' phải dùng capability semantics');
    }
});
