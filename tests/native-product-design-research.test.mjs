import test from "node:test";
import assert from "node:assert/strict";
import {
    generateDesignDirectionSpec, generateDesignTokenSystem, runResearchSynthesis,
    gradeResearchInsights, generateUserResearchArtifacts, scoreProductManagement,
    auditProductStrategy, decomposeSpecToRepo, auditUXCopy
} from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("design direction creates palette, readable shades and chart recommendations from supplied questions",()=>{
    const result=generateDesignDirectionSpec({brandColor:"#2563EB",stylePreset:"modern",target:"AA",
        brief:{product:"Literature library",audience:"Readers",platform:"web",modes:["light","dark"],
            dataQuestions:["Compare the top ten authors","Show reading trend over time","What is the share by genre?"]}});
    assert.equal(result.product,"Literature library");
    assert.equal(result.charts[0].suggestedChart,"bar");
    assert.equal(result.charts[1].suggestedChart,"line");
    assert.equal(result.palette.primaryScale["500"].toUpperCase(),"#2563EB");
    assert.equal(result.contrast.target,"AA");
    assert.equal(result.touchTargetMin,44);
    assert.throws(()=>generateDesignDirectionSpec({brandColor:"not-a-color"}));
});

test("design token system creates three-tier token groups and a reduced-motion stylesheet",()=>{
    const result=generateDesignTokenSystem({brandColor:"#0F766E",stylePreset:"modern",stack:"css",target:"AA",
        components:["button","card"],includeDark:true});
    assert.ok(result.tokens.primitive.color.primary);
    assert.ok(result.tokens.semantic.color.primary);
    assert.ok(result.tokens.component.button.states.includes("focus-visible"));
    assert.match(result.exports.css,/prefers-reduced-motion/u);
    assert.ok(Array.isArray(result.contrast));
    assert.throws(()=>generateDesignTokenSystem({brandColor:"red"}));
});

test("research summarizer merges tagged snippets and grades insight strength with evidence gaps",()=>{
    const result=runResearchSynthesis({snippets:[
        {theme:"search",participantId:"p1",quote:"Hard to find poems"},
        {theme:"search",participantId:"p2",quote:"Search misses old works"},
        {theme:"search",participantId:"p3",quote:"Need better filters"}
    ],insights:[
        {id:"I1",statement:"Readers struggle to find rare works",sourceCount:6,segmentCount:2,evidenceCount:8,disconfirmingCount:1,
            disconfirmingChecked:true,biasReviewed:true,actionableImplication:"Improve facets"},
        {id:"I2",statement:"Everyone wants AI",confidence:"high"}
    ]});
    assert.equal(result.themes[0].confidence,"supported-theme");
    assert.equal(result.insightGrades.insights[0].grade,"keep");
    assert.equal(result.insightGrades.insights[1].grade,"cannot-grade");
    assert.ok(result.insightGrades.findings.some(x=>x.code==="HIGH_CONFIDENCE_LOW_SOURCE_COUNT"));
});

test("user research artifacts build evidence-linked segments, journeys and calculate SUS",()=>{
    const answers=[5,1,5,1,4,2,4,2,5,1];
    const result=generateUserResearchArtifacts({participants:[
        {id:"p1",segment:"students",goals:["find poetry"],painPoints:["slow filters"],primaryDevice:["mobile"]},
        {id:"p2",segment:"students",goals:["find poetry"],painPoints:["unclear categories"],primaryDevice:["mobile"]},
        {id:"p3",segment:"teachers",goals:["prepare lessons"],painPoints:["missing sources"],primaryDevice:["desktop"]}
    ],journey:{persona:"Reader",goal:"Find a verified poem",stages:[
        {name:"Discover",emotion:4,evidence:["p1","p2"],actions:["search"]},
        {name:"Verify",emotion:2,evidence:["p3"],opportunities:["show provenance"]}
    ]},usability:{susResponses:[{participantId:"p1",answers},{participantId:"p2",answers}],tasks:[
        {taskId:"find-poem",results:[{completed:true,timeSeconds:30,errors:0},{completed:false,timeSeconds:90,errors:2}]}
    ]}});
    assert.equal(result.personas.length,2);
    assert.equal(result.journeyMap.lowestStage,"Verify");
    assert.equal(result.usability.susMean,87.5);
    assert.equal(result.usability.tasks[0].completionRate,.5);
    assert.equal(result.usability.shipSignal,false);
    assert.ok(result.usability.caveat);
});

test("research persona builder rejects malformed SUS answers and does not invent missing persona traits",()=>{
    const result=generateUserResearchArtifacts({participants:[{id:"p1",segment:"single"}]});
    assert.equal(result.personas[0].evidenceStatus,"directional-only");
    assert.ok(result.personas[0].attributesNotProvided.includes("demographic profile"));
    assert.throws(()=>generateUserResearchArtifacts({participants:[],usability:{susResponses:[{participantId:"p",answers:[1,2]}]}}));
});

test("product management toolkit scores RICE, flags unsupported confidence and checks PRD coverage",()=>{
    const result=scoreProductManagement({capacity:10,features:[
        {id:"A",name:"Search filters",reach:1000,impact:2,confidence:80,effort:4,evidence:"Search request count"},
        {id:"B",name:"AI mode",reach:500,impact:4,confidence:100,effort:5}
    ],interviews:[
        {question:"Would you use an AI poetry assistant?"},
        {question:"Tell me about the last time you searched for a poem."}
    ],prd:{problem:"Readers cannot filter works",users:["readers"],goals:["reduce search time"]}});
    assert.equal(result.features[0].id,"A");
    assert.ok(result.findings.some(x=>x.code==="100_PERCENT_CONFIDENCE_WITHOUT_EVIDENCE"));
    assert.ok(result.interviewAudit[0].leading);
    assert.ok(result.interviewAudit[0].neutralRewrite);
    assert.ok(result.prd.missingSections.includes("successMetrics"));
});

test("product strategy audit requires measurable linked KRs and source-backed market sizing",()=>{
    const result=auditProductStrategy({objectives:[{id:"O1",statement:"Improve findability"}],
        keyResults:[{id:"KR1",objectiveId:"O1",statement:"Increase successful searches",metric:"success rate",baseline:40,target:65,owner:"Product",dueDate:"2027-03-31"}],
        market:{tam:100,sam:40,som:5,currency:"USD",evidence:"Published market source"},
        pestel:{political:[{impact:"Regulation changes",likelihood:"medium",evidence:"Policy document"}],
            economic:[{impact:"Budget pressure",likelihood:"high",evidence:"Survey"}]}});
    assert.equal(result.keyResults[0].measurable,true);
    assert.ok(result.findings.some(x=>x.code==="PESTEL_EVIDENCE_GAPS"));
    assert.ok(result.findings.some(x=>x.code==="OBJECTIVE_WITHOUT_KEY_RESULT")===false);
    const unsupported=auditProductStrategy({objectives:[],keyResults:[],market:{},pestel:{}});
    assert.ok(unsupported.findings.some(x=>x.code==="MARKET_SIZE_UNSUPPORTED"));
});

test("spec-to-repo planner creates dependency waves and identifies missing test and oversized PR",()=>{
    const result=decomposeSpecToRepo({releaseWindowDays:21,capabilities:[
        {id:"schema",name:"Add metadata field",estimatedDays:3,acceptanceCriteria:["Field is optional"],tests:["schema test"],branches:["feat/add-metadata"]},
        {id:"ui",name:"Show metadata",estimatedDays:4,dependencies:["schema"],acceptanceCriteria:["Visible to reader"],tests:["ui test"],branches:["feat/show-metadata"]},
        {id:"docs",name:"Document metadata",estimatedDays:1,dependencies:["ui"],acceptanceCriteria:["Docs updated"],tests:[],branches:["docs/metadata"]}
    ],prPlan:[{id:"PR1",estimatedLines:800}],existingBranches:["feat/add-metadata","bad branch"]});
    assert.deepEqual(result.buildWaves,[["schema"],["ui"],["docs"]]);
    assert.ok(result.findings.some(x=>x.code==="PR_SCOPE_TOO_LARGE"));
    assert.ok(result.findings.some(x=>x.code==="TESTS_MISSING"));
    assert.ok(result.branchAudit.some(x=>!x.valid));
});

test("UX copy audit flags blame, vague CTAs, empty error recovery and glossary violations",()=>{
    const result=auditUXCopy({sources:[{file:"src/ui.js",content:[
        'const a = "Click here";',
        'const b = "You entered an invalid user";',
        'const c = "Something went wrong";',
        'const d = "Use membership to access your work";'
    ].join("\n")}],glossary:[{term:"account",avoid:["membership"]}],budgets:{button:12},expansionFactor:2});
    assert.ok(result.findings.some(x=>x.findings.includes("VAGUE_LABEL")));
    assert.ok(result.findings.some(x=>x.findings.includes("BLAMES_USER")));
    assert.ok(result.findings.some(x=>x.findings.includes("ERROR_WITHOUT_NEXT_STEP")));
    assert.ok(result.findings.some(x=>x.findings.some(f=>f.startsWith("BANNED_TERM"))));
    assert.ok(result.nextActions.length>0);
});

test("product design and research source Skills route through Mộc native registry",()=>{
    const ids=["design-direction-spec","design-token-system","user-research-design","product-management-toolkit","product-strategy-audit","spec-to-repo-plan","ux-copy-audit"];
    for(const id of ids)assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
    assert.equal(MocAI.runNativeSkill("design-token-system",{brandColor:"#0F766E"}).ok,true);
    assert.equal(MocAI.runNativeSkill("interview-evidence-synthesis",{snippets:[],insights:[]}).ok,true);
});
