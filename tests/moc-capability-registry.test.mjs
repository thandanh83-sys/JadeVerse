import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MocCapabilityMap,
    MocCapabilityRegistry,
    getMocCapabilityInfo
} from '../js/ai/capabilities/index.js';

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

test('Mộc có đúng một capability registry chuẩn và đủ các năng lực hiện hành', () => {
    assert.deepEqual(MocCapabilityRegistry.getAllCapabilityIds().sort(), EXPECTED_CAPABILITIES);
    assert.deepEqual(Object.keys(MocCapabilityMap).sort(), EXPECTED_CAPABILITIES);
    assert.equal(MocCapabilityRegistry.validate().totalCapabilities, EXPECTED_CAPABILITIES.length);
});

test('Mỗi năng lực có metadata capability và implementation thống nhất', () => {
    for (const id of EXPECTED_CAPABILITIES) {
        const capability = MocCapabilityMap[id];
        const info = getMocCapabilityInfo(id);

        assert.ok(capability, 'Thiếu capability implementation: ' + id);
        assert.ok(capability.capabilityInfo, 'Thiếu capabilityInfo: ' + id);
        assert.ok(info, 'Thiếu thông tin registry: ' + id);

        for (const methodName of Object.values(info.methods)) {
            assert.equal(typeof capability[methodName], 'function', 'Năng lực thiếu method ' + id + '.' + methodName);
        }
    }
});

test('Mộc xác thực toàn bộ method và khai báo quan hệ phân tích tổng hợp', () => {
    const validation = MocCapabilityRegistry.validate();

    assert.equal(validation.totalCapabilities, 11);
    assert.deepEqual(validation.invalid, [], JSON.stringify(validation.reasons));
    assert.equal(MocCapabilityRegistry.canDelegateWithin('analysis', 'khuc-tan-thuong'), true);
    assert.equal(MocCapabilityRegistry.canDelegateWithin('analysis', 'goi-mo'), true);
});

test('Task lookup chỉ trả về năng lực và method đã đăng ký', () => {
    assert.equal(MocCapabilityRegistry.findCapabilityForTask('analyze-work'), 'analysis');
    assert.equal(MocCapabilityRegistry.getMethodName('literature', 'summarize-work'), 'summarize');
    assert.equal(MocCapabilityRegistry.getMethodName('literature', 'task-khong-ton-tai'), null);
});

test('Public AI facade và NetworkLayer dùng registry duy nhất của Mộc', async () => {
    const { readFileSync } = await import('node:fs');
    const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
    const facade = read('../js/ai.js');
    const network = read('../js/network/index.js');
    const master = read('../js/ai/moc-master.js');
    for (const [name, source] of [['ai.js', facade], ['network/index.js', network], ['moc-master.js', master]]) {
        assert.doesNotMatch(source, /ai\/agents\/index\.js/, name + ' còn import Agent facade');
        assert.doesNotMatch(source, /AgentRegistry|AgentMap/, name + ' còn phụ thuộc registry Agent');
    }
    assert.match(facade, /MocCapabilityRegistry/);
    assert.match(network, /MocCapabilityRegistry/);
    assert.match(master, /MocCapabilityRegistry/);
});
