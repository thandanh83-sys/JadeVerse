import test from "node:test";
import assert from "node:assert/strict";
import {
    mapAssumptions, mapDependencies, generateChangelog,
    validateBugDiagnosis, routeSkillIntent, evaluateAgentTranscript
} from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("assumption mapping prioritizes impact and uncertainty and flags unsupported confidence", () => {
    const result = mapAssumptions({ assumptions: [
        { id:"a", description:"Users need this", category:"value", impact:9, confidence:"high" },
        { id:"b", description:"This is usable", category:"usability", impact:8, confidence:"low" }
    ]});
    assert.equal(result.assumptions[0].id, "b");
    assert.ok(result.assumptions.some(x=>x.findings.includes("high-confidence-without-evidence")));
    assert.throws(()=>mapAssumptions({assumptions:[{description:"x",category:"other",impact:20,confidence:"low"}]}));
});

test("dependency map returns topological layers and detects missing nodes and cycles", () => {
    const ok=mapDependencies({tasks:[{id:"a"},{id:"b",dependsOn:["a"]},{id:"c",dependsOn:["a"]},{id:"d",dependsOn:["b","c"]}]});
    assert.equal(ok.ok,true);
    assert.deepEqual(ok.layers,[["a"],["b","c"],["d"]]);
    assert.equal(mapDependencies({tasks:[{id:"a",dependsOn:["missing"]}]}).code,"MISSING_DEPENDENCY");
    assert.equal(mapDependencies({tasks:[{id:"a",dependsOn:["b"]},{id:"b",dependsOn:["a"]}]}).code,"DEPENDENCY_CYCLE");
});

test("changelog parses Conventional Commits and selects the highest SemVer bump", () => {
    const result=generateChangelog({baseVersion:"1.2.3",commits:[
        "fix(reader): correct pagination","feat(search): add filters","feat(api)!: remove old field"
    ]});
    assert.equal(result.nextVersion,"2.0.0");
    assert.match(result.markdown,/BREAKING CHANGES/u);
    assert.equal(result.parsed.length,3);
    assert.equal(generateChangelog({baseVersion:"1.2.3",commits:["updated stuff"]}).nextVersion,"1.2.4");
});

test("bug diagnosis validation requires reproducible symptom and falsifiable hypotheses", () => {
    const result=validateBugDiagnosis({symptom:"wrong total",reproduction:"run fixture",hypotheses:[
        {mechanism:"rounding occurs early",prediction:"decimal fixture differs"},
        {mechanism:"duplicate row",prediction:"unique ids fix total"}
    ],experiments:[{variable:"rounding",observation:"unchanged"}],regressionTest:"total.test.js"});
    assert.equal(result.valid,true);
    assert.equal(validateBugDiagnosis({}).valid,false);
});

test("skill intent router returns ranked lexical candidates without activating them", () => {
    const result=routeSkillIntent({query:"review code quality and security",catalog:[
        {id:"code-review",name:"code reviewer",domain:"engineering",tags:["review","quality"],description:"inspect code"},
        {id:"poetry",name:"poetry analysis",domain:"literature",tags:["poem"],description:"analyze verse"}
    ]});
    assert.equal(result.candidates[0].id,"code-review");
    assert.equal(result.strongMatch,true);
});

test("agent transcript evaluator detects regressions and budget overruns", () => {
    const result=evaluateAgentTranscript({baseline:[{scenarioId:"s1",status:"pass"}],
        candidate:[{scenarioId:"s1",status:"fail",latencyMs:1200,cost:2,assertions:[{passed:false}]}],
        maxLatencyMs:1000,maxCost:1});
    assert.equal(result.regressionCount,1);
    assert.equal(result.budgetFailures,1);
});

test("all six workflows are registered and callable through Mộc", () => {
    const ids=["assumption-mapping","dependency-mapping","changelog-generation","bug-diagnosis-validation","skill-intent-routing","agent-transcript-evaluation"];
    for(const id of ids){
        assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
        assert.ok(SkillEngine.listNativeSkills().some(item=>item.id===id));
    }
    assert.equal(MocAI.runNativeSkill("dependency-mapping",{tasks:[{id:"a"}]}).ok,true);
});
