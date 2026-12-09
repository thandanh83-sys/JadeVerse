import test from "node:test";
import assert from "node:assert/strict";
import {
    auditCodeTour, buildOnboardingGuide, auditDataQuality, analyzeModuleDepth,
    auditDesignTokens, auditDocumentationDrift, lintDomainGlossary, auditGitCommandSafety
} from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("code tour checks rationale quality and current symbol anchors",()=>{
    const result=auditCodeTour({minWhyRatio:1,anchors:[{id:"MocAI.dispatch",status:"current"}],stops:[
        {id:"s1",title:"Request path",anchor:"MocAI.dispatch",
            note:"This boundary exists because it keeps routing decisions in one orchestrator and prevents capabilities from owning user-facing control flow during normal requests.",
            question:"Where is the request routed?",gotcha:"Do not add a second orchestrator."}
    ]});
    assert.equal(result.valid,true);
    assert.equal(result.whyRatio,1);
    assert.match(result.markdown,/Request path/u);
    const stale=auditCodeTour({stops:[{id:"x",title:"Old",anchor:"gone",note:"This function calls a handler.",question:"Why?",gotcha:"None"}],anchors:[{id:"moved",status:"moved"}]});
    assert.ok(stale.findings.some(x=>x.code==="ANCHOR_NOT_FOUND"));
    assert.ok(stale.findings.some(x=>x.code==="WHY_NOTE_TOO_SHORT"));
});

test("onboarding guide marks unprovided facts as TODO and reports setup blockers",()=>{
    const result=buildOnboardingGuide({projectName:"Văn Hiến",audience:"junior",stack:{runtime:"Browser JS"},
        commands:{test:"npm test"},entryPoints:[{path:"js/main.js",purpose:"Bootstrap"}],
        environment:["MODEL_PATH"],setupChecks:[{name:"Tests",status:"fail",fix:"Run the test suite"}]});
    assert.equal(result.blockerCount,1);
    assert.ok(result.todoCount>0);
    assert.match(result.markdown,/TODO/u);
    assert.match(result.markdown,/Run the test suite/u);
});

test("data quality audit checks values, uniqueness, freshness and schema drift",()=>{
    const rows=[{id:"a",status:"ready",updatedAt:"2026-12-09T10:00:00Z"},{id:"a",status:"unknown",updatedAt:"2026-12-01T10:00:00Z"},{id:"c",status:null,updatedAt:"2026-12-09T09:00:00Z"}];
    const result=auditDataQuality({rows,checks:[
        {type:"unique",field:"id"},{type:"not_null",field:"status",threshold:.1},
        {type:"accepted_values",field:"status",values:["ready","blocked"]},
        {type:"freshness",field:"updatedAt",max_age_min:60,now:Date.parse("2026-12-09T11:00:00Z")}
    ],baselineSchema:[{name:"id",type:"string"},{name:"status",type:"string"}],
        currentSchema:[{name:"id",type:"string"},{name:"status",type:"number"},{name:"createdAt",type:"date"}]});
    assert.ok(result.findings.some(x=>x.code==="DATA_QUALITY_CHECK_FAILED"));
    assert.ok(result.schemaDrift.some(x=>x.change==="modified"&&x.column==="status"));
    assert.ok(result.schemaDrift.some(x=>x.change==="added"&&x.column==="createdAt"));
    assert.equal(result.rowCount,3);
});

test("module depth analysis ranks shallow pass-through modules and audits interface alternatives",()=>{
    const result=analyzeModuleDepth({modules:[
        {id:"adapter",exports:["get","set"],implementationLines:4,forwardedCalls:3,callers:12,changeFrequency:8},
        {id:"domain",exports:["evaluate"],implementationLines:80,forwardedCalls:2,callers:5,changeFrequency:3}
    ],designs:[
        {name:"wide",operations:Array.from({length:9},(_,i)=>({name:"op"+i,behavior:"Owns domain behavior"})),dependencies:["a","b"]}
    ]});
    assert.ok(result.modules[0].labels.includes("pass-through"));
    assert.ok(result.rankedCandidates.some(x=>x.id==="adapter"));
    assert.ok(result.interfaceReviews[0].findings.includes("large-public-surface"));
});

test("design system audit validates hex tokens, WCAG text contrast and alt attributes",()=>{
    const result=auditDesignTokens({tokens:{ink:"#000000",paper:"#ffffff"},
        usages:[{file:"theme.css",value:"#ff0000"}],
        pairs:[{foreground:"#000000",background:"#ffffff"},{foreground:"#888888",background:"#ffffff"}],
        html:["<img src='hero.png'>"]});
    assert.equal(result.contrast[0].passed,true);
    assert.equal(result.contrast[1].passed,false);
    assert.ok(result.findings.some(x=>x.code==="UNMANAGED_COLOR_VALUE"));
    assert.ok(result.findings.some(x=>x.code==="IMAGE_ALT_MISSING"));
    assert.equal(result.grade,"C");
});

test("documentation drift audit detects broken links, stale symbol references and old reviews",()=>{
    const codeTick=String.fromCharCode(96);
    const result=auditDocumentationDrift({asOf:"2026-12-09",availablePaths:["README.md"],currentSymbols:["MocAI"],
        documents:[{path:"docs/guide.md",content:"[home](missing.md) "+codeTick+"OldDispatcher"+codeTick,lastReviewed:"2026-01-01"}]});
    assert.ok(result.findings.some(x=>x.code==="BROKEN_LOCAL_LINK"));
    assert.ok(result.findings.some(x=>x.code==="POSSIBLY_STALE_SYMBOL_REFERENCE"));
    assert.ok(result.findings.some(x=>x.code==="DOCUMENT_CRITICALLY_STALE"));
});

test("domain glossary audit detects duplicate language, banned aliases and incomplete ADRs",()=>{
    const result=lintDomainGlossary({terms:[
        {term:"Subscription",definition:"A recurring entitlement",owner:"Product",avoid:["membership"]},
        {term:"Account",definition:"A payer profile",owner:"Billing",avoid:["Account","membership"]}
    ],documents:[{path:"docs/billing.md",content:"The membership is active."}],
        decisions:[{id:"ADR-001",status:"accepted",context:"",decision:"Keep term",consequences:""}]});
    assert.ok(result.findings.some(x=>x.code==="ALIAS_COLLIDES_WITH_CANONICAL"));
    assert.ok(result.findings.some(x=>x.code==="BANNED_ALIAS_USED"));
    assert.ok(result.findings.some(x=>x.code==="ADR_FIELDS_MISSING"));
});

test("git command safety flags destructive commands and protected branch pushes",()=>{
    const result=auditGitCommandSafety({branch:"main",commands:[
        "git reset --hard HEAD","git push origin main","git status","git clean -fdx"
    ]});
    assert.ok(result.findings.some(x=>x.rule==="GIT_RESET_HARD"));
    assert.ok(result.findings.some(x=>x.rule==="GIT_PROTECTED_BRANCH_PUSH"));
    assert.ok(result.findings.some(x=>x.rule==="GIT_CLEAN_FORCE"));
    assert.equal(result.verdict,"block");
    const feature=auditGitCommandSafety({branch:"feature/new",commands:["git push --force-with-lease origin feature/new"]});
    assert.equal(feature.findings.length,0);
});

test("eight developer-experience Skills are registered and callable through MocAI",()=>{
    const ids=["code-tour","codebase-onboarding","data-quality-audit","module-depth-analysis","design-system-audit","documentation-drift-audit","domain-glossary-audit","git-command-safety"];
    for(const id of ids)assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
    assert.equal(MocAI.runNativeSkill("codebase-onboarding",{projectName:"test"}).ok,true);
});
