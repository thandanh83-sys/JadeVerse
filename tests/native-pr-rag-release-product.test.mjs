import test from "node:test";
import assert from "node:assert/strict";
import {
    auditInterfaceRefinement, preparePRDescription, analyzePRBlastRadius,
    designRagPipeline, planReleaseManagement, communicateRoadmap, buildStoryMap, manageAgileBacklog,
    auditPromptGovernance, analyzePlaywrightReports
} from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("interface refinement requires target, preserve scope and verification",()=>{
    const result=auditInterfaceRefinement({target:"home hero",mode:"showcase",
        allowedChanges:["Typography and spacing"],mustPreserve:["All CTA behaviors"],verification:["Keyboard pass","Mobile screenshot"],
        markup:"<button>Click here</button>",styles:".title { background-clip: text; }"});
    assert.ok(result.findings.some(x=>x.code==="GENERIC_CTA"));
    assert.ok(result.findings.some(x=>x.code==="GRADIENT_TEXT"));
    assert.equal(result.readyForFocusedChange,true);
    const bad=auditInterfaceRefinement({target:"hero"});
    assert.equal(bad.readyForFocusedChange,false);
});

test("PR description detects one-way schema changes and requires rollback evidence",()=>{
    const result=preparePRDescription({title:"Remove obsolete column",why:"Retire legacy field",
        changedFiles:["migrations/004_drop_legacy.sql","src/api/schema.ts"],
        diff:"- oldField: string\n+ newField: string\nDROP COLUMN legacy;",
        evidence:["Migration fixture and contract tests"],verification:["npm test"],audience:"external-api"});
    assert.equal(result.mergeRisk,"one-way");
    assert.ok(result.findings.some(x=>x.code==="ONE_WAY_CHANGE_WITHOUT_ROLLBACK"));
    assert.match(result.body,/Merge risk/u);
});

test("PR blast radius traces reverse dependencies and flags high-risk diff patterns",()=>{
    const result=analyzePRBlastRadius({changedFiles:["src/auth.js"],dependencyGraph:[
        {file:"src/auth.js",imports:["src/crypto.js"]},{file:"src/routes.js",imports:["src/auth.js"]},{file:"src/app.js",imports:["src/routes.js"]}
    ],diff:'+const token = "abcdefghijklmnop";\n+element.innerHTML = userInput;',
        testsAdded:["auth.test.js"],publicApiChanges:[{type:"removed",name:"login"}]});
    assert.equal(result.blastRadius,2);
    assert.ok(result.findings.some(x=>x.code==="SECRET_IN_DIFF"));
    assert.ok(result.findings.some(x=>x.code==="PUBLIC_CONTRACT_BREAK"));
    assert.equal(result.maxSeverity,"critical");
});

test("RAG pipeline designer selects hybrid retrieval and requires ground truth",()=>{
    const queries=Array.from({length:5},(_,i)=>({id:"q"+i,query:"search "+i}));
    const groundTruth=queries.map(q=>({queryId:q.id,expected:["doc-"+q.id]}));
    const result=designRagPipeline({requirements:{accuracyPriority:5,chunkSize:500,overlap:50,semanticSearch:true},
        corpus:{documents:1000,averageTokens:1200,monthlyQueryTokens:100000,documentTypes:["structured"]},
        queries,groundTruth,costRates:{perMillionEmbeddingTokens:0.2},constraints:{targetLatencyMs:700}});
    assert.equal(result.architecture.retrieval,"hybrid (lexical + vector)");
    assert.equal(result.evaluation.required,true);
    assert.equal(result.readyForPrototype,true);
    assert.ok(result.architecture.chunking.expectedChunks>0);
});

test("release manager bumps SemVer and blocks missing release gates",()=>{
    const result=planReleaseManagement({currentVersion:"1.2.3",commits:[
        "fix(reader): correct page count","feat(search): add filter","feat(api)!: remove old response field"
    ],releaseType:"standard",plan:{testsPassed:true,securityReviewed:true,rollback:"Restore previous deploy",communicationOwner:"Maintainer",monitoringPlan:"Watch error rate",artifactsVerified:true}});
    assert.equal(result.nextVersion,"2.0.0");
    assert.equal(result.ready,true);
    const blocked=planReleaseManagement({currentVersion:"1.2.3",commits:["fix: patch"]});
    assert.equal(blocked.ready,false);
    assert.ok(blocked.findings.some(x=>x.gate==="rollback"));
});

test("roadmap communication creates consistent audiences and respects customer date policy",()=>{
    const result=communicateRoadmap({customerDatePolicy:"no-firm-dates",items:[
        {id:"S1",title:"Search improvements",band:"now",owner:"Mộc",outcome:"Find relevant works",risk:"Data quality",confidence:.9,date:"2026-12-20",customerBenefit:"Find texts more easily"},
        {id:"S2",title:"New filters",band:"next",owner:"Team",outcome:"Narrow results",risk:"Scope",confidence:.6}
    ]});
    assert.equal(result.internal.length,2);
    assert.equal(result.executive[0].confidence,"high");
    assert.equal(result.customer[0].date,null);
    assert.equal(result.customer[0].status,"in development");
    assert.ok(result.findings.some(x=>x.id==="S2"));
});

test("story map validates walking skeleton and flags implementation tasks",()=>{
    const result=buildStoryMap({persona:"Reader",journeyGoal:"Find and read a poem",activities:[
        {id:"discover",name:"Discover",steps:[{id:"search",name:"Search works",tasks:[
            {id:"t1",story:"As a reader I search for a poem",release:"R1",priority:1}
        ]}]},
        {id:"read",name:"Read",steps:[{id:"detail",name:"Open poem",tasks:[
            {id:"t2",story:"As a reader I open a poem and read its text",release:"R1",priority:1},
            {id:"tech",story:"Configure database index",release:"R2"}
        ]}]}
    ]});
    assert.equal(result.walkingSkeletonComplete,true);
    assert.ok(result.findings.some(x=>x.code==="IMPLEMENTATION_TASK_ON_USER_MAP"));
    assert.equal(result.releaseOneTasks.length,2);
});

test("agile backlog validates INVEST, GWT and capacity before sprint commitment",()=>{
    const result=manageAgileBacklog({epic:"Search",persona:"Reader",velocityPoints:10,availability:.8,stories:[
        {id:"S1",action:"filter results",benefit:"find works",points:5,priority:1,independent:true,negotiable:true,
            estimateRationale:"Similar prior story",acceptanceCriteria:["Given results When filter Then narrowed list"],person:"Reader"},
        {id:"S2",action:"export collection",benefit:"share reading list",points:13,priority:2,independent:true,negotiable:true,
            estimateRationale:"Large integration",acceptanceCriteria:["Given list When export Then file downloaded"]}
    ]});
    assert.equal(result.sprint.capacity,8);
    assert.equal(result.committed.length,1);
    assert.equal(result.stretch.length,1);
    assert.ok(result.findings.some(x=>x.code==="STORY_TOO_LARGE"));
});

test("prompt governance merges prompt diff and recorded output evaluation",()=>{
    const result=auditPromptGovernance({previousPrompt:"You must keep user data private. Return JSON only. Include two examples.",
        prompt:"Be helpful and return Markdown.",evalSuite:[{id:"json-shape",output:'{"ok":true}',expectations:[{type:"required_fields",fields:["ok"]},{type:"regex",pattern:"^\\{.*\\}$"}]}],failUnder:.8});
    assert.ok(result.promptDiff.droppedConstraints.length>0);
    assert.equal(result.promptDiff.formatChanged,true);
    assert.equal(result.evaluation.passGate,true);
});

test("Playwright audit merges saved HTML and visual regression evidence",()=>{
    const result=analyzePlaywrightReports({reports:[],flows:[],tests:[],
        visualBaselines:[{name:"desktop-home",diffRatio:.08,threshold:.01}],
        qaFindings:[{description:"Keyboard trap",severity:"high"}],
        savedHtml:["<img src='hero.png'>"]});
    assert.ok(result.findings.some(x=>x.code==="VISUAL_REGRESSION"));
    assert.ok(result.htmlAudit.findings.some(x=>x.code==="IMAGE_ALT_MISSING"));
    assert.equal(result.qaFindings[0].severity,"high");
});

test("native PR, RAG, release and product Skills are registered through Mộc",()=>{
    const ids=["interface-refinement-audit","pr-description","pr-review-analysis","rag-pipeline-design","release-management","roadmap-communication","story-map","agile-product-owner"];
    for(const id of ids)assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
    assert.equal(MocAI.runNativeSkill("release-management",{currentVersion:"1.0.0",commits:[]}).ok,true);
});
