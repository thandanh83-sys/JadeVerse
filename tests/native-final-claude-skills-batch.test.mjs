import test from "node:test";
import assert from "node:assert/strict";
import {
    analyzeBusinessMetrics, profileDataExport, auditDataStory, analyzeStatisticalQuestion, analyzeSurvey,
    createLearningWorkspace, auditOfficeDocument, auditKnowledgeBase, mapAndImproveProcess,
    renderMarkdownDocument, reviewMarkdownPublication, buildMarkdownSlides, packageHandoffContext, reviewSessionRetro
} from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("business intelligence scores KPI targets and missing values without inventing data",()=>{
    const r=analyzeBusinessMetrics({periods:["Q1","Q2"],metrics:[{id:"sales",name:"Sales",values:{Q1:10,Q2:12}}],targets:{sales:11}});
    assert.equal(r.metrics[0].status,"on-target");
    assert.equal(r.metrics[0].trend,2);
    assert.equal(r.metrics[0].periodOverPeriod,20);
    assert.equal(analyzeBusinessMetrics({metrics:[{id:"x",name:"X",values:{}}]}).metrics[0].status,"insufficient-data");
});

test("data analyst profiles quoted CSV values, nulls, numeric ranges and SQL traps",()=>{
    const r=profileDataExport({csv:'id,name,amount\n1,"Doe, Jane",10\n2,Bob,\n3,Bob,30',sql:"SELECT * FROM orders WHERE id NOT IN (1, NULL)"});
    assert.equal(r.rowCount,3);
    assert.equal(r.fields.find(x=>x.name==="amount").missing,1);
    assert.ok(r.sqlChecks.some(x=>x.code==="SELECT_STAR"));
    assert.ok(r.sqlChecks.some(x=>x.code==="NOT_IN_NULL"));
});

test("data storytelling checks traceability, figure refs and chart provenance",()=>{
    const r=auditDataStory({draft:"Revenue was 42. Figure 2 shows results. Limitations apply.",results:{revenue:42},chartSpecs:[{id:2,title:"Revenue",source:"finance.csv",type:"bar"}]});
    assert.equal(r.verdict,"pass");
    const bad=auditDataStory({draft:"Revenue increased.",results:{revenue:42}});
    assert.ok(bad.findings.some(x=>x.code==="RESULT_NOT_TRACEABLE_IN_DRAFT"));
});

test("statistics returns descriptive summaries and Wilson interval with supplied p-values only",()=>{
    const r=analyzeStatisticalQuestion({groups:[{name:"A",values:[1,2,3]}],successes:50,trials:100,tests:[{kind:"welch_t_test",pValue:.01},{kind:"chi_square",pValue:.02}]});
    assert.equal(r.groups[0].mean,2);
    assert.ok(r.proportion.wilson[0]<.5&&r.proportion.wilson[1]>.5);
    assert.equal(r.tests[0].adjustedPValue,.02);
});

test("survey analyzer calculates completion, response distribution and keyword counts",()=>{
    const r=analyzeSurvey({responses:[{completed:true,answers:{q:"yes"},team:"A"},{completed:false,answers:{q:"no"},team:"B"}],
        questions:[{id:"q",text:"Helpful?"}],segments:["team"],openText:["clear useful lesson","useful clear notes"]});
    assert.equal(r.completionRate,50);
    assert.equal(r.questions[0].responseCount,2);
    assert.ok(r.openTextThemes.some(x=>x.term==="useful"&&x.count===2));
});

test("learning workspace builds bounded sessions and spaced review plan",()=>{
    const r=createLearningWorkspace({topic:"Physics",goal:"Understand motion",sessions:4,daysPerWeek:2});
    assert.equal(r.schedule.weeks,2);
    assert.equal(r.curriculum.length,4);
    assert.deepEqual(r.spacedReview.map(x=>x.afterDays),[1,3,7,14,30]);
});

test("document toolkits inspect only extracted metadata and structure",()=>{
    const docx=auditOfficeDocument({kind:"docx",paragraphs:[{headingLevel:1},{headingLevel:3}],comments:[{}]});
    assert.ok(docx.findings.some(x=>x.code==="HEADING_LEVEL_SKIPPED"));
    assert.ok(docx.findings.some(x=>x.code==="COMMENTS_PRESENT"));
    const pdf=auditOfficeDocument({kind:"pdf",metadata:{javascript:true,author:"Draft"}});
    assert.ok(pdf.findings.some(x=>x.code==="JAVASCRIPT_PRESENT"));
    const pptx=auditOfficeDocument({kind:"pptx",slides:[{words:100,hidden:true,notes:true}]});
    assert.ok(pptx.findings.some(x=>x.code==="SLIDE_TEXT_DENSITY_HIGH"));
    const xlsx=auditOfficeDocument({kind:"xlsx",sheets:[{name:"Hidden",hidden:true,refErrors:["A1"]}]});
    assert.ok(xlsx.findings.some(x=>x.code==="HIDDEN_SHEET"));
});

test("knowledge operations finds stale, ownerless, duplicate and orphan pages",()=>{
    const r=auditKnowledgeBase({now:"2026-12-09",pages:[
        {id:"a",title:"Start",owner:"team",updatedAt:"2026-11-01",links:[]},
        {id:"b",title:"Guide",updatedAt:"2025-01-01",links:[]},
        {id:"c",title:"Guide",owner:"team",updatedAt:"2026-11-01",links:["missing"]}
    ]});
    assert.ok(r.findings.some(x=>x.code==="OWNER_MISSING"));
    assert.ok(r.findings.some(x=>x.code==="STALE_PAGE"));
    assert.ok(r.findings.some(x=>x.code==="DUPLICATE_TITLE"));
    assert.ok(r.findings.some(x=>x.code==="BROKEN_INTERNAL_LINK"));
});

test("process mapper exposes dependency cycle, handoffs and ranked improvements",()=>{
    const r=mapAndImproveProcess({steps:[
        {id:"a",name:"Intake",owner:"A",duration:2,dependsOn:["b"],handoffTo:"B"},
        {id:"b",name:"Review",owner:"B",duration:3,dependsOn:["a"]}
    ],opportunities:[{id:"o1",impact:8,effort:2}]});
    assert.equal(r.graph.code,"DEPENDENCY_CYCLE");
    assert.equal(r.handoffs.length,1);
    assert.equal(r.improvementBacklog[0].score,4);
});

test("Markdown document renderer escapes HTML and reports unresolved refs",()=>{
    const r=renderMarkdownDocument({markdown:"# Title\n\nSee [missing](#missing) and footnote[^x]."});
    assert.ok(r.findings.some(x=>x.code==="CROSS_REFERENCE_TARGET_MISSING"));
    assert.ok(r.findings.some(x=>x.code==="FOOTNOTE_DEFINITION_MISSING"));
    const escaped=renderMarkdownDocument({markdown:"<script>alert(1)</script>"});
    assert.match(escaped.html,/&lt;script&gt;/u);
});

test("Markdown review and slide outline identify structural problems",()=>{
    const review=reviewMarkdownPublication({markdown:"# Title\n### Skipped\n[local](missing.md)"});
    assert.ok(review.findings.some(x=>x.code==="HEADING_LEVEL_SKIP"));
    assert.ok(review.findings.some(x=>x.code==="LOCAL_LINK_NOT_RESOLVED"));
    const deck=buildMarkdownSlides({markdown:"# Intro\nLots of words here.\n\n## Detail\n- A\n- B",slotMinutes:1});
    assert.equal(deck.totalSlides,2);
    assert.equal(deck.withinSlot,true);
});

test("handoff packages task state and blocks placeholders or missing next steps",()=>{
    const r=packageHandoffContext({title:"Port skills",objective:"Complete port",status:"in progress",nextSteps:["Run CI"],sources:["main branch"]});
    assert.equal(r.ready,true);
    const bad=packageHandoffContext({title:"T",objective:"O",status:"S",nextSteps:["TODO"],sources:["repo"]});
    assert.equal(bad.ready,false);
    assert.ok(bad.findings.length);
});

test("session retrospective ranks valid actions and reports errors",()=>{
    const r=reviewSessionRetro({events:[{type:"tool_error",tool:"test",durationMs:20},{type:"success",durationMs:10}],
        actionItems:[{description:"Add retry",owner:"runtime",placement:"tool wrapper",priority:"high"},{description:"No owner"}]});
    assert.equal(r.failures.length,1);
    assert.equal(r.averageDurationMs,15);
    assert.equal(r.actionItems.length,1);
    assert.equal(r.invalidActionItems.length,1);
});

test("all final batch Skill IDs are registered and callable by Mộc",()=>{
    const ids=["business-intelligence","data-analyst","data-storytelling","statistical-analyst","survey-analyzer","learning-workspace",
        "docx-toolkit","pdf-toolkit","pptx-toolkit","xlsx-toolkit","knowledge-ops","process-mapper","md-document","md-review","md-slides","handoff","session-retro"];
    for(const id of ids)assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
    assert.equal(MocAI.runNativeSkill("business-intelligence",{metrics:[]}).ok,true);
    assert.equal(SkillEngine.getNativeSkillInfo("design-system-audit").status,"native-js");
});


import {
    generateDossierOutline, validateDossierClaims, auditFactInference, buildLiteratureSearchStrategy,
    assessLiteratureSources, synthesizeLiteratureThemes, auditResearchNote, runEvidenceResearch
} from "../js/ai/native-skills/workflow-toolkit.js";

test("dossier outline is purpose-specific and source triangulation checks independence and reliability",()=>{
    const outline=generateDossierOutline({subjectType:"company",purpose:"due-diligence",subject:"Example Co"});
    assert.ok(outline.sections.some(x=>x.title==="Financial and operational risks"));
    const audit=validateDossierClaims({dossierSubject:"Example Co",claims:[
        {id:"C1",statement:"Revenue increased",significance:"high",sources:[
            {name:"Filing",reliability_code:"A",independent_from:[]},
            {name:"Press",reliability_code:"B",independent_from:[]}
        ]}
    ]});
    assert.equal(audit.claimSummaries[0].independentSourceCount,2);
    assert.equal(audit.findings.length,0);
    const dependent=validateDossierClaims({claims:[{id:"C2",statement:"Claim",significance:"high",sources:[
        {name:"A",reliability_code:"E",independent_from:["B"]},{name:"B",reliability_code:"F",independent_from:["A"]}
    ]}]});
    assert.ok(dependent.findings.some(x=>x.rule==="insufficient independent sources"));
});

test("fact-inference audit flags unsupported facts and unlabeled inferences",()=>{
    const r=auditFactInference({statements:[
        {id:"F1",text:"The project launched in 2024.",claimed_category:"fact",sources:[]},
        {id:"I1",text:"This suggests the project may grow.",claimed_category:"inference",sources_count:2},
        {id:"S1",text:"Perhaps this could continue.",claimed_category:"speculation",explicitly_labeled:true}
    ]});
    assert.ok(r.findings.some(x=>x.code==="FACT_WITHOUT_SOURCES"));
    assert.ok(r.findings.some(x=>x.code==="INFERENCE_NOT_LABELLED"));
});

test("literature search builds PICO database queries and flags weak search coverage",()=>{
    const r=buildLiteratureSearchStrategy({researchQuestion:"Does exercise improve sleep?",frame:"pico",
        terms:{population:["adults","adult"],intervention:["exercise","physical activity"],comparator:["usual care"],outcome:["sleep quality","sleep"]},
        databases:["PubMed","Scopus"],filters:{year_min:2020,year_max:2025,languages:["English"]}});
    assert.match(r.queries.PubMed,/Title\\/Abstract/u);
    assert.match(r.queries.Scopus,/TITLE-ABS-KEY/u);
    assert.ok(r.prismaLog.recordsIdentified===null);
});

test("literature source triage keeps unknown metadata distinct from failed criteria",()=>{
    const r=assessLiteratureSources({asOfYear:2026,sources:[
        {id:"S1",title:"Study",relevance_to_question:"high",method_described:true,sample_size_adequate:true,peer_reviewed:true,data_or_code_available:true,year:2024,citation_count:10},
        {id:"S2",title:"Unknown",relevance_to_question:"high"}
    ]});
    assert.equal(r.rows[0].decision,"include");
    assert.ok(r.rows[1].notRecorded.length>0);
    assert.equal(r.rows[1].decision,"cannot decide");
});

test("literature synthesis distinguishes strong, contested and gap themes",()=>{
    const r=synthesizeLiteratureThemes({themes:["benefit","risk","gap"],sources:[
        {id:"A",quality:"high",theme_findings:[{theme:"benefit",stance:"supports"},{theme:"risk",stance:"supports"}]},
        {id:"B",quality:"high",theme_findings:[{theme:"benefit",stance:"supports"},{theme:"risk",stance:"disconfirms"}]},
        {id:"C",quality:"high",theme_findings:[{theme:"benefit",stance:"supports"}]}
    ]});
    assert.equal(r.themes.find(x=>x.theme==="benefit").classification,"strong");
    assert.equal(r.themes.find(x=>x.theme==="risk").classification,"contested");
    assert.equal(r.themes.find(x=>x.theme==="gap").classification,"gap");
});

test("research note audit catches uncited claims and unresolved citation markers",()=>{
    const r=auditResearchNote({markdown:"# Answer\\n\\nA claim without a citation.\\n\\n## Sources\\n[1] Official specification."});
    assert.ok(r.findings.some(x=>x.code==="CLAIM_WITHOUT_CITATION"));
    assert.ok(r.findings.some(x=>x.code==="SOURCE_NEVER_CITED"));
});


test("dossier and literature review share one native workbench with compatible legacy IDs",()=>{
    const registry=SkillEngine.listNativeSkills();
    assert.equal(registry.filter(x=>x.id==="evidence-research-workbench").length,1);
    assert.equal(registry.some(x=>x.id==="research-dossier"||x.id==="literature-review"),false);
    assert.equal(SkillEngine.getNativeSkillInfo("research-dossier").aliasOf,"evidence-research-workbench");
    assert.equal(SkillEngine.getNativeSkillInfo("literature-review").aliasOf,"evidence-research-workbench");
    assert.equal(SkillEngine.runNativeSkill("research-dossier",{subject:"Example"}).outline.subject,"Example");
    assert.equal(SkillEngine.runNativeSkill("literature-review",{researchQuestion:"Does exercise improve sleep?",terms:{population:["adults"],outcome:["sleep"]}}).search.researchQuestion,"Does exercise improve sleep?");
    const combined=runEvidenceResearch({
        mode:"combined",
        dossier:{subject:"Example"},
        literatureReview:{researchQuestion:"Does exercise improve sleep?",terms:{population:["adults"],outcome:["sleep"]}}
    });
    assert.equal(combined.mode,"combined");
    assert.equal(combined.dossier.outline.subject,"Example");
    assert.equal(combined.literatureReview.search.researchQuestion,"Does exercise improve sleep?");
    assert.throws(()=>runEvidenceResearch({mode:"unknown"}),/mode must be/u);
});
