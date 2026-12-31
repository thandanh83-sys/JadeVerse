import test from "node:test";
import assert from "node:assert/strict";
import {
    CAPABILITY_SKILL_PROFILES, CapabilityEngine, SkillEngine, answerFromEvidence,
    buildExecutionPlan, calculateExpression, calibrateEvidence, comprehendText,
    synthesizeEvidence, validateLiteraryInsight, reviewEditorialText, validateNativeSkillRegistry
} from "../js/ai/skills-engine.js";

test("Capability skill profiles cover all 14 public Mộc capabilities", () => {
    const currentCapabilities = ["analysis","character","comparison","fortune","goi-mo","history","khuc-tan-thuong","knowledge","literature","math-simulator","poetics","programming","translation","visualization"];
    const result = SkillEngine.validateCapabilitySkillRegistry(currentCapabilities);
    assert.equal(result.ok, true);
    assert.equal(result.expectedCapabilityCount, 14);
    assert.equal(result.missingProfiles.length, 0);
    assert.equal(result.staleProfiles.length, 0);
    assert.equal(Object.keys(CAPABILITY_SKILL_PROFILES).length, 14);
});

test("all twelve shared skill contracts match the twelve foundational capability IDs", () => {
    const capabilityIds = SkillEngine.listCapabilities().sort();
    const shared = SkillEngine.listSharedSkills();
    const sharedIds = shared.map(item => item.id).sort();
    assert.deepEqual(sharedIds, capabilityIds);
    assert.equal(shared.length, 12);
    for (const item of shared) {
        assert.ok(Array.isArray(item.objectives) && item.objectives.length >= 2, item.id);
        assert.ok(item.objectives.every(value => typeof value === "string" && value.trim()), item.id);
    }
    for (const profileId of SkillEngine.listCapabilityIds()) {
        const profile = SkillEngine.getCapabilitySkillProfile(profileId);
        assert.deepEqual(profile.sharedSkills.slice().sort(), capabilityIds);
    }
});

test("all twelve foundational capabilities have callable, bounded native entrypoints", () => {
    const cases = [
        ["domain-expertise", {capabilityId:"literature"}],
        ["synthesis", {sources:[]}],
        ["coordination", {tasks:[{id:"task-a",dependsOn:[]}]}],
        ["information-management", {record:{id:"record-a",sourceId:"source-a",recordedAt:"2026-12-11T00:00:00Z"}}],
        ["communication", {text:"Bạn có thể giúp tôi?"}],
        ["question-answering", {question:"Truyện Kiều",evidence:[{id:"work-a",text:"Truyện Kiều là tác phẩm văn học."}]}],
        ["reading-comprehension", {text:"# Tựa đề\\n\\nMột câu văn."}],
        ["calculation", {expression:"2 + 2"}],
        ["presentation", {text:"Phần một.\\n\\nPhần hai.",format:"outline"}],
        ["language", {text:"Xin chào"}],
        ["evidence-calibration", {claims:[]}],
        ["practical-execution", {goal:"Rà soát hồ sơ",tasks:[{id:"read-a",capability:"literature",effect:"read",dependsOn:[]}]}]
    ];
    for (const [id,input] of cases) {
        const result = CapabilityEngine.runCapability(id,input);
        assert.equal(result.ok,true,id);
        assert.equal(result.capability,id);
    }
    assert.equal(CapabilityEngine.runCapability("not-a-capability",{}).code,"CAPABILITY_NOT_BOUND");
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
    assert.equal(calculateExpression("2*x+1",{x:3}).value,7);
    assert.throws(()=>calculateExpression("x+1",{x:Infinity}),/variables/);
    assert.throws(()=>calculateExpression("x+1",{process:1}),/variables/);
    assert.throws(()=>calculateExpression("missing+1"),/unknown variable.*variables/);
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


test("Mộc-native editorial skill performs deterministic clarity, specificity and proof sweeps", () => {
    const result = reviewEditorialText({
        genre: "academic",
        text: "Mọi người đều biết phương pháp này luôn luôn tốt. Đây là một cách tiếp cận rất sâu sắc và quan trọng. " +
            "Câu này có nhiều từ được viết liên tục để kiểm tra khả năng phát hiện câu dài và cách chia ý trong một đoạn văn bản học thuật, " +
            "đồng thời kiểm tra việc giữ nguyên luận điểm, dẫn chứng và mối quan hệ giữa các phần của lập luận."
    });
    assert.equal(result.capability, "language");
    assert.ok(result.findings.some(item => item.sweep === "clarity"));
    assert.ok(result.findings.some(item => item.sweep === "specificity"));
    assert.ok(result.findings.some(item => item.sweep === "proof"));
    assert.equal(result.verifiedFacts, false);
    assert.ok(result.omittedSweeps.includes("conversion"));
});

test("Mộc-native editorial skill rejects invalid inputs and does not treat literary style as conversion copy", () => {
    assert.throws(() => reviewEditorialText({text:""}), /text is required/);
    const result = reviewEditorialText({genre:"literary",text:"Ta đi qua mùa hạ. Mình nghe tiếng lá."});
    assert.ok(result.omittedSweeps.includes("emotional-pressure"));
    assert.equal(result.findings.some(item => item.sweep === "reader-friction"), false);
});


test("Claude copy-editing is now implemented and owned as a native Mộc skill", () => {
    const registered = SkillEngine.listNativeSkills();
    const editorial = registered.find(item => item.id === "editorial-review");
    assert.ok(editorial);
    assert.equal(editorial.owner, "MocAI");
    assert.equal(editorial.status, "native-js");
    assert.equal(SkillEngine.getNativeSkillInfo("editorial-review").capability, "language");
    const result = SkillEngine.runNativeSkill("editorial-review", {
        genre: "general",
        text: "Mọi người đều biết điều này luôn luôn đúng. Đây là một cách làm rất tốt."
    });
    assert.equal(result.skill, "native-editorial-review");
    assert.ok(result.findingCount > 0);
    assert.equal(SkillEngine.runNativeSkill("not-imported", {}).code, "MOC_SKILL_NOT_FOUND");
});


test("evidence calibration integrates source triangulation without inventing source independence", () => {
    const result = calibrateEvidence({claims:[{
        id:"claim-1",text:"Một nhận định quan trọng",significance:"high",evidence:[
            {sourceId:"s1",assessment:"supports",independence:"independent",independenceGroup:"publisher-a",
                quality:{methodology:"peer-reviewed",peerReview:true}},
            {sourceId:"s2",assessment:"supports",independence:"independent",independenceGroup:"publisher-a"},
            {sourceId:"s3",assessment:"supports",independence:"unknown"}
        ]
    }]});
    const claim=result.claims[0];
    assert.equal(claim.independentSupportingSourceCount,1);
    assert.equal(claim.corroborationStatus,"single-independent-source");
    assert.ok(claim.warnings.includes("high-significance-claim-needs-two-independent-supporting-sources"));
    assert.ok(claim.warnings.includes("source-independence-not-established"));
    assert.equal(claim.verified,false);
});

test("evidence calibration excludes explicitly retracted sources from supporting evidence", () => {
    const result=calibrateEvidence({claims:[{
        id:"claim-2",text:"Claim",evidence:[
            {sourceId:"retracted",assessment:"supports",retracted:true},
            {sourceId:"live",assessment:"supports",independence:"independent"}
        ]
    }]});
    assert.equal(result.claims[0].retractedSourceCount,1);
    assert.equal(result.claims[0].supportingSourceCount,1);
    assert.equal(result.claims[0].evidence[0].assessment,"excluded-retracted-source");
});


test("Native skill registry contains 81 distinct single-handler skills and valid aliases", () => {
    const result = validateNativeSkillRegistry();
    assert.equal(result.totalSkills, 81);
    assert.ok(result.totalAliases >= 1);
    assert.equal(result.ok, true, JSON.stringify(result.invalid));
    assert.deepEqual(result.invalid, []);
    assert.equal(SkillEngine.validateNativeSkillRegistry().ok, true);
});
