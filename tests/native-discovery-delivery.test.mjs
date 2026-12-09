import test from "node:test";
import assert from "node:assert/strict";
import { rankProductIdeas, synthesizeInterviewEvidence, structurePostMortem, generateReleaseNotes, auditTestScenarios } from "../js/ai/native-skills/workflow-toolkit.js";
import { MocAI } from "../js/ai/moc-master.js";

test("product idea ranking returns scored top ideas and exposes missing dimensions",()=>{
 const r=rankProductIdeas({ideas:[{title:"A",impact:5,alignment:5,feasibility:4,speed:3,differentiation:4},{title:"B",impact:5}]});
 assert.equal(r.topFive[0].title,"A");assert.equal(r.ideas[1].score,null);
});
test("interview synthesis requires distinct participants and sufficient snippets",()=>{
 const r=synthesizeInterviewEvidence({snippets:[
  {theme:"search",participantId:"p1",quote:"q1"},{theme:"search",participantId:"p1",quote:"q2"},{theme:"search",participantId:"p2",quote:"q3"}
 ]});
 assert.equal(r.themes[0].confidence,"supported-theme");
 assert.equal(r.followUpThemes.length,0);
});
test("postmortem sorts timeline and validates owned action items",()=>{
 const r=structurePostMortem({incident:"incident",timeline:[{at:"2026-01-02",event:"b"},{at:"2026-01-01",event:"a"}],actions:[{owner:"A",action:"Fix",acceptanceCriteria:"Test passes",dueDate:"2026-01-03"}]});
 assert.equal(r.timeline[0].event,"a");assert.equal(r.actionItemsComplete,true);
});
test("release notes keep breaking changes first and flag missing user action",()=>{
 const r=generateReleaseNotes({changes:[{title:"New feature",type:"feature"},{title:"API removed",breaking:true}],audience:"developer"});
 assert.equal(r.groups.breaking.length,1);assert.equal(r.findings.length,1);
});
test("test scenario audit reports missing categories and P0",()=>{
 const r=auditTestScenarios({scenarios:[{id:"s1",category:"happy"}]});
 assert.ok(r.gaps.includes("security"));assert.ok(r.findings.some(x=>x.code==="P0_MISSING"));
});
test("Mộc exposes the five additional workflows through its native API",()=>{
 for(const id of ["product-idea-ranking","interview-evidence-synthesis","blameless-postmortem","release-notes","test-scenario-audit"]) assert.equal(MocAI.getNativeSkillInfo(id).owner,"MocAI");
 assert.equal(MocAI.runNativeSkill("test-scenario-audit",{scenarios:[]}).ok,true);
});
