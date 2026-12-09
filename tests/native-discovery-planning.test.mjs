import test from "node:test";
import assert from "node:assert/strict";
import { designProductExperiments, auditPlanDecisionLog, auditWorkflowSpecification } from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("experiment design requires an explicit XYZ bar, target and timebox",()=>{
    const result=designProductExperiments({hypotheses:[{id:"h1",hypothesisText:"At least 25% of trial users will upgrade within 7 days",
        targetSegment:"trial users",productType:"existing",action:"upgrade",counterMetric:"refund rate",minimumSample:40,timebox:"7 days"}]});
    assert.equal(result.hypotheses[0].testable,true);
    assert.equal(result.hypotheses[0].passBar,25);
    assert.ok(result.hypotheses[0].suggestions.length>0);
    const flawed=designProductExperiments({hypotheses:[{hypothesisText:"Users will love it",productType:"new"}]});
    assert.ok(flawed.hypotheses[0].findings.some(x=>x.code==="PASS_BAR_MISSING"));
    assert.ok(flawed.hypotheses[0].findings.some(x=>x.code==="COUNTER_METRIC_MISSING"));
});

test("experiment designer rejects malformed hypotheses and bounded options",()=>{
    assert.throws(()=>designProductExperiments({hypotheses:[{}]}));
    assert.throws(()=>designProductExperiments({hypotheses:[],maxSuggestions:4}));
});

test("plan decision audit exposes only the current dependency frontier and blocks unconfirmed assumptions",()=>{
    const result=auditPlanDecisionLog({title:"Migration",stage:"round",questions:[
        {id:"q1",question:"Which runtime?",status:"open",kind:"decision",recommendation:"Keep browser local"},
        {id:"q2",question:"How many files?",status:"open",kind:"fact",dependsOn:["q1"],recommendation:"Inspect repository"},
        {id:"q3",question:"Can we defer?",status:"assumed",confirmed:false,dependsOn:[]}
    ]});
    assert.deepEqual(result.frontier.map(x=>x.id),["q1"]);
    assert.ok(result.findings.some(x=>x.code==="UNCONFIRMED_ASSUMPTION"));
    assert.ok(result.blocked.includes("q2"));
});

test("plan decision audit catches dependency cycles and final-stage open questions",()=>{
    const result=auditPlanDecisionLog({stage:"final",questions:[
        {id:"a",question:"A",status:"open",dependsOn:["b"],recommendation:"A"},
        {id:"b",question:"B",status:"open",dependsOn:["a"],recommendation:"B"}
    ]});
    assert.ok(result.findings.some(x=>x.code==="DEPENDENCY_CYCLE"));
    assert.ok(result.findings.some(x=>x.code==="OPEN_QUESTIONS_REMAIN"));
    assert.throws(()=>auditPlanDecisionLog({questions:[{id:"a",question:"A"},{id:"a",question:"duplicate"}]}));
});

test("workflow spec gate requires actor, checkpoints, output and measurable done criteria",()=>{
    const good=auditWorkflowSpecification({trigger:"When a release is requested",steps:[{actor:"Maintainer",action:"Review changes"}],
        checkpoints:[{decision:"Proceed?",brief:"Tests and approvals pass"}],outputDestination:"release record",doneCriteria:"All checks pass",openQuestions:[]});
    assert.equal(good.implementable,true);
    const bad=auditWorkflowSpecification({steps:[{action:"Do work"}]});
    assert.equal(bad.implementable,false);
    assert.ok(bad.findings.some(x=>x.code==="OUTPUT_DESTINATION_MISSING"));
});

test("native discovery planning Skills are registered through Mộc",()=>{
    for(const id of ["experiment-design","plan-decision-audit","workflow-spec-audit"])
        assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
    assert.equal(MocAI.runNativeSkill("experiment-design",{hypotheses:[]}).ok,true);
});
