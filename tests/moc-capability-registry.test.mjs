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
    'translation',
    'programming',
    'math-simulator',
    'visualization'
].sort();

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

    assert.equal(validation.totalCapabilities, 14);
    assert.deepEqual(validation.invalid, [], JSON.stringify(validation.reasons));
    assert.equal(MocCapabilityRegistry.canDelegateWithin('analysis', 'khuc-tan-thuong'), true);
    assert.equal(MocCapabilityRegistry.canDelegateWithin('analysis', 'goi-mo'), true);
});

test('Capability registry validates every declared method against its unique task route', () => {
    const validation = MocCapabilityRegistry.validate();
    assert.equal(validation.ok, true, JSON.stringify(validation));
    assert.equal(validation.totalCapabilities, EXPECTED_CAPABILITIES.length);
    assert.equal(validation.totalTasks, EXPECTED_TASKS.length);
    assert.deepEqual(validation.invalid, []);
    assert.deepEqual(validation.invalidTasks, []);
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
    'summarize-work','find-author-of','recommend','get-work-info','define-genre','search',
    'explain-symbol','explain-allusion','define-term','extract-symbols',
    'find-related','find-author-info','list-author-works','find-authors-by-nationality','find-authors-by-style','explore',
    'find-works-by-era','find-authors-by-era','get-historical-context',
    'compare-entities','find-common-thread','praise-work','open-depth','quick-literary-comment',
    'analyze-work','fortune','translate-work','get-character-info','program-architecture','simulate-math','build-chart','review-code-diff','map-code-dependencies','audit-code-security','evaluate-expression','build-dashboard'
];

test('Mỗi tác vụ Mộc có module riêng và đúng một entrypoint run', async () => {
    assert.deepEqual(getAllMocTaskIds().sort(), [...EXPECTED_TASKS].sort());
    const taskValidation = MocTaskRegistry.validate();
    assert.equal(taskValidation.totalTasks, EXPECTED_TASKS.length);
    assert.equal(taskValidation.uniqueHandlers, EXPECTED_TASKS.length);
    assert.equal(taskValidation.totalAliases, 2);
    assert.deepEqual(taskValidation.invalid, []);
    assert.deepEqual(taskValidation.invalidAliases, []);
    const { readFileSync } = await import('node:fs');
    for (const id of EXPECTED_TASKS) {
        const source = readFileSync(new URL('../js/ai/capabilities/tasks/' + id + '.js', import.meta.url), 'utf8');
        assert.ok(source.includes("export const taskId = '" + id + "'"));
        assert.equal(source.split('export function run(').length - 1, 1, id + ' phải có đúng một run');
        assert.equal(source.split('export function ').length - 1, 1, id + ' không được xuất thêm tác vụ khác');
    }
});

test('Hai tên quick-comment cũ chỉ là alias của một nhiệm vụ chuẩn', () => {
    assert.equal(MocTaskRegistry.getTaskInfo('quick-praise').canonicalId, 'quick-literary-comment');
    assert.equal(MocTaskRegistry.getTaskInfo('quick-open-depth').canonicalId, 'quick-literary-comment');
    assert.equal(MocTaskRegistry.getTaskRoute('quick-praise').mode, 'praise');
    assert.equal(MocTaskRegistry.getTaskRoute('quick-open-depth').mode, 'open-depth');
    assert.match(runMocTask('quick-praise', { cam_xuc: ['bình yên'] }), /bình yên/);
    assert.match(runMocTask('quick-open-depth', { cam_xuc: ['bình yên'] }), /sắc thái|cảm xúc/);
});

test('Task Registry khai báo một route implementation cho từng task và Mộc dùng gateway an toàn', async () => {
    for (const id of EXPECTED_TASKS) {
        const route = MocTaskRegistry.getTaskRoute(id);
        assert.ok(route, 'Thiếu route cho ' + id);
        assert.equal(typeof route.capabilityId, 'string');
        assert.equal(typeof route.methodName, 'string');
        assert.equal(typeof MocCapabilityMap[route.capabilityId]?.[route.methodName], 'function');
    }
    const master = (await import('../js/ai/moc-master.js')).MocAI;
    assert.equal(typeof master.invokeTask, 'function');
});
 
test('Task registry từ chối task không đăng ký và tách riêng ba truy vấn thi pháp', () => {
    assert.deepEqual(runMocTask('not-a-task', 'x'), {
        ok: false, status: 'unavailable', code: 'TASK_NOT_REGISTERED', taskId: 'not-a-task'
    });
    assert.equal(MocCapabilityMap.poetics.capabilityInfo.capabilities['explain-symbol'], 'explainSymbol');
    assert.equal(MocCapabilityMap.poetics.capabilityInfo.capabilities['explain-allusion'], 'explainAllusion');
    assert.equal(MocCapabilityMap.poetics.capabilityInfo.capabilities['define-term'], 'defineTerm');
});

test('Task wrappers treat the dispatcher second argument as context, not title or limit', async () => {
    const { readFileSync } = await import('node:fs');
    const read = id => readFileSync(new URL('../js/ai/capabilities/tasks/' + id + '.js', import.meta.url), 'utf8');
    for (const id of ['praise-work', 'open-depth', 'extract-symbols']) {
        assert.match(read(id), /run\(input, context = \{\}\)/, id + ' phải nhận context ở đối số thứ hai');
    }
    assert.match(read('praise-work'), /analyze\(input, title, context\)/);
    assert.match(read('open-depth'), /analyze\(input, title, context\)/);
    assert.match(read('extract-symbols'), /context\?\.limit/);
});

test('Programming capability uses bounded architecture and diff review without execution',()=>{const c=MocCapabilityMap.programming;assert.equal(c.designArchitecture({goal:'Build a local service'}).orchestrator,'MocAI');assert.equal(c.reviewDiff({diff:'diff --git a/a.js b/a.js\\n+++ b/a.js\\n+const x = 1;\\n'}).analysisStatus,'PARTIAL');assert.throws(()=>c.reviewDiff({diff:'x'.repeat(500001)}));});
test('Math simulator safely evaluates whitelisted expressions and samples functions',()=>{const c=MocCapabilityMap['math-simulator'];assert.equal(c.evaluate({expression:'2 + 3 * 4'}).result,14);assert.equal(c.evaluate({expression:'sqrt(81) + pi'}).result,9+Math.PI);assert.deepEqual(c.simulate({expression:'x^2',min:-2,max:2,step:1}).points.map(p=>p.y),[4,1,0,1,4]);assert.throws(()=>c.evaluate({expression:'process.exit()'}));assert.throws(()=>c.evaluate({expression:'1/0'}));assert.throws(()=>c.simulate({expression:'x',min:0,max:1000,step:1}));});
test('Visualization validates supplied data and builds chart/dashboard specs',()=>{const c=MocCapabilityMap.visualization;const chart=c.createChart({chartType:'line',xKey:'day',series:[{dataKey:'value'}],data:[{day:'D1',value:1},{day:'D2',value:2}]});assert.equal(chart.schemaVersion,'moc.chart.v1');assert.equal(chart.dataPoints,2);const dash=c.createDashboard({panels:[{id:'trend',chart:{chartType:'line',xKey:'x',series:[{dataKey:'y'}],data:[{x:1,y:2}]}}],metrics:{recallAt3:0.85}});assert.equal(dash.panels.length,1);assert.equal(dash.metrics[0].value,0.85);assert.throws(()=>c.createChart({chartType:'pie',series:[],data:[]}));});
