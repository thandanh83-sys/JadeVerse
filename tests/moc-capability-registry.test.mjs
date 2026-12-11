import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MocCapabilityMap,
    MocCapabilityRegistry,
    getMocCapabilityInfo,
    MocTaskRegistry,
    runMocTask,
    getAllMocTaskIds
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


const EXPECTED_TASKS = [
    'summarize-work','find-author-of','recommend','get-work-info','define-genre','search-literature',
    'explain-symbol','explain-allusion','define-term','extract-symbols',
    'find-related','find-author-info','list-author-works','find-authors-by-nationality','find-authors-by-style','explore',
    'find-works-by-era','find-authors-by-era','get-historical-context',
    'compare-entities','find-common-thread','praise-work','quick-praise','open-depth','quick-open-depth',
    'analyze-work','fortune','translate-work','get-character-info'
];

test('Mỗi tác vụ Mộc có module riêng và đúng một entrypoint run', async () => {
    assert.deepEqual(getAllMocTaskIds().sort(), [...EXPECTED_TASKS].sort());
    assert.equal(MocTaskRegistry.validate().totalTasks, EXPECTED_TASKS.length);
    assert.deepEqual(MocTaskRegistry.validate().invalid, []);
    const { readFileSync } = await import('node:fs');
    for (const id of EXPECTED_TASKS) {
        const source = readFileSync(new URL('../js/ai/capabilities/tasks/' + id + '.js', import.meta.url), 'utf8');
        assert.match(source, new RegExp("export const taskId = ['\\\"]" + id + "['\\\"]"));
        assert.equal((source.match(/export function run\\(/g) || []).length, 1, id + ' phải có đúng một run');
        assert.doesNotMatch(source, /export function (?!run\\()/, id + ' không được xuất thêm tác vụ khác');
    }
});

test('Task registry từ chối task không đăng ký và tách riêng ba truy vấn thi pháp', () => {
    assert.deepEqual(runMocTask('not-a-task', 'x'), {
        ok: false, status: 'unavailable', code: 'TASK_NOT_REGISTERED', taskId: 'not-a-task'
    });
    assert.equal(MocCapabilityMap.poetics.capabilityInfo.capabilities['explain-symbol'], 'explainSymbol');
    assert.equal(MocCapabilityMap.poetics.capabilityInfo.capabilities['explain-allusion'], 'explainAllusion');
    assert.equal(MocCapabilityMap.poetics.capabilityInfo.capabilities['define-term'], 'defineTerm');
});
