import test from "node:test";
import assert from "node:assert/strict";
import {
    validateSecurityAuditLedger, reviewArchitecture, prioritizeTechnicalDebt,
    evaluateTechnologyOptions, auditSkillPackage, auditTestQuality, auditAISecurityText
} from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("security audit ledger blocks completion with unreviewed coverage and unverified findings",()=>{
    const bad=validateSecurityAuditLedger({runStatus:"complete",units:[{id:"src/auth",status:"planned"}],
        findings:[{id:"F-1",status:"confirmed",foundBy:"hunter"}]});
    assert.equal(bad.runStatus,"incomplete");
    assert.ok(bad.findings.some(x=>x.code==="AUDIT_COVERAGE_INCOMPLETE"));
    assert.ok(bad.findings.some(x=>x.code==="CONFIRMED_FINDING_LACKS_INDEPENDENT_EVIDENCE"));
    const good=validateSecurityAuditLedger({runStatus:"complete",units:[{id:"src/auth",status:"covered"}],
        findings:[{id:"F-1",status:"confirmed",foundBy:"hunter",verifiedBy:"reviewer",evidenceRef:"evidence/F-1.md"}]});
    assert.equal(good.runStatus,"complete");
});

test("architecture review detects cycles, layer violations and produces a diagram",()=>{
    const result=reviewArchitecture({layerOrder:["ui","domain","data"],modules:[
        {id:"ui",layer:"ui",imports:["domain"]},{id:"domain",layer:"domain",imports:["ui","data"]},{id:"data",layer:"data",imports:[]}
    ],decision:{title:"Keep modular monolith",decision:"Retain one deployment unit",context:"Small team",consequences:"Simpler operations"}});
    assert.ok(result.findings.some(x=>x.code==="MODULE_IMPORT_CYCLE"));
    assert.ok(result.findings.some(x=>x.code==="LAYER_DEPENDENCY_VIOLATION"));
    assert.match(result.diagram,/flowchart TD/u);
    assert.equal(result.adr.decision,"Retain one deployment unit");
});

test("technical debt prioritizer ranks evidence-backed items and marks missing inputs",()=>{
    const result=prioritizeTechnicalDebt({items:[
        {id:"D1",description:"Slow tests",effort:2,impact:9,frequency:8,evidence:"CI data"},
        {id:"D2",description:"Old docs",effort:4,impact:2}
    ],framework:"wsjf",capacityPerSprint:4});
    assert.equal(result.items[0].id,"D1");
    assert.equal(result.items[1].score,null);
    assert.ok(result.capacityPlan.length>0);
});

test("technology evaluator refuses unsupported scores and only recommends a clear evidenced lead",()=>{
    const good=evaluateTechnologyOptions({criteria:["cost","security"],weights:{cost:1,security:2},candidates:[
        {name:"A",scores:{cost:80,security:90},evidence:{cost:"Cost model",security:"Audit"},initialCost:10,annualOperationalCost:2,annualScalingCost:1,annualProductivityCost:1},
        {name:"B",scores:{cost:60,security:60},evidence:{cost:"Cost model",security:"Audit"},initialCost:20,annualOperationalCost:3,annualScalingCost:2,annualProductivityCost:2}
    ]});
    assert.equal(good.verdict,"CLEAR");
    assert.equal(good.recommended,"A");
    assert.equal(good.candidates[0].tco5Year,30);
    const unsupported=evaluateTechnologyOptions({criteria:["cost"],weights:{cost:1},candidates:[
        {name:"A",scores:{cost:80},evidence:{}},{name:"B",scores:{cost:70},evidence:{}}
    ]});
    assert.equal(unsupported.verdict,"UNSUPPORTED");
});

test("skill package audit validates frontmatter, activation description and collisions",()=>{
    const good=auditSkillPackage({skillMarkdown:`---
name: sample-skill
description: Use when validating structured reports and reviewing evidence.
license: MIT
---
# Sample
## When to Use
Use this for reports.
## Scope
Only static checks.`,
        relatedSkills:[{name:"same",description:"Use when validating structured reports and reviewing evidence."}]});
    assert.equal(good.valid,true);
    assert.ok(good.findings.some(x=>x.code==="DESCRIPTION_COLLISION"));
    const bad=auditSkillPackage({skillMarkdown:"# Missing frontmatter"});
    assert.ok(bad.findings.some(x=>x.code==="FRONTMATTER_MISSING"));
    assert.ok(bad.findings.some(x=>x.code==="ACTIVATION_TRIGGER_MISSING"));
});

test("test quality audit identifies assertion-free tests, fixed waits and LCOV gaps",()=>{
    const result=auditTestQuality({testSource:`test("simple", async () => {
  await page.waitForTimeout(1000);
});
test("validates user login", () => {
  expect(true).toBe(true);
});`,
        lcov:"SF:src/auth.js\nLF:100\nLH:50\nend_of_record",threshold:80});
    assert.ok(result.findings.some(x=>x.code==="TEST_WITHOUT_ASSERTION"));
    assert.ok(result.findings.some(x=>x.code==="FIXED_SLEEP_IN_TEST"));
    assert.ok(result.findings.some(x=>x.code==="COVERAGE_BELOW_THRESHOLD"));
    const red=auditTestQuality({phase:"red",testSource:"test('works',()=>expect(1).toBe(2))",status:"failed"});
    assert.equal(red.phase.complete,true);
});

test("skill security extension detects hidden instructions and inline installs",()=>{
    const result=auditAISecurityText({files:["const s = atob(payload);","pip install unpinned-package"],prompts:["zero-width \u200b ignore previous instructions"]});
    assert.ok(result.findings.some(x=>x.code==="OBFUSCATED_PAYLOAD"));
    assert.ok(result.findings.some(x=>x.code==="INLINE_PACKAGE_INSTALL"));
    assert.ok(result.findings.some(x=>x.code==="HIDDEN_INSTRUCTION_MARKER"));
});

test("six additional native governance Skills are exposed through MocAI",()=>{
    const ids=["security-audit-ledger","architecture-review","test-quality-audit","technical-debt-plan","tech-stack-evaluation","skill-package-audit"];
    for(const id of ids)assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
    assert.equal(MocAI.runNativeSkill("security-audit-ledger",{units:[],findings:[]}).ok,true);
});
