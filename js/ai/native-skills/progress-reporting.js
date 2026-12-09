const TASK_STATES = new Set(["queued","in_progress","blocked","completed","failed","cancelled"]);
const STEP_STATES = new Set(["pending","in_progress","completed","blocked","failed"]);
const tasks = new Map();
const clean = value => String(value ?? "").trim();
const now = () => new Date().toISOString();
const clone = value => JSON.parse(JSON.stringify(value));

function requireText(value, field) {
    const result=clean(value);
    if(!result)throw new TypeError(field+" is required");
    if(result.length>2000)throw new RangeError(field+" exceeds 2000 characters");
    return result;
}
function taskView(task) {
    return clone({...task,steps:task.steps,blockers:task.blockers,verifications:task.verifications,events:task.events});
}
function event(task,type,details={}) {
    task.updatedAt=now();
    task.events.push({at:task.updatedAt,type,...details});
}
function recalculate(task) {
    const total=task.steps.length;
    const completed=task.steps.filter(s=>s.status==="completed").length;
    task.progressPercent=total?Math.round(completed/total*100):0;
    if(task.status!=="completed"&&task.status!=="failed"&&task.status!=="cancelled"&&task.status!=="blocked") {
        task.status=task.blockers.some(b=>!b.resolvedAt)?"blocked":task.status==="queued"?"queued":"in_progress";
    }
}

export function startTrackedTask({taskId,title,goal="",steps=[]}={}) {
    const id=requireText(taskId,"taskId");
    if(tasks.has(id))throw new Error("TASK_ALREADY_EXISTS");
    if(!Array.isArray(steps)||steps.length>200)throw new TypeError("steps must be an array of at most 200");
    const task={taskId:id,title:requireText(title,"title"),goal:clean(goal),status:"in_progress",progressPercent:0,
        createdAt:now(),updatedAt:now(),steps:steps.map((s,i)=>({stepId:clean(s.stepId)||"step-"+(i+1),title:requireText(s.title,"step title"),status:"pending",startedAt:null,completedAt:null,result:null})),
        blockers:[],verifications:[],events:[],reportPolicy:{completionRequiresAllSteps:true,completionRequiresVerification:true}};
    tasks.set(id,task);event(task,"task_started",{title:task.title,stepCount:task.steps.length});recalculate(task);
    return taskView(task);
}

export function updateTrackedStep({taskId,stepId,status,result=null}={}) {
    const task=tasks.get(clean(taskId));if(!task)throw new Error("TASK_NOT_FOUND");
    if(!STEP_STATES.has(status))throw new TypeError("invalid step status");
    const step=task.steps.find(s=>s.stepId===clean(stepId));if(!step)throw new Error("STEP_NOT_FOUND");
    if(["completed","failed"].includes(step.status)&&step.status!==status)throw new Error("TERMINAL_STEP_REQUIRES_EXPLICIT_REOPEN");
    step.status=status;
    if(status==="in_progress"&&!step.startedAt)step.startedAt=now();
    if(status==="completed")step.completedAt=now();
    if(result!==null)step.result=clean(result).slice(0,4000);
    event(task,"step_"+status,{stepId:step.stepId,title:step.title,result:step.result});
    recalculate(task);return taskView(task);
}

export function recordTaskBlocker({taskId,description,severity="medium",owner=null}={}) {
    const task=tasks.get(clean(taskId));if(!task)throw new Error("TASK_NOT_FOUND");
    if(!["low","medium","high","critical"].includes(severity))throw new TypeError("invalid blocker severity");
    const blocker={blockerId:"blocker-"+(task.blockers.length+1),description:requireText(description,"description"),severity,owner:clean(owner)||null,createdAt:now(),resolvedAt:null};
    task.blockers.push(blocker);task.status="blocked";event(task,"blocker_recorded",blocker);return taskView(task);
}

export function resolveTaskBlocker({taskId,blockerId,resolution}={}) {
    const task=tasks.get(clean(taskId));if(!task)throw new Error("TASK_NOT_FOUND");
    const blocker=task.blockers.find(b=>b.blockerId===clean(blockerId));if(!blocker)throw new Error("BLOCKER_NOT_FOUND");
    if(blocker.resolvedAt)throw new Error("BLOCKER_ALREADY_RESOLVED");
    blocker.resolution=requireText(resolution,"resolution");blocker.resolvedAt=now();
    event(task,"blocker_resolved",{blockerId:blocker.blockerId,resolution:blocker.resolution});recalculate(task);return taskView(task);
}

export function verifyTrackedTask({taskId,check,passed,evidence,source=null}={}) {
    const task=tasks.get(clean(taskId));if(!task)throw new Error("TASK_NOT_FOUND");
    if(typeof passed!=="boolean")throw new TypeError("passed must be boolean");
    const item={verificationId:"verification-"+(task.verifications.length+1),check:requireText(check,"check"),
        passed,evidence:requireText(evidence,"evidence"),source:clean(source)||null,verifiedAt:now()};
    task.verifications.push(item);event(task,"verification_recorded",item);return taskView(task);
}

export function finishTrackedTask({taskId,status="completed",summary=""}={}) {
    const task=tasks.get(clean(taskId));if(!task)throw new Error("TASK_NOT_FOUND");
    if(!["completed","failed","cancelled"].includes(status))throw new TypeError("terminal status required");
    if(status==="completed") {
        const pending=task.steps.filter(s=>s.status!=="completed");
        if(pending.length) return {ok:false,code:"STEPS_REMAIN",pendingSteps:pending.map(s=>s.stepId),task:taskView(task)};
        if(task.blockers.some(b=>!b.resolvedAt))return {ok:false,code:"UNRESOLVED_BLOCKERS",task:taskView(task)};
        if(!task.verifications.some(v=>v.passed))return {ok:false,code:"VERIFICATION_REQUIRED",task:taskView(task)};
    }
    task.status=status;task.summary=clean(summary);task.finishedAt=now();
    if(status==="completed")task.progressPercent=100;
    event(task,"task_"+status,{summary:task.summary});return {ok:true,task:taskView(task)};
}

export function getTrackedTask({taskId}={}) {
    const task=tasks.get(clean(taskId));return task?{ok:true,task:taskView(task)}:{ok:false,code:"TASK_NOT_FOUND"};
}

export function buildProgressReport({taskIds=null,includeEvents=false}={}) {
    if(taskIds!==null&&(!Array.isArray(taskIds)||taskIds.length>500))throw new TypeError("taskIds must be null or an array of at most 500");
    const selected=taskIds===null?[...tasks.values()]:taskIds.map(id=>tasks.get(clean(id))).filter(Boolean);
    const reports=selected.map(task=>{
        const unresolved=task.blockers.filter(b=>!b.resolvedAt);
        const lastEvent=task.events.at(-1)||null;
        return {taskId:task.taskId,title:task.title,status:task.status,progressPercent:task.progressPercent,
            completedSteps:task.steps.filter(s=>s.status==="completed").length,totalSteps:task.steps.length,
            currentSteps:task.steps.filter(s=>["in_progress","blocked"].includes(s.status)).map(s=>s.title),
            remainingSteps:task.steps.filter(s=>s.status==="pending").map(s=>s.title),
            blockers:unresolved,verificationCount:task.verifications.length,
            passedVerificationCount:task.verifications.filter(v=>v.passed).length,
            lastUpdatedAt:task.updatedAt,lastEvent,summary:task.summary||null,
            ...(includeEvents?{events:task.events}: {})};
    });
    const counts=Object.fromEntries([...TASK_STATES].map(s=>[s,reports.filter(t=>t.status===s).length]));
    return {ok:true,generatedAt:now(),totalTasks:reports.length,counts,
        completedTasks:counts.completed,blockedTasks:counts.blocked,activeTasks:counts.in_progress,
        reports,integrity:{completionRequiresVerifiedEvidence:true,source:"in-memory task event ledger",
            persistence:"session memory only; data is lost on page reload unless caller exports and stores it"},
        limitations:["Chỉ báo cáo tác vụ đã được ghi vào tracker; không tự quan sát tiến trình ngoài hệ thống.",
            "Tỷ lệ hoàn thành dựa trên các bước được khai báo, không phải ước lượng chủ quan.",
            "Không được xem một log do người dùng nhập là bằng chứng kiểm thử nếu không có nguồn kiểm chứng."]};
}

export function clearTrackedTask({taskId}={}) {
    const id=clean(taskId);if(!tasks.has(id))return {ok:false,code:"TASK_NOT_FOUND"};
    tasks.delete(id);return {ok:true,taskId:id};
}

export function runProgressReporting(input={}) {
    const action=clean(input.action);
    const actions={start:startTrackedTask,updateStep:updateTrackedStep,addBlocker:recordTaskBlocker,
        resolveBlocker:resolveTaskBlocker,verify:verifyTrackedTask,finish:finishTrackedTask,
        get:getTrackedTask,report:buildProgressReport,clear:clearTrackedTask};
    if(!actions[action])return {ok:false,code:"UNKNOWN_REPORTING_ACTION",availableActions:Object.keys(actions)};
    return actions[action](input);
}
