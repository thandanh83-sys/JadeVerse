import test from "node:test";
import assert from "node:assert/strict";
import { generateProjectStatusUpdate, auditIssueTriage, summarizeMeeting } from "../js/ai/native-skills/workflow-toolkit.js";
import { SkillEngine } from "../js/ai/skills-engine.js";
import { MocAI } from "../js/ai/moc-master.js";

test("project status update requires explicit RYG and reports missing evidence instead of inventing it",()=>{
    assert.throws(()=>generateProjectStatusUpdate({project:"Văn Hiến"}));
    const result=generateProjectStatusUpdate({project:"Văn Hiến",period:"Batch 3",author:"Mộc",status:"yellow",rationale:"One blocker remains",
        highlights:[{text:"Released tested feature",metricValue:1},{text:"Reduced queue",metricValue:2},{text:"Improved test coverage",metricValue:3}],blockers:[{text:"CI is blocked",blockedBy:"workflow"}],
        risks:[{text:"Regression risk",owner:"Mộc",mitigation:"Add test",dueDate:"2026-12-10"}],
        asks:[{text:"Approve test window",fromWhom:"Maintainer",byWhen:"2026-12-10",consequence:"Delay"}],next:[{text:"Run regression"}]});
    assert.equal(result.status,"YELLOW");
    assert.equal(result.readyToShare,true);
    assert.match(result.markdown,/What's Next/u);
    assert.equal(generateProjectStatusUpdate({status:"green",blockers:[{text:"blocked"}]}).findings[0].code,"PROJECT_MISSING");
    assert.ok(generateProjectStatusUpdate({project:"x",status:"green",blockers:[{text:"blocked"}]}).findings.some(x=>x.code==="WATERMELON_STATUS"));
    assert.ok(result.findings.every(x=>x.code!=="TOO_FEW_MEASURED_HIGHLIGHTS"));
});

test("issue triage rejects illegal transitions and unreproduced bugs before acceptance",()=>{
    const result=auditIssueTriage({issues:[
        {id:"BUG-1",type:"bug",state:"accepted",transitions:[{to:"new",at:"2026-12-01"},{to:"accepted",at:"2026-12-02"}]},
        {id:"BUG-2",type:"bug",state:"ready-for-agent",reproduced:true,brief:{behavior:"Wrong output",acceptanceCriteria:"Exact expected output",verificationCommand:"npm test",outOfScope:"No refactor"},
            transitions:[{to:"new",at:"2026-12-01"},{to:"needs-info",at:"2026-12-02"},{to:"reproduced",at:"2026-12-03"},{to:"accepted",at:"2026-12-04"},{to:"ready-for-agent",at:"2026-12-05"}]}
    ]});
    assert.ok(result.findings.some(x=>x.code==="ILLEGAL_STATE_TRANSITION"));
    assert.ok(result.findings.some(x=>x.code==="BUG_NOT_REPRODUCED"));
    assert.equal(result.rows[1].findings.length,0);
});

test("issue triage flags incomplete handoff briefs and malformed input",()=>{
    const result=auditIssueTriage({issues:[{id:"I-1",state:"ready-for-agent",brief:{behavior:"Only"}}]});
    assert.ok(result.findings.some(x=>x.code==="HANDOFF_BRIEF_INCOMPLETE"));
    assert.throws(()=>auditIssueTriage({issues:[{id:"bad"}]}));
});

test("meeting summary preserves unknown owners and dates as explicit gaps",()=>{
    const result=summarizeMeeting({title:"Planning",date:"2026-12-09",decisions:[{decision:"Keep scope",decider:"Team lead",rationale:"Timebox"}],
        actions:[{action:"Update tests",owner:"Mộc",dueDate:"2026-12-10"}],openQuestions:[{question:"Who reviews?",owner:""}]});
    assert.equal(result.decisions[0].number,1);
    assert.equal(result.actions[0].owner,"Mộc");
    assert.equal(result.openQuestions[0].owner,"[owner?]");
    assert.ok(result.findings.some(x=>x.code==="OPEN_QUESTION_OWNER_MISSING"));
    assert.equal(result.reviewRequired,true);
});

test("three project operations skills are registered and callable from Mộc",()=>{
    for(const id of ["project-status-update","issue-triage-audit","meeting-summary"])
        assert.equal(SkillEngine.getNativeSkillInfo(id).owner,"MocAI");
    assert.equal(MocAI.runNativeSkill("meeting-summary",{title:"Sync"}).ok,true);
});
