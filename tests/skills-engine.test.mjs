import test from "node:test";
import assert from "node:assert/strict";
import {
    CAPABILITY_SKILL_PROFILES, CapabilityEngine, SkillEngine, answerFromEvidence,
    buildExecutionPlan, calculateExpression, calibrateEvidence, comprehendText,
    synthesizeEvidence, validateLiteraryInsight
} from "../js/ai/skills-engine.js";

test("OpenMind skills map exactly to the eleven Mộc capabilities", () => {
    const currentCapabilities = ["analysis","character","comparison","fortune","goi-mo","history","khuc-tan-thuong","knowledge","literature","poetics","translation"];
    const result = SkillEngine.validateCapabilitySkillRegistry(currentCapabilities);
    assert.equal(result.ok, true);
    assert.equal(result.expectedCapabilityCount, 11);
    assert.equal(result.missingProfiles.length, 0);
    assert.equal(result.staleProfiles.length, 0);
    assert.equal(Object.keys(CAPABILITY_SKILL_PROFILES).length, 11);
});

test("language skill preserves names, URLs, IDs and numbers without claiming full language identification", () => {
    const result = CapabilityEngine.analyzeLanguageTask({text:"Truyện Kiều — ID: work-01, 1820, https://example.test"});
    assert.equal(result.conservativeLanguageHint, "vi");
    assert.ok(result.protectedTokens.includes("work-01"));
    assert.ok(result.protectedTokens.includes("1820"));
    assert.match(result.limitation, /không thay thế/);
});

test("reading comprehension reports structure, not semantic truth", () => {
    const result = comprehendText({text:"# Luận điểm\n\nCâu thứ nhất. Câu thứ hai.\n"});
    assert.equal(result.structure.paragraphCount, 2);
    assert.equal(result.structure.sentenceCount, 2);
    assert.deepEqual(result.headings, ["Luận điểm"]);
    assert.match(result.limitation, /không tự chứng minh/);
});

test("evidence QA abstains when nothing matches and returns source references when it does", () => {
    assert.equal(answerFromEvidence({question:"Câu hỏi khác",evidence:[{id:"a",text:"Nội dung về thơ lục bát."}]}).status,"unknown");
    const result=answerFromEvidence({question:"thơ lục bát",evidence:[{id:"work-a",text:"Bài thơ lục bát có sáu và tám tiếng."}]});
    assert.equal(result.status,"evidence-found");
    assert.equal(result.evidence[0].sourceId,"work-a");
    assert.equal(result.answer,null);
});

test("synthesis keeps conflicting values visible rather than deciding truth", () => {
    const result=synthesizeEvidence({sources:[
        {claim:"năm sáng tác",sourceId:"a",value:1820},
        {claim:"năm sáng tác",sourceId:"b",value:1821}
    ]});
    assert.equal(result.conflictedClaimCount,1);
    assert.deepEqual(result.claims[0].values,[1820,1821]);
});

test("evidence calibration does not convert review labels into verified truth", () => {
    const result=calibrateEvidence({claims:[{id:"c1",text:"Claim",evidence:[
        {sourceId:"s1",assessment:"supports"},{sourceId:"s2",assessment:"contradicts"}
    ]}]});
    assert.equal(result.claims[0].status,"conflicted");
    assert.equal(result.claims[0].verified,false);
});

test("coordination builds bounded DAG layers and rejects cycles", () => {
    const plan=buildExecutionPlan({tasks:[
        {id:"retrieve",dependsOn:[]},{id:"analyze",dependsOn:["retrieve"]},{id:"render",dependsOn:["analyze"]}
    ]});
    assert.deepEqual(plan.layers,[["retrieve"],["analyze"],["render"]]);
    assert.equal(plan.executionPerformed,false);
    assert.throws(()=>buildExecutionPlan({tasks:[
        {id:"a",dependsOn:["b"]},{id:"b",dependsOn:["a"]}
    ]}),/cycle/);
});

test("calculator evaluates bounded arithmetic without eval and rejects invalid expressions", () => {
    assert.equal(calculateExpression("sqrt(81) + 2^3").value,17);
    assert.equal(calculateExpression("-2^2").value,-4);
    assert.equal(calculateExpression("2^-2").value,0.25);
    assert.throws(()=>calculateExpression("1 / 0"),/zero/);
    assert.throws(()=>calculateExpression("process.exit()"),/unsupported token/);
});

test("literary insight validator checks exact quotes and rejects unsupported generic praise", () => {
    assert.equal(validateLiteraryInsight({quote:"Mặt trời xuống biển",originalText:"Mặt trời xuống biển"}).valid,true);
    assert.equal(validateLiteraryInsight({quote:"Câu không có",originalText:"Văn bản gốc"}).valid,false);
    assert.equal(validateLiteraryInsight({content:"Tác phẩm rất tuyệt vời"}).valid,false);
});

test("evidence QA uses whole tokens and ignores generic Vietnamese stopwords", () => {
    assert.equal(
        answerFromEvidence({question:"đây là",evidence:[{id:"a",text:"Đây là một câu văn học."}]}).status,
        "unknown"
    );
    assert.equal(
        answerFromEvidence({question:"ai",evidence:[{id:"a",text:"Hai câu thơ được ghi trong văn bản."}]}).status,
        "unknown"
    );
});
