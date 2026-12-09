import test from "node:test";
import assert from "node:assert/strict";
import { MocAI } from "../js/ai/moc-master.js";

const call=(action,input={})=>MocAI.runNativeSkill("progress-reporting",{action,...input});

test("progress tracker records task start and explicit step completion",()=>{
 const id="report-test-"+Date.now();
 const started=call("start",{taskId:id,title:"Port reporting skill",steps:[{title:"Implement tracker"},{title:"Add tests"}]});
 assert.equal(started.status,"in_progress");assert.equal(started.progressPercent,0);
 const stepId=started.steps[0].stepId;
 const updated=call("updateStep",{taskId:id,stepId,status:"completed",result:"Module committed"});
 assert.equal(updated.progressPercent,50);
 assert.equal(updated.steps[0].status,"completed");
});

test("task cannot be reported complete without steps and verification",()=>{
 const id="report-finish-"+Date.now();
 const started=call("start",{taskId:id,title:"Validate feature",steps:[{title:"Run test"}]});
 assert.equal(call("finish",{taskId:id}).code,"STEPS_REMAIN");
 call("updateStep",{taskId:id,stepId:started.steps[0].stepId,status:"completed"});
 assert.equal(call("finish",{taskId:id}).code,"VERIFICATION_REQUIRED");
 call("verify",{taskId:id,check:"CI",passed:true,evidence:"Workflow run completed successfully",source:"GitHub Actions"});
 assert.equal(call("finish",{taskId:id}).ok,true);
});

test("blockers are visible and must be resolved before completion",()=>{
 const id="report-block-"+Date.now();
 const started=call("start",{taskId:id,title:"Blocked task",steps:[{title:"Resolve issue"}]});
 const blocker=call("addBlocker",{taskId:id,description:"Dependency unavailable",severity:"high"});
 assert.equal(blocker.status,"blocked");
 call("updateStep",{taskId:id,stepId:started.steps[0].stepId,status:"completed"});
 call("verify",{taskId:id,check:"Regression",passed:true,evidence:"Test result attached"});
 assert.equal(call("finish",{taskId:id}).code,"UNRESOLVED_BLOCKERS");
 call("resolveBlocker",{taskId:id,blockerId:blocker.blockers[0].blockerId,resolution:"Dependency restored"});
 assert.equal(call("finish",{taskId:id}).ok,true);
});

test("progress report summarizes active, blocked, completed tasks and evidence",()=>{
 const id="report-summary-"+Date.now();
 call("start",{taskId:id,title:"Summarize status",steps:[{title:"Collect facts"}]});
 const report=call("report",{includeEvents:true});
 const item=report.reports.find(x=>x.taskId===id);
 assert.equal(item.status,"in_progress");assert.equal(item.progressPercent,0);
 assert.ok(item.events.length>=1);
 assert.equal(report.integrity.persistence,"session memory only; data is lost on page reload unless caller exports and stores it");
});

test("tracker rejects invalid transitions and unknown task IDs",()=>{
 assert.throws(()=>call("updateStep",{taskId:"missing",stepId:"x",status:"completed"}),/TASK_NOT_FOUND/u);
 assert.equal(call("unknown").code,"UNKNOWN_REPORTING_ACTION");
});
