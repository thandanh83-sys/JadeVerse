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
    'math-simulator',
    'poetics',
    'programming',
    'translation',
    'visualization'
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
    'analyze-work','fortune','translate-work','get-character-info',
    'program-architecture','review-code-diff','map-code-dependencies','audit-code-security',
    'evaluate-expression','simulate-math','exact-binomial-probability','build-chart','build-dashboard'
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

test('Programming, math and visualization capabilities are registered and functional',()=>{
    const program=MocCapabilityMap.programming;
    assert.equal(program.designArchitecture({goal:'Thiết kế hệ thống truy xuất văn học',tools:['DataHub']}).ok,true);
    const dependencies=program.mapDependencies({tasks:[{id:'retrieve'},{id:'answer',dependsOn:['retrieve']}]});
    assert.deepEqual(dependencies.layers,[['retrieve'],['answer']]);
    const diff=['diff --git a/a.js b/a.js','+++ b/a.js','+const API_KEY = "supersecretvalue";','+console.log(API_KEY);',''].join('\n');
    assert.ok(program.reviewCodeDiff({diff}).findings.some(x=>x.code==='DEBUG_OUTPUT'));
    assert.ok(program.auditCodeSecurity({files:[{content:'eval(userInput)'}]}).findings.some(x=>x.code==='DYNAMIC_CODE_EXECUTION'));
    const math=MocCapabilityMap['math-simulator'];
    assert.equal(math.evaluateExpression({expression:'2*x+1',variables:{x:3}}).value,7);
    assert.deepEqual(math.simulate({expression:'x^2',minX:-2,maxX:2,points:5}).chartSpec.data.map(x=>x.y),[4,1,0,1,4]);
    assert.equal(math.exactBinomialProbability({n:3,k:2,p:0.5}).exact.numerator,'3');
    const viz=MocCapabilityMap.visualization;
    const chart=viz.buildChart({type:'bar',xKey:'month',series:[{key:'v',label:'Giá trị'}],data:[{month:'T1',v:2},{month:'T2',v:3}]});
    assert.equal(viz.buildDashboard({kpis:[{label:'Lượt',value:2}],charts:[chart.chartSpec]}).dashboard.charts.length,1);
    assert.throws(()=>viz.buildChart({type:'line',xKey:'source_path',series:[{key:'v'}],data:[{source_path:'private',v:1}]}),/internal identifiers/);
});
test('All new task IDs route to their canonical capability methods',()=>{
    for(const [id,capability,method] of [
        ['program-architecture','programming','designArchitecture'],['review-code-diff','programming','reviewCodeDiff'],
        ['map-code-dependencies','programming','mapDependencies'],['audit-code-security','programming','auditCodeSecurity'],
        ['evaluate-expression','math-simulator','evaluateExpression'],['simulate-math','math-simulator','simulate'],['exact-binomial-probability','math-simulator','exactBinomialProbability'],
        ['build-chart','visualization','buildChart'],['build-dashboard','visualization','buildDashboard']
    ]){const route=MocTaskRegistry.getTaskRoute(id);assert.equal(route.capabilityId,capability);assert.equal(route.methodName,method);}
});
