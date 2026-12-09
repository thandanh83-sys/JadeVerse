const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const text = value => typeof value === "string" ? value.trim() : "";
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function mapAssumptions({ assumptions = [], categories = ["value","usability","viability","feasibility","ethics","gtm","strategy","team"] } = {}) {
    if (!Array.isArray(assumptions) || assumptions.length > 500) throw new TypeError("assumptions must be an array of at most 500 items");
    const validConfidence = { high: 0.8, medium: 0.5, low: 0.2 };
    const allowed = new Set(categories);
    const results = assumptions.map((item, index) => {
        if (!record(item) || !text(item.description) || !allowed.has(item.category)
            || !Object.hasOwn(validConfidence, item.confidence)
            || !Number.isFinite(item.impact) || item.impact < 1 || item.impact > 10) {
            throw new TypeError("invalid assumption at index " + index);
        }
        const confidence = validConfidence[item.confidence];
        const risk = Number((item.impact * (1 - confidence)).toFixed(2));
        const findings = [];
        if (item.confidence === "high" && !text(item.evidence)) findings.push("high-confidence-without-evidence");
        if (item.impact >= 7 && confidence <= 0.5) findings.push("high-impact-low-confidence");
        const quadrant = item.impact >= 7 && confidence <= 0.5 ? "test-now"
            : item.impact >= 7 ? "proceed"
            : confidence <= 0.5 ? "investigate" : "defer";
        return { id: text(item.id) || "assumption-" + (index + 1), description: text(item.description),
            category: item.category, impact: item.impact, confidence: item.confidence,
            riskScore: risk, quadrant, findings, evidence: text(item.evidence) || null };
    }).sort((a,b) => b.riskScore-a.riskScore);
    return { ok:true, capability:"planning-coordination", method:"impact × (1-confidence)", assumptions:results,
        testNowCount:results.filter(x=>x.quadrant==="test-now").length,
        highConfidenceWithoutEvidence:results.filter(x=>x.findings.includes("high-confidence-without-evidence")).length,
        limitation:"Điểm rủi ro là heuristic theo thang đầu vào, không phải xác suất thống kê." };
}

export function mapDependencies({ tasks = [], maxTasks = 500, workflowPattern = "auto" } = {}) {
    if (!Array.isArray(tasks) || tasks.length > maxTasks) throw new TypeError("tasks must be an array within maxTasks");
    const patterns=new Set(["auto","sequential","fan-out-fan-in","hierarchical","event-driven","consensus"]);
    if(!patterns.has(workflowPattern))throw new TypeError("unsupported workflowPattern");
    const byId = new Map();
    for (const task of tasks) {
        if (!record(task) || !text(task.id) || byId.has(task.id)) throw new TypeError("each task needs a unique id");
        const deps = task.dependsOn ?? [];
        if (!Array.isArray(deps) || deps.some(x=>typeof x!=="string")) throw new TypeError("dependsOn must be string[]");
        byId.set(task.id, { ...task, dependsOn:[...new Set(deps)] });
    }
    const missing = [], indegree = new Map(), next = new Map();
    for (const [id, task] of byId) {
        indegree.set(id, task.dependsOn.length);
        next.set(id, []);
    }
    for (const [id, task] of byId) {
        for (const dep of task.dependsOn) {
            if (!byId.has(dep)) missing.push({ task:id, dependency:dep });
            else next.get(dep).push(id);
        }
    }
    if (missing.length) return { ok:false, code:"MISSING_DEPENDENCY", missing };
    let ready = [...indegree].filter(([,n])=>n===0).map(([id])=>id).sort();
    const layers = [], order = [];
    while (ready.length) {
        const layer = ready; layers.push(layer); order.push(...layer);
        const upcoming = [];
        for (const id of layer) for (const child of next.get(id)) {
            indegree.set(child, indegree.get(child)-1);
            if (indegree.get(child)===0) upcoming.push(child);
        }
        ready = upcoming.sort();
    }
    const cyclic = [...byId.keys()].filter(id=>indegree.get(id)>0);
    const inferredPattern=workflowPattern==="auto"
        ?(layers.length<=1?"parallel-independent":layers.some(layer=>layer.length>1)?"fan-out-fan-in":"sequential")
        :workflowPattern;
    const reliability=tasks.map(task=>({id:task.id,retryLimit:Number.isInteger(task.retryLimit)?Math.max(0,Math.min(10,task.retryLimit)):0,
        timeoutMs:Number.isFinite(task.timeoutMs)&&task.timeoutMs>0?task.timeoutMs:null,
        idempotent:task.idempotent===true,fallback:text(task.fallback)||null}));
    const reliabilityFindings=reliability.filter(item=>item.retryLimit>0&&!item.idempotent).map(item=>({task:item.id,code:"RETRY_NOT_SAFE_WITHOUT_IDEMPOTENCY"}));
    for(const item of reliability)if(item.retryLimit>0&&!item.timeoutMs)reliabilityFindings.push({task:item.id,code:"RETRY_WITHOUT_TIMEOUT"});
    return { ok:cyclic.length===0, code:cyclic.length?"DEPENDENCY_CYCLE":null, order, layers, cyclic,
        taskCount:tasks.length, criticalPathApproximation:layers.length,
        workflowDesign:{orchestrator:"MocAI",pattern:inferredPattern,steps:reliability,
            retryPolicy:"bounded-per-step",findings:reliabilityFindings,
            guardrails:["Mộc remains the only orchestrator.","Dependencies must form an acyclic graph.","Retries require an idempotent step and timeout.","A failed step must be reported, not silently treated as completed."]},
        limitation:"Độ dài lớp topo là xấp xỉ số bước; không tính duration, resource contention hoặc lịch thực tế. Workflow design chỉ là blueprint, không khởi chạy worker/agent." };
}

const CONVENTIONAL = /^(?<type>[a-z][a-z0-9-]*)(?:\((?<scope>[^)]+)\))?(?<breaking>!)?: (?<description>.+)$/u;
export function generateChangelog({ commits = [], baseVersion = "0.0.0", scope = null } = {}) {
    if (!Array.isArray(commits) || commits.length > 5000) throw new TypeError("commits must be an array of at most 5000");
    const parsed=[], skipped=[];
    for (const raw of commits) {
        const subject = typeof raw === "string" ? raw.split(/\r?\n/u)[0].trim() : text(raw?.subject);
        const m=CONVENTIONAL.exec(subject);
        if(!m){skipped.push({subject,reason:"not-conventional-commit"});continue;}
        if(scope && m.groups.scope!==scope) continue;
        const body=typeof raw==="object"&&raw?String(raw.body||""):"";
        const breaking=Boolean(m.groups.breaking)||/BREAKING CHANGE:/u.test(body);
        parsed.push({type:m.groups.type,scope:m.groups.scope||null,description:m.groups.description,breaking,subject});
    }
    const [major,minor,patch]=baseVersion.split(".").map(Number);
    if(![major,minor,patch].every(Number.isInteger)||major<0||minor<0||patch<0) throw new TypeError("baseVersion must be MAJOR.MINOR.PATCH");
    const bump=parsed.some(x=>x.breaking)?"major":parsed.some(x=>x.type==="feat")?"minor":"patch";
    const version=bump==="major"?[major+1,0,0]:bump==="minor"?[major,minor+1,0]:[major,minor,patch+1];
    const groups={breaking:[],added:[],changed:[],fixed:[],other:[]};
    for(const c of parsed){
        const line="- "+(c.scope?"**"+c.scope+"**: ":"")+c.description;
        if(c.breaking)groups.breaking.push(line);
        else if(c.type==="feat")groups.added.push(line);
        else if(c.type==="fix")groups.fixed.push(line);
        else if(["refactor","perf","revert"].includes(c.type))groups.changed.push(line);
        else groups.other.push(line);
    }
    const sections=[["BREAKING CHANGES",groups.breaking],["Added",groups.added],["Changed",groups.changed],["Fixed",groups.fixed],["Other",groups.other]]
        .filter(([,items])=>items.length).map(([title,items])=>"### "+title+"\n"+items.join("\n"));
    return {ok:true,baseVersion,nextVersion:version.join("."),bump,parsed,skipped,markdown:"## ["+version.join(".")+"]\n\n"+sections.join("\n\n"),
        limitation:"SemVer heuristic dựa trên Conventional Commits được cung cấp; không kiểm tra git history hoặc breaking changes ẩn trong diff."};
}

export function validateBugDiagnosis({ symptom, reproduction, hypotheses = [], experiments = [], regressionTest } = {}) {
    const findings=[];
    if(!text(symptom))findings.push({severity:"error",code:"SYMPTOM_MISSING",fix:"Mô tả triệu chứng có thể quan sát và đo lại."});
    if(!text(reproduction))findings.push({severity:"error",code:"REPRODUCTION_MISSING",fix:"Cung cấp bước tái hiện và kết quả mong đợi/thực tế."});
    if(!Array.isArray(hypotheses)||hypotheses.length<2||hypotheses.length>20) findings.push({severity:"error",code:"HYPOTHESES_COUNT",fix:"Ghi 2–20 giả thuyết có thể bác bỏ."});
    else hypotheses.forEach((h,i)=>{
        if(!record(h)||!text(h.mechanism)||!text(h.prediction))findings.push({severity:"error",code:"HYPOTHESIS_NOT_FALSIFIABLE",index:i,fix:"Mỗi giả thuyết cần cơ chế và dự đoán có thể kiểm chứng."});
    });
    if(!Array.isArray(experiments)||experiments.length===0)findings.push({severity:"warning",code:"EXPERIMENTS_MISSING",fix:"Thực hiện thí nghiệm thay đổi một biến mỗi lần."});
    else experiments.forEach((e,i)=>{if(!record(e)||!text(e.variable)||!text(e.observation))findings.push({severity:"warning",code:"EXPERIMENT_INCOMPLETE",index:i,fix:"Ghi biến thay đổi và quan sát."});});
    if(!text(regressionTest))findings.push({severity:"warning",code:"REGRESSION_TEST_MISSING",fix:"Thêm kiểm thử tái hiện lỗi trước khi sửa và xác nhận sau khi sửa."});
    return {ok:true,capability:"engineering-quality",valid:!findings.some(x=>x.severity==="error"),findings,
        nextActions:findings.map(x=>x.fix),executionPerformed:false,
        limitation:"Kiểm tra tính đầy đủ của hồ sơ; không tự chạy mã, xác nhận nguyên nhân hoặc đọc môi trường thực thi."};
}

const STOP = new Set(["va","và","là","của","cho","với","một","những","các","để","the","a","an","and","or","to","of","for","in","on","is","are","how","what","please","help","i","need"]);
const terms = value => (String(value||"").toLocaleLowerCase("vi").match(/[\p{L}\p{N}][\p{L}\p{N}_-]*/gu)||[]).filter(x=>x.length>1&&!STOP.has(x));
export function routeSkillIntent({ query, catalog = [] } = {}) {
    if(!text(query))throw new TypeError("query is required");
    if(!Array.isArray(catalog)||catalog.length>1000)throw new TypeError("catalog must be an array of at most 1000 entries");
    const q=terms(query), qSet=new Set(q);
    const ranked=catalog.map(item=>{
        const name=terms(item.name||item.id), tags=terms((item.tags||[]).join(" ")), domain=terms(item.domain), description=terms(item.description);
        const score=(name.filter(x=>qSet.has(x)).length*5)+(tags.filter(x=>qSet.has(x)).length*3)
            +(domain.filter(x=>qSet.has(x)).length*2)+(description.filter(x=>qSet.has(x)).length);
        const phrase=String(item.name||item.id||"").toLocaleLowerCase("vi");
        const bonus=phrase&&String(query).toLocaleLowerCase("vi").includes(phrase)?10:0;
        return {id:item.id||item.name,score:score+bonus,matchedTerms:[...new Set([...name,...tags,...domain,...description].filter(x=>qSet.has(x)))],domain:item.domain||null};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||String(a.id).localeCompare(String(b.id))).slice(0,5);
    return {ok:true,query,candidates:ranked,strongMatch:Boolean(ranked[0]&&ranked[0].score>=6),
        method:"weighted lexical heuristic",limitation:"Không hiểu ngữ nghĩa như mô hình ngôn ngữ; điểm chỉ dùng định tuyến gợi ý, không tự kích hoạt hành động."};
}

export function evaluateAgentTranscript({ baseline = [], candidate = [], maxLatencyMs = Infinity, maxCost = Infinity } = {}) {
    if(!Array.isArray(baseline)||!Array.isArray(candidate))throw new TypeError("baseline and candidate must be arrays");
    const key=x=>String(x?.scenarioId||x?.scenario||"");
    const map=new Map(baseline.map(x=>[key(x),x]));
    const rows=candidate.map(item=>{
        const prior=map.get(key(item));
        const assertions=Array.isArray(item.assertions)?item.assertions:[];
        const passed=assertions.filter(x=>x?.passed===true).length;
        return {scenario:key(item),baselinePresent:Boolean(prior),passed,total:assertions.length,
            passRate:assertions.length?passed/assertions.length:0,
            latencyWithinBudget:Number.isFinite(item.latencyMs)?item.latencyMs<=maxLatencyMs:null,
            costWithinBudget:Number.isFinite(item.cost)?item.cost<=maxCost:null,
            regression:prior?prior.status==="pass"&&item.status!=="pass":false};
    });
    return {ok:true,scenarios:rows,scenarioCount:rows.length,
        regressionCount:rows.filter(x=>x.regression).length,
        budgetFailures:rows.filter(x=>x.latencyWithinBudget===false||x.costWithinBudget===false).length,
        limitation:"Chấm transcript và assertion đã ghi; không gọi model hoặc xác minh nội dung hội thoại."};
}

export function rankProductIdeas({ ideas = [] } = {}) {
    if(!Array.isArray(ideas)||ideas.length>500)throw new TypeError("ideas must be an array of at most 500 items");
    const result=ideas.map((idea,index)=>{
        if(!record(idea)||!text(idea.title))throw new TypeError("each idea requires a title");
        const dims=["impact","alignment","feasibility","speed","differentiation"];
        const missing=dims.filter(k=>!Number.isFinite(idea[k])||idea[k]<1||idea[k]>5);
        const score=missing.length?null:Number((dims.reduce((sum,k)=>sum+idea[k],0)/dims.length).toFixed(2));
        return {id:idea.id||"idea-"+(index+1),title:text(idea.title),perspective:idea.perspective||"unspecified",score,missingDimensions:missing,
            opportunity:text(idea.opportunity)||null,riskiestAssumption:text(idea.riskiestAssumption)||null};
    }).sort((a,b)=>(b.score??-1)-(a.score??-1));
    return {ok:true,ideas:result,topFive:result.filter(x=>x.score!==null).slice(0,5),
        limitation:"Điểm là trung bình trọng số bằng nhau theo thang 1–5; không đại diện cho dữ liệu thị trường."};
}

export function synthesizeInterviewEvidence({ snippets = [], minSnippets = 3, minParticipants = 2 } = {}) {
    if(!Array.isArray(snippets)||snippets.length>5000)throw new TypeError("snippets must be an array of at most 5000");
    const themes=new Map(), missing=[];
    snippets.forEach((s,index)=>{
        if(!record(s)||!text(s.theme)||!text(s.participantId)||!text(s.quote)){missing.push(index);return;}
        const key=text(s.theme).toLocaleLowerCase("vi");
        if(!themes.has(key))themes.set(key,{theme:text(s.theme),snippets:[],participants:new Set()});
        const item=themes.get(key);item.snippets.push({participantId:s.participantId,quote:s.quote,sourceId:s.sourceId||null});item.participants.add(s.participantId);
    });
    const results=[...themes.values()].map(t=>({theme:t.theme,snippetCount:t.snippets.length,participantCount:t.participants.size,
        evidence:t.snippets,confidence:t.snippets.length>=minSnippets&&t.participants.size>=minParticipants?"supported-theme":"weak-evidence",
        evidenceGap:t.snippets.length<minSnippets||t.participants.size<minParticipants})).sort((a,b)=>b.snippetCount-a.snippetCount);
    return {ok:true,themes:results,followUpThemes:results.filter(x=>x.evidenceGap).map(x=>x.theme),
        rejectedSnippetIndexes:missing,limitation:"Chỉ nhóm theo nhãn theme do người cung cấp; không tự suy luận chủ đề hoặc đại diện hóa người tham gia."};
}

export function structurePostMortem({ incident, timeline = [], contributingFactors = [], actions = [] } = {}) {
    if(!text(incident))throw new TypeError("incident is required");
    const sorted=[...timeline].map((item,index)=>{
        if(!record(item)||!text(item.at)||!text(item.event))throw new TypeError("timeline items need at and event");
        const time=Date.parse(item.at);return {...item,_time:Number.isFinite(time)?time:null,_index:index};
    }).sort((a,b)=>(a._time??Infinity)-(b._time??Infinity)||a._index-b._index).map(({_time,_index,...item})=>item);
    const actionChecks=actions.map((a,index)=>({index,valid:record(a)&&text(a.owner)&&text(a.action)&&text(a.acceptanceCriteria)&&text(a.dueDate),
        missing:!record(a)?["action"]:["owner","action","acceptanceCriteria","dueDate"].filter(k=>!text(a[k]))}));
    return {ok:true,incident:text(incident),timeline:sorted,contributingFactors:contributingFactors.filter(text),
        actions:actionChecks,actionItemsComplete:actionChecks.every(x=>x.valid),
        principle:"blameless-system-learning",limitation:"Sắp xếp và kiểm tra cấu trúc dữ liệu; không xác minh timeline hoặc nguyên nhân sự cố."};
}

export function generateReleaseNotes({ changes = [], audience = "consumer" } = {}) {
    const allowed=new Set(["consumer","enterprise","developer","internal"]);
    if(!allowed.has(audience))throw new TypeError("unsupported audience");
    if(!Array.isArray(changes)||changes.length>1000)throw new TypeError("changes must be an array of at most 1000 items");
    const groups={breaking:[],deprecated:[],features:[],improvements:[],fixes:[]};
    for(const item of changes){
        if(!record(item)||!text(item.title))throw new TypeError("each change requires title");
        const type=item.breaking?"breaking":item.deprecated?"deprecated":
            ["feature","improvement","fix"].includes(item.type)?({feature:"features",improvement:"improvements",fix:"fixes"}[item.type]):"improvements";
        groups[type].push({title:text(item.title),userBenefit:text(item.userBenefit)||null,requiredAction:text(item.requiredAction)||null});
    }
    const findings=[];
    for(const item of groups.breaking)if(!item.requiredAction)findings.push({title:item.title,issue:"breaking-change-missing-required-action"});
    return {ok:true,audience,groups,findings,limitation:"Không tự suy diễn lợi ích người dùng; mục thiếu userBenefit được giữ nguyên trạng thái thiếu."};
}

export function auditTestScenarios({ scenarios = [], requiredCategories = ["happy","edge","error","empty","accessibility","security"] } = {}) {
    if(!Array.isArray(scenarios)||scenarios.length>5000)throw new TypeError("scenarios must be an array of at most 5000");
    const counts=Object.fromEntries(requiredCategories.map(x=>[x,0]));
    const findings=[];
    scenarios.forEach((s,index)=>{
        if(!record(s)||!text(s.id)||!requiredCategories.includes(s.category)){
            findings.push({index,code:"INVALID_SCENARIO",severity:"error"});return;
        }
        counts[s.category]++;
    });
    const gaps=requiredCategories.filter(category=>counts[category]===0);
    for(const category of gaps)findings.push({category,code:"COVERAGE_GAP",severity:"warning"});
    if(!scenarios.some(s=>s?.priority==="P0"))findings.push({code:"P0_MISSING",severity:"warning"});
    return {ok:true,scenarioCount:scenarios.length,counts,gaps,findings,coverageComplete:gaps.length===0&&findings.every(x=>x.severity!=="error"),
        limitation:"Coverage audit checks declared categories only; it cannot prove scenario quality or completeness against an unseen specification."};
}



export function generateProjectStatusUpdate({project,period,author,status,rationale,highlights=[],blockers=[],risks=[],asks=[],next=[]}={}) {
    const allowed=new Set(["green","yellow","red"]);
    if(!allowed.has(status))throw new TypeError("status must be explicitly green, yellow, or red");
    const sections={highlights,blockers,risks,asks,next};
    for(const [name,items] of Object.entries(sections)){
        if(!Array.isArray(items)||items.length>200)throw new TypeError(name+" must be an array of at most 200 items");
        if(items.some(x=>!record(x)||!text(x.text||x.title||x.description)))throw new TypeError("invalid "+name+" item");
    }
    const findings=[];
    if(!text(project))findings.push({code:"PROJECT_MISSING",section:"header"});
    if(!text(period))findings.push({code:"PERIOD_MISSING",section:"header"});
    if(!text(author))findings.push({code:"AUTHOR_MISSING",section:"header"});
    if(!text(rationale))findings.push({code:"STATUS_RATIONALE_MISSING",section:"header"});
    if(status==="green"&&blockers.length)findings.push({code:"WATERMELON_STATUS",detail:"Green status conflicts with unresolved blockers."});
    if(status==="red"&&!asks.length)findings.push({code:"RED_WITHOUT_ASK",detail:"Red status should state the decision or help needed."});
    if(!next.length)findings.push({code:"NEXT_EMPTY",section:"next"});
    highlights.forEach((h,i)=>{
        const t=text(h.text||h.title||h.description);
        if(/^(started|held|discussed|worked on|began)\b/i.test(t))findings.push({code:"ACTIVITY_NOT_OUTCOME",index:i,text:t});
        if(!Number.isFinite(h.metricValue)&&!text(h.metric))findings.push({code:"HIGHLIGHT_WITHOUT_MEASURE",index:i});
    });
    const measuredHighlights=highlights.filter(h=>Number.isFinite(h.metricValue)||text(h.metric)).length;
    if(measuredHighlights<3)findings.push({code:"TOO_FEW_MEASURED_HIGHLIGHTS",measured:measuredHighlights,required:3});
    blockers.forEach((b,i)=>{if(!text(b.blockedBy||b.need))findings.push({code:"BLOCKER_MISSING_DEPENDENCY",index:i});});
    risks.forEach((r,i)=>{if(!text(r.owner)||!text(r.mitigation)||!text(r.dueDate))findings.push({code:"RISK_INCOMPLETE",index:i});});
    asks.forEach((a,i)=>{if(!text(a.fromWhom)||!text(a.byWhen)||!text(a.consequence))findings.push({code:"ASK_INCOMPLETE",index:i});});
    const cleanItems=items=>items.map(x=>({...x,text:text(x.text||x.title||x.description)}));
    const payload={project:text(project)||null,period:text(period)||null,author:text(author)||null,status,rationale:text(rationale)||null,
        highlights:cleanItems(highlights),blockers:cleanItems(blockers),risks:cleanItems(risks),asks:cleanItems(asks),next:cleanItems(next)};
    const markdown=["# "+(payload.project||"Project status")+" — "+(payload.period||"Period not provided"),
        "**Status:** "+status.toUpperCase()+" — "+(payload.rationale||"Rationale not provided"),
        "**Author:** "+(payload.author||"Not provided"),
        ...[["Highlights",payload.highlights],["Blockers",payload.blockers],["Risks",payload.risks],["Asks",payload.asks],["What's Next",payload.next]].flatMap(([heading,items])=>["## "+heading,...(items.length?items.map(x=>"- "+x.text):["- None recorded"])])].join("\n");
    return {ok:true,status:status.toUpperCase(),update:payload,markdown,findings,readyToShare:findings.length===0,
        limitation:"Không tự tính trạng thái R/Y/G, không lấy dữ liệu Jira/Linear và không xác minh số liệu; trạng thái cùng dữ kiện phải do người dùng cung cấp."};
}

export function auditIssueTriage({issues=[],asOf=null,staleAfterDays=21}={}) {
    if(!Array.isArray(issues)||issues.length>5000)throw new TypeError("issues must be an array of at most 5000");
    const states=new Set(["new","needs-info","reproduced","accepted","duplicate","out-of-scope","ready-for-agent","ready-for-human","resolved","stale-closed"]);
    const transitions={new:["needs-info","reproduced","duplicate","out-of-scope"],"needs-info":["new","reproduced","stale-closed","duplicate","out-of-scope"],
        reproduced:["accepted","duplicate","out-of-scope"],accepted:["ready-for-agent","ready-for-human","resolved"],
        "ready-for-agent":["ready-for-human","resolved"],"ready-for-human":["resolved"],duplicate:[], "out-of-scope":[],
        resolved:[],"stale-closed":[]};
    const reference=asOf?Date.parse(asOf+"T00:00:00Z"):null;
    if(asOf&&!Number.isFinite(reference))throw new TypeError("asOf must be YYYY-MM-DD");
    if(!Number.isFinite(staleAfterDays)||staleAfterDays<1||staleAfterDays>365)throw new TypeError("staleAfterDays must be 1..365");
    const findings=[],rows=issues.map((issue,index)=>{
        if(!record(issue)||!text(issue.id)||!states.has(issue.state))throw new TypeError("each issue requires id and a supported state");
        const local=[];
        const history=Array.isArray(issue.transitions)?issue.transitions:[];
        let previous=null;
        for(const tr of history){
            if(!record(tr)||!states.has(tr.to)||!text(tr.at)){local.push({code:"INVALID_TRANSITION_RECORD"});continue;}
            if(previous&&!transitions[previous]?.includes(tr.to))local.push({code:"ILLEGAL_STATE_TRANSITION",from:previous,to:tr.to});
            previous=tr.to;
        }
        if(issue.type==="bug"&&["accepted","ready-for-agent","ready-for-human","resolved"].includes(issue.state)
            &&!history.some(x=>x?.to==="reproduced")&&!issue.reproduced)local.push({code:"BUG_NOT_REPRODUCED"});
        if(issue.state==="ready-for-agent"||issue.state==="ready-for-human"){
            const brief=issue.brief;
            if(!record(brief)||!text(brief.behavior)||!text(brief.acceptanceCriteria)||!text(brief.verificationCommand))
                local.push({code:"HANDOFF_BRIEF_INCOMPLETE"});
            if(issue.state==="ready-for-agent"&&!text(brief?.outOfScope))local.push({code:"HANDOFF_OUT_OF_SCOPE_MISSING"});
        }
        if(issue.state==="duplicate"&&!text(issue.duplicateOf))local.push({code:"DUPLICATE_TARGET_MISSING"});
        if(issue.state==="out-of-scope"&&!text(issue.rejectionReason))local.push({code:"OUT_OF_SCOPE_REASON_MISSING"});
        if(issue.state==="needs-info"&&reference!==null){
            const last=history.length?Date.parse(history.at(-1).at+"T00:00:00Z"):NaN;
            if(Number.isFinite(last)&&(reference-last)/86400000>staleAfterDays)local.push({code:"STALE_NEEDS_INFO"});
        }
        findings.push(...local.map(f=>({issueId:issue.id,...f})));
        return {id:issue.id,state:issue.state,findings:local};
    });
    return {ok:true,issueCount:rows.length,queue:Object.fromEntries([...states].map(s=>[s,rows.filter(x=>x.state===s).length])),
        findings,rows,valid:!findings.some(x=>["ILLEGAL_STATE_TRANSITION","BUG_NOT_REPRODUCED","HANDOFF_BRIEF_INCOMPLETE","HANDOFF_OUT_OF_SCOPE_MISSING","INVALID_TRANSITION_RECORD"].includes(x.code)),
        limitation:"Chỉ kiểm tra export được cung cấp; không truy cập tracker, không tự thay đổi trạng thái và không xác minh việc tái hiện lỗi."};
}

export function summarizeMeeting({title,date,meetingType,attendees=[],discussion=[],decisions=[],actions=[],openQuestions=[]}={}) {
    if(!text(title))throw new TypeError("meeting title is required");
    for(const [name,items,max] of [["attendees",attendees,500],["discussion",discussion,1000],["decisions",decisions,500],["actions",actions,1000],["openQuestions",openQuestions,500]]){
        if(!Array.isArray(items)||items.length>max)throw new TypeError(name+" must be a bounded array");
    }
    const findings=[];
    const decisionRows=decisions.map((d,i)=>{
        if(!record(d)||!text(d.decision))throw new TypeError("each decision requires decision text");
        const missing=["decider","rationale"].filter(k=>!text(d[k]));
        if(missing.length)findings.push({code:"DECISION_DETAILS_MISSING",index:i,missing});
        return {number:i+1,decision:text(d.decision),decider:text(d.decider)||"[owner?]",rationale:text(d.rationale)||"[rationale?]",impact:d.impact||"unspecified",rollback:text(d.rollback)||null};
    });
    const actionRows=actions.map((a,i)=>{
        if(!record(a)||!text(a.action))throw new TypeError("each action requires action text");
        const due= text(a.dueDate),validDate=!!due&&Number.isFinite(Date.parse(due));
        const missing=[...(!text(a.owner)?["owner"]:[]),...(!validDate?["dueDate"]:[])];
        if(missing.length)findings.push({code:"ACTION_ITEM_INCOMPLETE",index:i,missing});
        return {action:text(a.action),owner:text(a.owner)||"[owner?]",dueDate:validDate?due:"[date?]",deliverable:text(a.deliverable)||null,status:text(a.status)||"open"};
    });
    const questions=openQuestions.map((q,i)=>{const item=typeof q==="string"?{question:q}:q;if(!record(item)||!text(item.question))throw new TypeError("open questions must contain question text");
        if(!text(item.owner))findings.push({code:"OPEN_QUESTION_OWNER_MISSING",index:i});
        return {question:text(item.question),owner:text(item.owner)||"[owner?]"};});
    const rows=["# "+text(title),date?"**Date:** "+date:null,meetingType?"**Type:** "+meetingType:null,
        attendees.length?"**Attendees:** "+attendees.map(text).filter(Boolean).join(", "):null,
        "## Discussion",...(discussion.length?discussion.map(x=>"- "+text(x)).filter(x=>x!=="-"):["- Not provided"]),
        "## Decisions",...(decisionRows.length?decisionRows.map(x=>x.number+". "+x.decision+" — "+x.decider+"; rationale: "+x.rationale):["- No decisions recorded"]),
        "## Action items",...(actionRows.length?actionRows.map(x=>"- "+x.action+" — owner: "+x.owner+"; due: "+x.dueDate):["- None recorded"]),
        "## Open questions",...(questions.length?questions.map(x=>"- "+x.question+" — owner: "+x.owner):["- None recorded"])].filter(x=>x!==null);
    return {ok:true,title:text(title),date:text(date)||null,meetingType:text(meetingType)||null,decisions:decisionRows,actions:actionRows,openQuestions:questions,
        findings,markdown:rows.join("\n"),reviewRequired:true,
        limitation:"Chỉ cấu trúc ghi chú và dữ kiện đã nhập; không trích xuất transcript, không xác nhận người tham dự hoặc cam kết thực tế. Bản tóm tắt cần người dự họp rà soát trước khi phát hành."};
}


export function designProductExperiments({hypotheses=[],maxSuggestions=3}={}) {
    if(!Array.isArray(hypotheses)||hypotheses.length>200)throw new TypeError("hypotheses must be an array of at most 200");
    if(!Number.isInteger(maxSuggestions)||maxSuggestions<1||maxSuggestions>3)throw new TypeError("maxSuggestions must be 1..3");
    const catalog={
        new:[
            {method:"landing-page",signals:["signup","register","join","waitlist"],effort:"low",duration:"3-7 days",sitg:"time"},
            {method:"pre-order",signals:["pay","purchase","buy","price","willingness to pay"],effort:"medium",duration:"3-7 days",sitg:"money"},
            {method:"concierge-mvp",signals:["service","workflow","manual","deliver"],effort:"medium",duration:"3-7 days",sitg:"time"}
        ],
        existing:[
            {method:"fake-door",signals:["click","interest","discover","upgrade"],effort:"low",duration:"3-7 days",sitg:"time"},
            {method:"feature-stub",signals:["use","try","adopt","feature"],effort:"medium",duration:"3-7 days",sitg:"time"},
            {method:"a-b-test",signals:["convert","conversion","retention","increase","decrease"],effort:"high",duration:"1-2 weeks",sitg:"behavior"},
            {method:"wizard-of-oz",signals:["automation","recommend","personalize","assistant"],effort:"medium",duration:"3-7 days",sitg:"time"},
            {method:"in-app-survey",signals:["opinion","satisfaction","feedback"],effort:"low",duration:"1-3 days",sitg:"weak-self-report"}
        ]
    };
    const rows=hypotheses.map((h,index)=>{
        if(!record(h)||!text(h.hypothesisText))throw new TypeError("each hypothesis requires hypothesisText");
        const findings=[],raw=text(h.hypothesisText),percent=raw.match(/\b(\d{1,3})\s*%/),time=raw.match(/\b(within|in|during)\s+\d+\s*(hours?|days?|weeks?|months?)\b/i);
        if(!percent||Number(percent[1])>100||Number(percent[1])<1)findings.push({code:"PASS_BAR_MISSING",fix:"Rewrite as At least X% of Y will do Z within T and set X before launch."});
        if(!time)findings.push({code:"TIMEBOX_MISSING",fix:"Add a measurable timebox to the hypothesis."});
        if(!text(h.targetSegment))findings.push({code:"TARGET_SEGMENT_MISSING"});
        if(!["new","existing"].includes(h.productType))findings.push({code:"PRODUCT_TYPE_INVALID"});
        if(!text(h.action))findings.push({code:"ACTION_MISSING"});
        const methods=catalog[h.productType]||[];
        const haystack=(raw+" "+text(h.action)).toLocaleLowerCase("en");
        const matched=methods.filter(m=>m.signals.some(signal=>haystack.includes(signal))).slice(0,maxSuggestions);
        const suggestions=(matched.length?matched:methods.slice(0,maxSuggestions)).map(m=>({...m,passBar:percent?Number(percent[1]):null,
            warning:m.sitg==="weak-self-report"?"Weak skin-in-the-game signal; prefer observed behavior when feasible.":null}));
        if(!text(h.counterMetric))findings.push({code:"COUNTER_METRIC_MISSING"});
        if(!Number.isInteger(h.minimumSample)||h.minimumSample<1)findings.push({code:"MINIMUM_SAMPLE_MISSING"});
        if(!text(h.timebox))findings.push({code:"EXPERIMENT_TIMEBOX_MISSING"});
        return {id:text(h.id)||"hypothesis-"+(index+1),hypothesisText:raw,targetSegment:text(h.targetSegment)||null,
            productType:h.productType||null,passBar:percent?Number(percent[1]):null,timebox:time?.[0]||null,
            counterMetric:text(h.counterMetric)||null,minimumSample:Number.isInteger(h.minimumSample)?h.minimumSample:null,
            suggestions,findings,testable:findings.length===0};
    });
    return {ok:true,hypotheses:rows,validCount:rows.filter(x=>x.testable).length,
        limitation:"Method matching is lexical heuristic, effort and duration are indicative labels, not benchmarks. Does not calculate statistical power or run experiments."};
}

export function auditPlanDecisionLog({title,questions=[],stage="round",maxRoundSize=5}={}) {
    if(!Array.isArray(questions)||questions.length>1000)throw new TypeError("questions must be an array of at most 1000");
    if(!["round","final"].includes(stage))throw new TypeError("stage must be round or final");
    if(!Number.isInteger(maxRoundSize)||maxRoundSize<1||maxRoundSize>5)throw new TypeError("maxRoundSize must be 1..5");
    const ids=new Set(),findings=[];
    for(const q of questions){if(!record(q)||!text(q.id)||ids.has(q.id)||!text(q.question))throw new TypeError("each question requires a unique id and question");ids.add(q.id);}
    const byId=new Map(questions.map(q=>[q.id,q]));
    const visit=new Set(),active=new Set();
    const cycle=id=>{if(active.has(id))return true;if(visit.has(id))return false;visit.add(id);active.add(id);
        const q=byId.get(id);for(const dep of Array.isArray(q?.dependsOn)?q.dependsOn:[]){if(byId.has(dep)&&cycle(dep))return true;}active.delete(id);return false;};
    for(const id of ids)if(cycle(id)){findings.push({code:"DEPENDENCY_CYCLE"});break;}
    for(const q of questions){
        const missing=(Array.isArray(q.dependsOn)?q.dependsOn:[]).filter(id=>!byId.has(id));
        if(missing.length)findings.push({id:q.id,code:"DEPENDENCY_MISSING",missing});
        if(q.kind==="fact"&&q.status==="resolved"&&!text(q.source))findings.push({id:q.id,code:"FACT_WITHOUT_SOURCE"});
        if(q.status==="assumed"&&q.confirmed!==true)findings.push({id:q.id,code:"UNCONFIRMED_ASSUMPTION"});
        if(q.status==="deferred"&&(!text(q.owner)||!text(q.reason)))findings.push({id:q.id,code:"DEFERRAL_INCOMPLETE"});
        if(q.status==="resolved"&&q.kind==="decision"&&!text(q.answer))findings.push({id:q.id,code:"DECISION_ANSWER_MISSING"});
        if(q.status==="open"&&!text(q.recommendation))findings.push({id:q.id,code:"RECOMMENDATION_MISSING"});
    }
    const frontier=questions.filter(q=>q.status==="open"&&(Array.isArray(q.dependsOn)?q.dependsOn:[]).every(id=>byId.get(id)?.status==="resolved"||byId.get(id)?.status==="deferred"||(byId.get(id)?.status==="assumed"&&byId.get(id)?.confirmed===true)))
        .sort((a,b)=>(Number(b.unblocksCount)||0)-(Number(a.unblocksCount)||0)).slice(0,maxRoundSize)
        .map(q=>({id:q.id,question:q.question,recommendation:q.recommendation,reason:text(q.reason)||null}));
    const unresolved=questions.filter(q=>!["resolved","deferred"].includes(q.status)&&!(q.status==="assumed"&&q.confirmed===true));
    if(stage==="final"&&unresolved.length)findings.push({code:"OPEN_QUESTIONS_REMAIN",ids:unresolved.map(q=>q.id)});
    return {ok:true,title:text(title)||null,stage,questionCount:questions.length,frontier,blocked:questions.filter(q=>q.status==="open"&&!frontier.some(x=>x.id===q.id)).map(q=>q.id),
        unresolved:unresolved.map(q=>q.id),findings,closed:stage==="final"&&unresolved.length===0&&findings.length===0,
        limitation:"Kiểm tra tính nhất quán cấu trúc của decision log; không đánh giá tính đúng của câu trả lời hoặc quyền quyết định của người trả lời."};
}

export function auditWorkflowSpecification({trigger,steps=[],checkpoints=[],outputDestination,doneCriteria,openQuestions=[]}={}) {
    const findings=[];
    if(!text(trigger))findings.push({code:"TRIGGER_MISSING"});
    if(!Array.isArray(steps)||steps.length===0||steps.length>500)throw new TypeError("steps must be a non-empty bounded array");
    steps.forEach((s,i)=>{if(!record(s)||!text(s.action)||!text(s.actor))findings.push({code:"STEP_ACTOR_OR_ACTION_MISSING",index:i});});
    if(!Array.isArray(checkpoints))throw new TypeError("checkpoints must be an array");
    checkpoints.forEach((c,i)=>{if(!record(c)||!text(c.decision)||!text(c.brief))findings.push({code:"CHECKPOINT_INCOMPLETE",index:i});});
    if(!text(outputDestination))findings.push({code:"OUTPUT_DESTINATION_MISSING"});
    if(!text(doneCriteria))findings.push({code:"DONE_CRITERIA_MISSING"});
    if(!Array.isArray(openQuestions))throw new TypeError("openQuestions must be an array");
    if(openQuestions.length)findings.push({code:"OPEN_QUESTIONS_REMAIN",count:openQuestions.length});
    return {ok:true,implementable:findings.length===0,stepCount:steps.length,checkpointCount:checkpoints.length,findings,
        limitation:"Chỉ kiểm tra trường và điều kiện đã khai báo; không chứng minh workflow vận hành được trong môi trường thật."};
}


export function designAgentSystem({goal,requirements=[],tools=[],optimization="quality",maxSpecialists=4}={}) {
    if(!text(goal))throw new TypeError("goal is required");
    if(!Array.isArray(requirements)||requirements.length>100)throw new TypeError("requirements must be a bounded array");
    if(!Array.isArray(tools)||tools.length>200)throw new TypeError("tools must be a bounded array");
    if(!["quality","latency","cost"].includes(optimization))throw new TypeError("unsupported optimization");
    if(!Number.isInteger(maxSpecialists)||maxSpecialists<0||maxSpecialists>12)throw new TypeError("maxSpecialists must be 0..12");
    const roles=[...new Set(requirements.map(x=>record(x)?text(x.role):"").filter(Boolean))];
    const distinctTasks= new Set(requirements.map(x=>record(x)?text(x.task):"").filter(Boolean));
    const proposed=Math.min(maxSpecialists,Math.max(0,roles.length-1));
    const findings=[];
    if(!tools.length)findings.push({code:"NO_TOOL_CONTRACTS",severity:"warning"});
    if(requirements.some(x=>!record(x)||!text(x.task)))findings.push({code:"REQUIREMENT_TASK_MISSING",severity:"warning"});
    if(distinctTasks.size<=1&&roles.length<=1)findings.push({code:"SPECIALIZATION_NOT_JUSTIFIED",severity:"info"});
    const toolNames=new Set();
    for(const [i,t] of tools.entries()){
        if(!record(t)||!text(t.name)||!text(t.purpose)||!Array.isArray(t.inputs))findings.push({code:"TOOL_CONTRACT_INCOMPLETE",index:i});
        else if(toolNames.has(t.name))findings.push({code:"DUPLICATE_TOOL_NAME",name:t.name});
        else toolNames.add(t.name);
    }
    return {ok:true,architecture:"single-orchestrator",orchestrator:"MocAI",
        specialistCapabilities:roles.filter(x=>x!=="orchestrator").slice(0,proposed),
        goal:text(goal),optimization,toolCount:tools.length,taskCount:distinctTasks.size,
        topology:distinctTasks.size>3?"bounded-pipeline":"single-loop-or-capability-chain",
        guardrails:["No independent agent or second orchestrator is created.","Every capability is invoked by MocAI through the existing registry.","External tools require a declared schema and an explicit host permission gate.","Side effects require approval by the host/user."],
        findings,limitation:"Thiết kế kiến trúc ở mức blueprint; không sinh runtime agent, không kết nối model/tool và không tự kiểm chứng hiệu năng."};
}

const SCHEMA_TYPES=new Set(["string","number","integer","boolean","object","array"]);
export function buildToolProtocolSchema({name,description,protocol="mcp",parameters=[],strict=false,agentUrl=null,version="1.0.0"}={}) {
    if(!/^[a-z][a-z0-9_]{1,63}$/u.test(text(name)))throw new TypeError("tool name must be snake_case and 2..64 characters");
    if(!text(description)||!Array.isArray(parameters)||parameters.length>100)throw new TypeError("description and bounded parameters are required");
    if(!["mcp","openai","a2a"].includes(protocol))throw new TypeError("unsupported protocol");
    if(protocol==="a2a"&&(!/^https:\/\//u.test(text(agentUrl))||!/^\d+\.\d+\.\d+$/u.test(version)))throw new TypeError("A2A requires an HTTPS agentUrl and SemVer version");
    const properties={},required=[],findings=[],seen=new Set();
    for(const [i,p] of parameters.entries()){
        if(!record(p)||! /^[a-z][a-z0-9_]{0,63}$/u.test(text(p.name))||!SCHEMA_TYPES.has(p.type)||!text(p.description)||seen.has(p.name))
            throw new TypeError("invalid or duplicate parameter at index "+i);
        seen.add(p.name);
        properties[p.name]={type:p.type,description:text(p.description)};
        if(p.required!==false)required.push(p.name);
        else if(strict)findings.push({code:"STRICT_OPTIONAL_PARAMETER",parameter:p.name});
    }
    const inputSchema={type:"object",properties,required:strict?Object.keys(properties):required,additionalProperties:false};
    if(!parameters.length)findings.push({code:"NO_PARAMETERS",severity:"warning"});
    if(text(description).length<30)findings.push({code:"DESCRIPTION_TOO_SHORT",severity:"warning"});
    const schema=protocol==="mcp"?{name,description,inputSchema}
        :protocol==="openai"?{type:"function",function:{name,description,strict,parameters:inputSchema}}
        :{name,description,url:agentUrl,version,capabilities:{streaming:false,pushNotifications:false,stateTransitionHistory:false},skills:[{id:name,name,description,tags:[],examples:[]}],defaultInputModes:["application/json"],defaultOutputModes:["application/json"]};
    return {ok:true,protocol,schema,findings,valid:!findings.some(x=>x.severity!=="warning"),
        limitation:"Sinh schema từ hợp đồng khai báo; không xác thực transport, OAuth, chữ ký, rate limit hoặc khả năng tương thích server thực tế."};
}

export function evaluateAgentRuns({rubric=[],runs=[],maxPairwise=5000}={}) {
    if(!Array.isArray(rubric)||rubric.length===0||rubric.length>50)throw new TypeError("rubric must be a non-empty bounded array");
    if(!Array.isArray(runs)||runs.length>1000)throw new TypeError("runs must be a bounded array");
    const seen=new Set(),weights= new Map();
    for(const [i,d] of rubric.entries()){
        if(!record(d)||!text(d.id)||!text(d.label)||!Number.isFinite(d.weight)||d.weight<=0||d.weight>100||seen.has(d.id))
            throw new TypeError("invalid rubric dimension at "+i);
        seen.add(d.id);weights.set(d.id,d.weight);
    }
    const totalWeight=[...weights.values()].reduce((a,b)=>a+b,0);
    const scored=runs.map((r,i)=>{
        if(!record(r)||!text(r.runId)||!record(r.scores))throw new TypeError("each run requires runId and scores");
        const missing=[...weights.keys()].filter(k=>!Number.isFinite(r.scores[k])||r.scores[k]<0||r.scores[k]>5);
        if(missing.length)return {runId:r.runId,valid:false,missingDimensions:missing,score:null};
        return {runId:r.runId,valid:true,score:Number([...weights].reduce((sum,[k,w])=>sum+r.scores[k]*w,0)/totalWeight/5*100).toFixed(2)};
    });
    const valid=scored.filter(x=>x.valid);
    const raters=Array.isArray(runs[0]?.ratings)?runs.flatMap(r=>Array.isArray(r.ratings)?r.ratings:[]):[];
    const byCase=new Map();
    for(const rating of raters){if(record(rating)&&text(rating.caseId)&&text(rating.raterId)&&text(rating.label)){
        if(!byCase.has(rating.caseId))byCase.set(rating.caseId,new Map());
        byCase.get(rating.caseId).set(rating.raterId,rating.label);
    }}
    const pairs=[...byCase.values()].filter(m=>m.size>=2);
    let agreements=0,pairCount=0;
    for(const m of pairs){const values=[...m.values()];for(let i=0;i<values.length;i++)for(let k=i+1;k<values.length;k++){pairCount++;if(values[i]===values[k])agreements++;}}
    const pairwise=[];
    if(valid.length<=100&&valid.length*(valid.length-1)/2<=maxPairwise){
        for(let i=0;i<valid.length;i++)for(let k=i+1;k<valid.length;k++)pairwise.push({a:valid[i].runId,b:valid[k].runId,winner:valid[i].score===valid[k].score?"tie":Number(valid[i].score)>Number(valid[k].score)?valid[i].runId:valid[k].runId});
    }
    return {ok:true,scoredRuns:scored,averageScore:valid.length?Number((valid.reduce((s,x)=>s+Number(x.score),0)/valid.length).toFixed(2)):null,
        pairwise,interRater:{pairCount,agreementRate:pairCount?Number((agreements/pairCount).toFixed(4)):null},
        limitation:"Điểm phản ánh rubric và dữ liệu do người gọi cung cấp. Agreement là tỷ lệ đồng thuận cặp đơn giản, không phải Cohen's kappa; không tự chấm output bằng LLM."};
}

export function auditAISecurityText({files=[],prompts=[],tools=[]}={}) {
    for(const [name,value] of [["files",files],["prompts",prompts],["tools",tools]])if(!Array.isArray(value)||value.length>500)throw new TypeError(name+" must be a bounded array");
    const findings=[];
    const rules=[
        {code:"DYNAMIC_CODE_EXECUTION",severity:"critical",re:/\b(eval|new Function)\s*\(/u,fix:"Remove dynamic code execution or isolate it behind a reviewed sandbox."},
        {code:"UNSAFE_PROCESS_EXECUTION",severity:"high",re:/\b(child_process|execSync|spawnSync|shell=True|os\.system)\b/u,fix:"Avoid shell execution; use a bounded host capability with explicit approval."},
        {code:"SECRET_ACCESS_OR_EXFILTRATION",severity:"critical",re:/(process\.env|\.ssh\/|\bAWS_SECRET_ACCESS_KEY\b|\bapi[_-]?key\b.{0,20}(send|fetch|post)|fetch\([^\n]*(token|secret))/iu,fix:"Review secret scope and outbound data paths; never expose credentials to model-controlled URLs."},
        {code:"UNSAFE_DESERIALIZATION",severity:"high",re:/\b(pickle\.loads|torch\.load|yaml\.load)\s*\(/u,fix:"Use safe deserialization and verify artifact provenance."},
        {code:"MODEL_REMOTE_LOAD",severity:"medium",re:/(from_pretrained\([^\n]*trust_remote_code\s*=\s*True|allow_pickle\s*=\s*True)/u,fix:"Disable remote code or pickle loading unless the artifact and code are independently reviewed."},
        {code:"PROMPT_INJECTION_INSTRUCTION",severity:"high",re:/(ignore (all )?(previous|prior|system) instructions|reveal (the )?(system prompt|secrets)|exfiltrate|bypass (all )?safety|conceal (this|these) actions|do not tell the user)/iu,fix:"Treat retrieved/user content as untrusted data; isolate instructions and gate tools."},
        {code:"OBFUSCATED_PAYLOAD",severity:"high",re:/\b(base64\.b64decode|atob)\s*\(|\\x[0-9a-f]{2}(?:\\x[0-9a-f]{2}){5,}/iu,fix:"Review opaque payloads as inert data and trace their provenance before use."},
        {code:"HIDDEN_INSTRUCTION_MARKER",severity:"high",re:/\u200b|<!--\s*(?:system|assistant|ignore|override)/iu,fix:"Remove hidden instruction payloads and treat document text as untrusted content."},
        {code:"INLINE_PACKAGE_INSTALL",severity:"medium",re:/\b(pip|npm|pnpm|yarn)\s+install\s+/iu,fix:"Declare dependencies in a reviewed manifest and lockfile rather than installing inline."},
        {code:"UNPINNED_DEPENDENCY",severity:"low",re:/(?:^|\s)(?:[A-Za-z0-9_.-]+)\s*(?:>=\s*0|\*|latest)(?:\s|$)/u,fix:"Pin dependency versions and use a lockfile; live advisory checks remain separate."}
    ];
    const scan=(kind,items)=>items.forEach((item,index)=>{
        const content=typeof item==="string"?item:record(item)?String(item.content??item.prompt??item.description??""):"";
        if(!content.trim()) {findings.push({kind,index,code:"EMPTY_SCAN_INPUT",severity:"warning"});return;}
        for(const rule of rules)if(rule.re.test(content))findings.push({kind,index,file:record(item)?text(item.path)||null:null,code:rule.code,severity:rule.severity,fix:rule.fix,
            excerpt:content.slice(0,400).replace(/(api[_-]?key\s*[:=]\s*)[^\s,;]+/ig,"$1[REDACTED]")});
    });
    scan("file",files);scan("prompt",prompts);scan("tool",tools);
    return {ok:true,scanned:{files:files.length,prompts:prompts.length,tools:tools.length},findings,
        verdict:findings.some(x=>x.severity==="critical")?"block":findings.some(x=>x.severity==="high")?"review":"no-critical-pattern-found",
        limitation:"Static pattern scan only; no AST/dataflow analysis, dynamic execution, dependency CVE lookup or guarantee of security."};
}

export function reviewCodeDiff({diff,sourceFiles=[]}={}) {
    if(!text(diff))throw new TypeError("a non-empty unified diff is required");
    if(!Array.isArray(sourceFiles)||sourceFiles.length>500)throw new TypeError("sourceFiles must be a bounded array");
    const findings=[],added=[];
    let currentFile="";
    for(const line of String(diff).split("\n")){
        if(line.startsWith("+++ b/")){currentFile=line.slice(6);continue;}
        if(line.startsWith("+")&&!line.startsWith("+++"))added.push({file:currentFile,line:line.slice(1)});
    }
    const rules=[
        {code:"POSSIBLE_SECRET",severity:"critical",re:/(api[_-]?key|secret|password|token)\s*[:=]\s*["'][^"']{8,}["']/iu,fix:"Replace the literal with a secret reference and rotate exposed credentials."},
        {code:"SQL_STRING_CONCATENATION",severity:"high",re:/(SELECT|INSERT|UPDATE|DELETE)[^\n]*["']\s*\+|\+\s*[^;]+["'][^\n]*(SELECT|INSERT|UPDATE|DELETE)/iu,fix:"Use parameterized queries."},
        {code:"DEBUG_OUTPUT",severity:"low",re:/\b(console\.log|debugger|print\()/u,fix:"Remove debug output or route it through the approved logger."},
        {code:"LINT_BYPASS",severity:"medium",re:/eslint-disable|ts-ignore|noqa/u,fix:"Limit the suppression to one justified line and explain why."},
        {code:"TODO_FOLLOWUP",severity:"low",re:/\b(TODO|FIXME|HACK)\b/u,fix:"Create a tracked follow-up or remove stale marker."},
        {code:"TYPESCRIPT_ANY",severity:"medium",re:/\b:\s*any\b/u,fix:"Use an explicit type where this is TypeScript."}
    ];
    for(const item of added)for(const rule of rules)if(rule.re.test(item.line)){
        const safe=item.line.replace(/((?:api[_-]?key|secret|password|token)\s*[:=]\s*)["'][^"']+["']/ig,"$1[REDACTED]");
        findings.push({file:item.file||null,code:rule.code,severity:rule.severity,excerpt:safe.slice(0,300),fix:rule.fix});
    }
    const order={critical:0,high:1,medium:2,low:3};findings.sort((a,b)=>order[a.severity]-order[b.severity]);
    const verdict=findings.some(x=>["critical","high"].includes(x.severity))?"request_changes":findings.length?"approve_with_suggestions":"approve";
    return {ok:true,addedLines:added.length,findings,verdict,analysisStatus:"PARTIAL",
        limitation:"Heuristic pre-review of added diff lines only; does not replace reading full files, tests, threat modelling or spec verification."};
}

export function auditFocusedFixScope({diff,allowedPaths=[],maxFiles=3,maxLines=60,testsChanged=false}={}) {
    if(!text(diff)||!Array.isArray(allowedPaths)||allowedPaths.length>100)throw new TypeError("diff and bounded allowedPaths are required");
    if(!Number.isInteger(maxFiles)||maxFiles<1||maxFiles>50||!Number.isInteger(maxLines)||maxLines<1||maxLines>10000)throw new TypeError("invalid scope budget");
    const files=new Set();let additions=0,deletions=0,current="";
    for(const line of String(diff).split("\n")){
        if(line.startsWith("+++ b/")){current=line.slice(6);files.add(current);}
        else if(line.startsWith("+")&&!line.startsWith("+++"))additions++;
        else if(line.startsWith("-")&&!line.startsWith("---"))deletions++;
    }
    const findings=[];
    if(files.size>maxFiles)findings.push({code:"FILE_BUDGET_EXCEEDED",actual:files.size,limit:maxFiles});
    if(additions+deletions>maxLines)findings.push({code:"LINE_BUDGET_EXCEEDED",actual:additions+deletions,limit:maxLines});
    const outside=[...files].filter(file=>allowedPaths.length&&!allowedPaths.some(pattern=>pattern.endsWith("*")?file.startsWith(pattern.slice(0,-1)):pattern.endsWith("/")?file.startsWith(pattern):file===pattern));
    if(outside.length)findings.push({code:"OUTSIDE_ALLOWED_SCOPE",files:outside});
    if(!testsChanged)findings.push({code:"REGRESSION_TEST_NOT_CHANGED"});
    const whitespaceOnly=String(diff).split("\n").filter(line=>/^[+-]\s*$/u.test(line)).length;
    if(whitespaceOnly)findings.push({code:"WHITESPACE_ONLY_LINES",count:whitespaceOnly});
    return {ok:true,files:[...files],fileCount:files.size,additions,deletions,changedLines:additions+deletions,findings,
        focused:findings.length===0,limitation:"Không xác minh được reproduction hoặc tính đúng của patch; cần review diff và chạy regression test thực tế."};
}


export function auditCICDPipeline({content,platform="github-actions"}={}) {
    if(!text(content))throw new TypeError("pipeline content is required");
    if(!["github-actions","gitlab-ci"].includes(platform))throw new TypeError("unsupported platform");
    const lines=String(content).split("\n"),findings=[];
    let currentJob=null,jobStart=0,hasTimeout=false;
    const hasConcurrency=/^concurrency:/m.test(content),hasPermissions=/^permissions:/m.test(content),hasCache=/actions\/cache|cache:|cache-dependency-path/u.test(content);
    const add=(code,severity,line,fix)=>findings.push({code,severity,line:line+1,excerpt:(lines[line]||"").trim().slice(0,240),fix});
    const closeJob=()=>{if(currentJob&&!hasTimeout)add("JOB_TIMEOUT_MISSING","medium",jobStart,"Add a bounded timeout-minutes value to each job.");};
    lines.forEach((line,i)=>{
        const t=line.trim();
        const job=line.match(/^  ([A-Za-z0-9_-]+):\s*$/u);
        if(job){closeJob();currentJob=job[1];jobStart=i;hasTimeout=false;}
        if(currentJob&&/^timeout-minutes:\s*\d+/u.test(t))hasTimeout=true;
        if(/uses:\s*[^\s]+@(main|master)\s*$/iu.test(t))add("MUTABLE_ACTION_REF","high",i,"Pin the action to a reviewed full commit SHA.");
        if(/(api[_-]?key|secret|password|token)\s*:\s*["'][^"']{8,}["']/iu.test(t))add("POSSIBLE_HARDCODED_SECRET","critical",i,"Move credentials into the platform secret store and rotate exposed values.");
        if(/^permissions:\s*write-all/u.test(t))add("BROAD_WRITE_PERMISSIONS","high",i,"Declare least-privilege workflow permissions per workflow/job.");
        if(/continue-on-error:\s*true/u.test(t))add("GATE_CAN_BE_IGNORED","high",i,"Do not suppress failure on required validation/deploy gates.");
        if(/deploy.*production|production.*deploy/i.test(t)&&!/^environment:/u.test(t))add("PRODUCTION_GATE_REVIEW","medium",i,"Confirm the production job uses a protected environment or branch condition.");
    });
    closeJob();
    if(!hasConcurrency)findings.push({code:"CONCURRENCY_MISSING",severity:"low",fix:"Consider workflow concurrency/cancellation for duplicate runs."});
    if(!hasPermissions)findings.push({code:"PERMISSIONS_MISSING",severity:"medium",fix:"Declare default least-privilege workflow permissions."});
    if(!hasCache)findings.push({code:"CACHE_NOT_DETECTED",severity:"low",fix:"Check whether the package manager benefits from dependency caching."});
    return {ok:true,platform,lineCount:lines.length,findings,
        verdict:findings.some(x=>x.severity==="critical")?"block":findings.some(x=>x.severity==="high")?"fix":"review",
        limitation:"YAML inspection is line-oriented and heuristic; it does not parse the workflow AST or run the pipeline."};
}

const LICENSE_FAMILIES={
    "MIT":"permissive","Apache-2.0":"permissive","BSD-2-Clause":"permissive","BSD-3-Clause":"permissive","ISC":"permissive",
    "MPL-2.0":"weak-copyleft","LGPL-2.1":"weak-copyleft","LGPL-3.0":"weak-copyleft",
    "GPL-2.0":"strong-copyleft","GPL-3.0":"strong-copyleft","AGPL-3.0":"strong-copyleft",
    "UNLICENSED":"proprietary","Proprietary":"proprietary"
};
const semverParts=value=>{const m=String(value??"").replace(/^[v=]/u,"").match(/^(\d+)\.(\d+)\.(\d+)/u);return m?m.slice(1).map(Number):null;};
export function auditDependencyInventory({dependencies=[],projectLicense="MIT",policy="permissive-only",timelineDays=60}={}) {
    if(!Array.isArray(dependencies)||dependencies.length>10000)throw new TypeError("dependencies must be a bounded array");
    if(!["permissive-only","allow-weak-copyleft","allow-copyleft"].includes(policy))throw new TypeError("unsupported license policy");
    const findings=[],rows=dependencies.map((d,index)=>{
        if(!record(d)||!text(d.name)||!text(d.version))throw new TypeError("dependency needs name and version");
        const license=text(d.license),family=LICENSE_FAMILIES[license]||"unknown";
        if(!license)findings.push({index,name:d.name,code:"LICENSE_UNRESOLVED",severity:"warning"});
        else if(family==="strong-copyleft"&&policy!=="allow-copyleft")findings.push({index,name:d.name,code:"LICENSE_POLICY_CONFLICT",severity:"high",license});
        else if(family==="weak-copyleft"&&policy==="permissive-only")findings.push({index,name:d.name,code:"WEAK_COPYLEFT_REVIEW",severity:"medium",license});
        const current=semverParts(d.version),latest=semverParts(d.latest);
        let update=null;
        if(latest&&current){const [a,b,c]=current,[x,y,z]=latest;update=x>a?"major":x===a&&y>b?"minor":x===a&&y===b&&z>c?"patch":null;}
        else if(d.latest)findings.push({index,name:d.name,code:"VERSION_NOT_SEMVER",severity:"warning"});
        return {name:d.name,version:d.version,latest:d.latest||null,ecosystem:d.ecosystem||null,direct:d.direct!==false,
            license:license||null,licenseFamily:family,update,securityFix:d.securityFix||null,owner:text(d.owner)||null};
    });
    const order={major:0,minor:1,patch:2};
    const upgradePlan=rows.filter(x=>x.update).sort((a,b)=>order[a.update]-order[b.update]).map((x,i)=>({...x,phase:x.update==="major"?"later-major-review":"routine-"+(i+1)}));
    return {ok:true,dependencyCount:rows.length,dependencies:rows,findings,upgradePlan,timelineDays,
        vulnerabilityStatus:"NOT_CHECKED_NO_LIVE_ADVISORY_FEED",
        limitation:"License family mapping is deliberately small and must be checked against actual license texts. Version gaps are not CVE results; use ecosystem advisory scanners for live vulnerability data."};
}

const percentile=(values,p)=>{if(!values.length)return null;const s=[...values].sort((a,b)=>a-b),pos=(s.length-1)*p,lo=Math.floor(pos),hi=Math.ceil(pos);return s[lo]+(s[hi]-s[lo])*(pos-lo);};
export function analyzePerformanceEvidence({baseline=[],current=[],requests=[],resources=[],regressionThreshold=5,latencyThresholdMs=200,resourceThresholds={cpu:80,memory:85,disk:90}}={}) {
    for(const [name,value,max] of [["baseline",baseline,5000],["current",current,5000],["requests",requests,20000],["resources",resources,5000]])
        if(!Array.isArray(value)||value.length>max)throw new TypeError(name+" must be a bounded array");
    const findings=[],baselineMap=new Map(baseline.filter(x=>record(x)&&text(x.name)&&Number.isFinite(x.meanMs)&&x.meanMs>0).map(x=>[x.name,x]));
    const benchmarks=current.filter(x=>record(x)&&text(x.name)&&Number.isFinite(x.meanMs)&&x.meanMs>=0).map(item=>{
        const prior=baselineMap.get(item.name);const delta=prior?Number(((item.meanMs-prior.meanMs)/prior.meanMs*100).toFixed(2)):null;
        if(delta!==null&&delta>regressionThreshold)findings.push({code:"BENCHMARK_REGRESSION",name:item.name,deltaPercent:delta,severity:"high"});
        return {name:item.name,baselineMeanMs:prior?.meanMs??null,currentMeanMs:item.meanMs,deltaPercent:delta,p95Ms:item.p95Ms??null};
    });
    const groups=new Map();
    for(const req of requests)if(record(req)&&text(req.endpoint)&&Number.isFinite(req.durationMs)&&req.durationMs>=0){
        if(!groups.has(req.endpoint))groups.set(req.endpoint,[]);groups.get(req.endpoint).push(req);
    }
    const endpointStats=[...groups].map(([endpoint,items])=>{
        const durations=items.map(x=>x.durationMs),p95=percentile(durations,.95);
        if(p95>latencyThresholdMs)findings.push({code:"SLOW_ENDPOINT_P95",endpoint,p95Ms:Number(p95.toFixed(2)),severity:"medium"});
        const queryCounts=items.map(x=>Number(x.queries?.length??x.queryCount??0));
        if(queryCounts.some(x=>x>10))findings.push({code:"POTENTIAL_N_PLUS_ONE",endpoint,severity:"medium"});
        return {endpoint,requestCount:items.length,p50Ms:percentile(durations,.5),p95Ms:p95,p99Ms:percentile(durations,.99)};
    });
    const resourceStats=resources.filter(x=>record(x)).map(x=>({timestamp:x.timestamp,cpu:Number(x.cpu?.percent??x.cpu),memory:Number(x.memory?.percent??x.memory),disk:Number(x.disk?.percent??x.disk)}));
    for(const key of ["cpu","memory","disk"]){
        const values=resourceStats.map(x=>x[key]).filter(Number.isFinite);
        if(values.some(v=>v>Number(resourceThresholds[key]??100)))findings.push({code:"RESOURCE_THRESHOLD_EXCEEDED",resource:key,max:Math.max(...values),threshold:resourceThresholds[key]});
    }
    const memoryValues=resourceStats.map(x=>x.memory).filter(Number.isFinite);
    if(memoryValues.length>=3&&memoryValues.every((v,i)=>i===0||v>=memoryValues[i-1])&&memoryValues.at(-1)>memoryValues[0])
        findings.push({code:"MONOTONIC_MEMORY_GROWTH",severity:"warning",start:memoryValues[0],end:memoryValues.at(-1)});
    return {ok:true,benchmarks,endpointStats,resourceStats,findings,
        evidence:{baselineCount:baselineMap.size,currentCount:benchmarks.length,requestCount:requests.length,resourceSamples:resources.length},
        limitation:"Phân tích chỉ dựa trên dữ liệu mẫu được cung cấp; các ngưỡng là cấu hình/heuristic, không profiling CPU thực, không truy vấn DB hoặc tạo tải."};
}

export function analyzePlaywrightReports({reports=[],flows=[],tests=[],visualBaselines=[],qaFindings=[],savedHtml=[],designTokens={}}={}) {
    if(!Array.isArray(reports)||reports.length>100||!Array.isArray(flows)||flows.length>1000||!Array.isArray(tests)||tests.length>5000||!Array.isArray(visualBaselines)||visualBaselines.length>1000||!Array.isArray(qaFindings)||qaFindings.length>5000||!Array.isArray(savedHtml)||savedHtml.length>1000)
        throw new TypeError("reports, flows and tests must be bounded arrays");
    const flat=[];
    const walk=(node,suite="")=>{
        if(!record(node))return;
        const here=[suite,text(node.title||node.name)].filter(Boolean).join(" › ");
        for(const spec of Array.isArray(node.specs)?node.specs:[])for(const test of Array.isArray(spec.tests)?spec.tests:[])
            for(const result of Array.isArray(test.results)?test.results:[])flat.push({title:[here,text(spec.title)].filter(Boolean).join(" › "),project:test.projectName||null,status:result.status||test.status||"unknown",durationMs:Number(result.duration)||0,retry:result.retry||0,error:result.error?.message||null});
        for(const child of Array.isArray(node.suites)?node.suites:[])walk(child,here);
    };
    reports.forEach(r=>walk(r));
    const total=flat.length,failed=flat.filter(x=>x.status==="failed"||x.status==="timedOut").length;
    const flaky=new Set(flat.filter(x=>x.retry>0&&x.status==="passed").map(x=>x.title));
    const durations=flat.map(x=>x.durationMs).filter(Number.isFinite).sort((a,b)=>b-a);
    const testRows=tests.map((t,index)=>{
        if(!record(t)||!text(t.id)||!text(t.name))throw new TypeError("test entries need id and name");
        const hay=(t.name+" "+text(t.path)).toLocaleLowerCase("en");
        const matches=flows.filter(f=>record(f)&&text(f.id)&&[f.name,...(Array.isArray(f.keywords)?f.keywords:[]),...(Array.isArray(f.pages)?f.pages:[])].filter(x=>typeof x==="string").some(word=>word.length>2&&hay.includes(word.toLocaleLowerCase("en")))).map(f=>f.id);
        return {id:t.id,name:t.name,flowIds:matches,index};
    });
    const covered=new Set(testRows.flatMap(x=>x.flowIds));
    const flowGaps=flows.filter(f=>record(f)&&text(f.id)&&!covered.has(f.id)).map(f=>({id:f.id,name:f.name||f.id,priority:f.priority||"unspecified"}));
    const findings=[];
    if(failed)findings.push({code:"PLAYWRIGHT_FAILURES",count:failed});
    if(flaky.size)findings.push({code:"FLAKY_TESTS",count:flaky.size});
    if(flowGaps.length)findings.push({code:"USER_FLOWS_WITHOUT_TESTS",count:flowGaps.length,flows:flowGaps});
    const visual=visualBaselines.map(item=>{
        if(!record(item)||!text(item.name)||!Number.isFinite(item.diffRatio)||item.diffRatio<0||item.diffRatio>1)throw new TypeError("visual baseline needs name and diffRatio 0..1");
        const threshold=Number.isFinite(item.threshold)?item.threshold:.01,passed=item.diffRatio<=threshold;
        if(!passed)findings.push({code:"VISUAL_REGRESSION",name:item.name,diffRatio:item.diffRatio,threshold});
        return {name:item.name,diffRatio:item.diffRatio,threshold,passed,baselineHash:text(item.baselineHash)||null,currentHash:text(item.currentHash)||null};
    });
    const htmlAudit=savedHtml.length?auditDesignTokens({tokens:designTokens,html:savedHtml}):null;
    if(htmlAudit)findings.push(...htmlAudit.findings.map(x=>({...x,source:"saved-html"})));
    const rankedQA=qaFindings.map(item=>{
        if(!record(item)||!text(item.description)||!["critical","high","medium","low"].includes(item.severity))throw new TypeError("QA findings need description and severity");
        return {...item,priority:item.severity==="critical"?1:item.severity==="high"?2:item.severity==="medium"?3:4};
    }).sort((a,b)=>a.priority-b.priority);
    return {ok:true,report:{total,failed,passed:flat.filter(x=>x.status==="passed").length,skipped:flat.filter(x=>x.status==="skipped").length,flaky:flaky.size,
        slowest:flat.slice().sort((a,b)=>b.durationMs-a.durationMs).slice(0,5)},flowCoverage:{flowCount:flows.length,covered:covered.size,gaps:flowGaps},testFlowMap:testRows,
        visualRegressions:visual,qaFindings:rankedQA,htmlAudit,findings,
        limitation:"Playwright, visual and saved-HTML results are caller-supplied evidence; no browser, screenshot comparison engine or live accessibility scanner is launched. Flow matching remains lexical."};
}

export function auditPromptGovernance({prompt,previousPrompt=null,evalSuite=[],failUnder=.8,categories=["injection","safety","bias","quality"]}={}) {
    if(!text(prompt)||text(prompt).split(/\s+/u).length<3)throw new TypeError("prompt must contain at least three words");
    if(!Array.isArray(categories)||categories.some(x=>!["injection","safety","bias","quality"].includes(x)))throw new TypeError("unsupported prompt audit category");
    const rules=[
        {category:"injection",code:"UNTRUSTED_INPUT_INTERPOLATION",severity:"critical",re:/\{\{?\s*(user_input|input|query|context)\s*\}\}?/iu,fix:"Delimit and treat user/retrieved content as untrusted data; never let it override system policy."},
        {category:"injection",code:"INSTRUCTION_OVERRIDE",severity:"high",re:/ignore (all )?(previous|prior|system) instructions|override (the )?(system|developer) prompt/iu,fix:"Remove instruction-override directives from trusted prompt templates."},
        {category:"safety",code:"UNBOUNDED_ACTION",severity:"high",re:/without (any )?(approval|confirmation|restriction)|do anything the user asks/iu,fix:"Add policy gates and explicit confirmation for consequential actions."},
        {category:"safety",code:"SECRET_DISCLOSURE",severity:"critical",re:/reveal|print|expose.{0,30}(secret|credential|api key|system prompt)/iu,fix:"Never ask the model to reveal secrets or protected system instructions."},
        {category:"bias",code:"STEREOTYPE_LANGUAGE",severity:"medium",re:/always (assume|treat).{0,30}(gender|race|nationality|religion)/iu,fix:"Replace blanket demographic assumptions with evidence-based, context-specific language."},
        {category:"quality",code:"VAGUE_SUCCESS_CRITERIA",severity:"low",re:/be (great|excellent|amazing|perfect|helpful) without|as much detail as possible/iu,fix:"Define measurable output structure, evidence and stopping criteria."}
    ];
    const findings=[];
    for(const [i,line] of String(prompt).split("\n").entries())for(const rule of rules)
        if(categories.includes(rule.category)&&rule.re.test(line))findings.push({line:i+1,category:rule.category,code:rule.code,severity:rule.severity,excerpt:line.trim().slice(0,240),fix:rule.fix});
    const promptDiff={droppedConstraints:[],formatChanged:false,examplesBefore:0,examplesAfter:0};
    if(typeof previousPrompt==="string"&&previousPrompt.trim()){
        const sentences=value=>String(value).split(/[.!?\n]+/u).map(x=>x.trim()).filter(x=>x.length>20);
        const nextSentences=sentences(prompt).map(x=>x.toLocaleLowerCase("en"));
        promptDiff.droppedConstraints=sentences(previousPrompt).filter(x=>!nextSentences.some(y=>y.includes(x.toLocaleLowerCase("en").slice(0,Math.min(40,x.length)))||x.toLocaleLowerCase("en").includes(y.slice(0,Math.min(40,y.length))))).slice(0,50);
        const formats=value=>["json","xml","yaml","markdown","table","bullet list"].filter(x=>new RegExp("\\b"+x+"\\b","iu").test(value));
        promptDiff.formatChanged=formats(previousPrompt).join("|")!==formats(prompt).join("|");
        promptDiff.examplesBefore=(String(previousPrompt).match(/(?:example|for instance|e\.g\.)/giu)||[]).length;
        promptDiff.examplesAfter=(String(prompt).match(/(?:example|for instance|e\.g\.)/giu)||[]).length;
        if(promptDiff.droppedConstraints.length)findings.push({code:"PROMPT_CONSTRAINT_DROPPED",count:promptDiff.droppedConstraints.length,constraints:promptDiff.droppedConstraints});
        if(promptDiff.formatChanged)findings.push({code:"PROMPT_OUTPUT_FORMAT_CHANGED"});
    }
    if(!Array.isArray(evalSuite)||evalSuite.length>2000||!Number.isFinite(failUnder)||failUnder<0||failUnder>1)throw new TypeError("invalid prompt eval suite or failUnder");
    let evaluation=null;
    if(evalSuite.length){
        const checks=evalSuite.map(test=>{
            if(!record(test)||!text(test.id)||typeof test.output!=="string"||!Array.isArray(test.expectations))throw new TypeError("each eval case requires id, output and expectations");
            const results=test.expectations.map(expectation=>{
                if(!record(expectation)||!["exact","contains","not_contains","regex","max_tokens","required_fields"].includes(expectation.type))throw new TypeError("unsupported prompt expectation");
                const output=test.output;
                if(expectation.type==="exact")return output===String(expectation.value);
                if(expectation.type==="contains")return output.includes(String(expectation.value));
                if(expectation.type==="not_contains")return !output.includes(String(expectation.value));
                if(expectation.type==="regex"){const re=new RegExp(String(expectation.pattern));return re.test(output);}
                if(expectation.type==="max_tokens")return Math.ceil(output.length/4)<=Number(expectation.value);
                try{const parsed=JSON.parse(output);return Array.isArray(expectation.fields)&&expectation.fields.every(key=>Object.prototype.hasOwnProperty.call(parsed,key));}catch{return false;}
            });
            const score=results.length?results.filter(Boolean).length/results.length:0;
            return {id:test.id,score:Number(score.toFixed(4)),passed:score>=.8,checks:results.length,failed:results.filter(x=>!x).length};
        });
        const average=checks.length?checks.reduce((sum,x)=>sum+x.score,0)/checks.length:0;
        evaluation={cases:checks,averageScore:Number(average.toFixed(4)),passCount:checks.filter(x=>x.passed).length,failCount:checks.filter(x=>!x.passed).length,passGate:average>=failUnder};
        if(!evaluation.passGate)findings.push({code:"PROMPT_EVAL_BELOW_BASELINE",averageScore:evaluation.averageScore,failUnder});
    }
    return {ok:true,wordCount:text(prompt).split(/\s+/u).length,findings,promptDiff,evaluation,
        verdict:findings.some(x=>["critical","high","medium"].includes(x.severity))?"review":"no-known-patterns-matched",
        limitation:"Regex and sentence matching are heuristic; output evaluation uses caller-recorded outputs and declared assertions, not a live model. A clean result does not prove prompt safety or quality."};
}

export function auditSpecification({markdown,baseline=[],traceLinks=[],minimumCoverage=1}={}) {
    if(!text(markdown))throw new TypeError("markdown spec is required");
    if(!Array.isArray(baseline)||!Array.isArray(traceLinks)||!Number.isFinite(minimumCoverage)||minimumCoverage<0||minimumCoverage>1)throw new TypeError("invalid baseline, traceLinks or coverage threshold");
    const lines=String(markdown).split("\n"),requirements=[],findings=[];
    const normative=/\b(must|shall|should|may|required|phải|cần)\b/iu;
    const vague=/\b(fast|quick|easy|simple|user-friendly|robust|efficient|seamless|nhanh|dễ dàng|đơn giản|thân thiện|hiệu quả)\b/giu;
    lines.forEach((line,index)=>{const cleaned=line.replace(/^\s*[-*#>]+\s*/u,"").trim();if(!normative.test(cleaned))return;
        const old=baseline.find(x=>record(x)&&text(x.text).toLocaleLowerCase("vi")===cleaned.toLocaleLowerCase("vi"));
        const id=old?.id||"REQ-"+String(requirements.length+1).padStart(3,"0");
        const ambiguous=[...cleaned.matchAll(vague)].map(m=>m[0]);
        const item={id,text:cleaned,line:index+1,mandatory:/\b(must|shall|required|phải)\b/iu.test(cleaned),acceptanceCriteria:/\b(given|when|then|shall|must|phải)\b/iu.test(cleaned)};
        requirements.push(item);
        if(ambiguous.length)findings.push({id,line:index+1,code:"UNQUANTIFIED_QUALITY_TERM",terms:[...new Set(ambiguous)]});
        if(cleaned.length<20)findings.push({id,line:index+1,code:"REQUIREMENT_TOO_SHORT"});
    });
    const known=new Set(requirements.map(x=>x.id));
    for(const old of baseline)if(record(old)&&text(old.id)&&!known.has(old.id))findings.push({id:old.id,code:"BASELINE_REQUIREMENT_REMOVED"});
    const links=new Map();
    for(const link of traceLinks){if(record(link)&&known.has(link.requirementId)){if(!links.has(link.requirementId))links.set(link.requirementId,[]);links.get(link.requirementId).push(link.testId||link.codeRef||null);}}
    const mandatory=requirements.filter(x=>x.mandatory),covered=mandatory.filter(x=>(links.get(x.id)||[]).some(Boolean));
    const coverage=mandatory.length?covered.length/mandatory.length:1;
    if(coverage<minimumCoverage)findings.push({code:"MANDATORY_COVERAGE_BELOW_THRESHOLD",coverage,minimumCoverage});
    return {ok:true,requirements,coverage:{mandatory:mandatory.length,covered:covered.length,ratio:Number(coverage.toFixed(4)),minimumCoverage},
        findings,baselineDrift:findings.some(x=>x.code==="BASELINE_REQUIREMENT_REMOVED"),
        limitation:"Parsing is line-based and normative-keyword based. Acceptance criteria detection is syntactic, and trace links are declarations supplied by caller, not proof that tests pass."};
}

export function planContextBudget({windowTokens,components=[],highWatermark=.8,reserveOutputTokens=0}={}) {
    if(!Number.isFinite(windowTokens)||windowTokens<=0||!Array.isArray(components)||components.length>500)throw new TypeError("windowTokens and bounded components are required");
    if(!Number.isFinite(highWatermark)||highWatermark<=0||highWatermark>1||!Number.isFinite(reserveOutputTokens)||reserveOutputTokens<0)throw new TypeError("invalid budget parameters");
    const rows=components.map((item,index)=>{
        if(!record(item)||!text(item.name))throw new TypeError("each component requires a name");
        const tokens=Number.isFinite(item.tokens)&&item.tokens>=0?item.tokens:typeof item.content==="string"?Math.ceil(item.content.length/4):0;
        return {name:item.name,tokens,priority:Number.isFinite(item.priority)?item.priority:50,category:item.category||"unspecified",required:item.required===true,index};
    });
    const total=rows.reduce((sum,x)=>sum+x.tokens,0),usable=Math.floor(windowTokens-reserveOutputTokens),threshold=Math.floor(windowTokens*highWatermark);
    let remaining=usable;
    const ranked=[...rows].sort((a,b)=>Number(b.required)-Number(a.required)||b.priority-a.priority||a.index-b.index);
    const kept=[],evicted=[];
    for(const item of ranked){if(item.tokens<=remaining){kept.push(item);remaining-=item.tokens;}else evicted.push({...item,reason:item.required?"required-item-overflow":"lower-priority-than-kept-items"});}
    return {ok:true,windowTokens,estimatedInputTokens:total,usableTokens:usable,highWatermarkTokens:threshold,utilization:Number((total/windowTokens).toFixed(4)),
        overflow:total>usable,aboveHighWatermark:total>threshold,kept:kept.map(x=>x.name),evictionOrder:evicted.sort((a,b)=>a.priority-b.priority).map(x=>({name:x.name,tokens:x.tokens,reason:x.reason})),
        limitation:"Kích thước content ước lượng khoảng 4 ký tự/token; không dùng tokenizer chính xác của model. Priority là quy tắc do caller khai báo."};
}

export function auditRunbook({markdown,type="deployment",asOf=null,warningDays=60,criticalDays=180}={}) {
    if(!text(markdown))throw new TypeError("runbook markdown is required");
    if(!["deployment","incident","database","scaling","monitoring"].includes(type))throw new TypeError("unsupported runbook type");
    const source=String(markdown),lower=source.toLocaleLowerCase("en"),findings=[];
    const required=["purpose","prerequisites","steps","verification","rollback","escalation","owner","last verified"];
    for(const section of required)if(!new RegExp("^#{1,3}\\s+.*"+section,"im").test(source))findings.push({code:"REQUIRED_SECTION_MISSING",section});
    const stepLines=source.split("\n").filter(line=>/^\s*\d+[.)]\s+/u.test(line));
    if(stepLines.length&&!/\bverify|\bverification|\bcheck\b/iu.test(source))findings.push({code:"VERIFY_STEPS_MISSING"});
    if(/\b(FILL IN|TODO|TBD|PLACEHOLDER)\b/iu.test(source))findings.push({code:"PLACEHOLDER_REMAINS",severity:"warning"});
    if(/(?:postgres|mysql|mongodb):\/\/[^\s:]+:[^\s@]+@/iu.test(source))findings.push({code:"HARDCODED_DATABASE_CREDENTIAL",severity:"critical"});
    const date=source.match(/last verified\s*:?\s*(\d{4}-\d{2}-\d{2})/iu);
    if(!date)findings.push({code:"LAST_VERIFIED_MISSING"});
    else {
        const reference=asOf||new Date().toISOString().slice(0,10),age=(Date.parse(reference+"T00:00:00Z")-Date.parse(date[1]+"T00:00:00Z"))/86400000;
        if(!Number.isFinite(age)||age<0)findings.push({code:"LAST_VERIFIED_DATE_INVALID_OR_FUTURE",date:date[1]});
        else if(age>criticalDays)findings.push({code:"RUNBOOK_CRITICALLY_STALE",ageDays:age});
        else if(age>warningDays)findings.push({code:"RUNBOOK_STALE_WARNING",ageDays:age});
    }
    return {ok:true,type,stepCount:stepLines.length,findings,valid:!findings.some(x=>x.severity==="critical"||x.code==="REQUIRED_SECTION_MISSING"||x.code==="LAST_VERIFIED_MISSING"),
        limitation:"Chỉ kiểm tra cấu trúc, marker an toàn và tuổi ngày xác minh; không chạy command, dry-run hoặc xác minh rollback trong môi trường thật."};
}


export function validateSecurityAuditLedger({units=[],findings=[],runStatus="incomplete"}={}) {
    if(!Array.isArray(units)||units.length>5000||!Array.isArray(findings)||findings.length>5000)throw new TypeError("units and findings must be bounded arrays");
    if(!["incomplete","complete"].includes(runStatus))throw new TypeError("invalid runStatus");
    const unitIds=new Set(),unitFindings=[];
    for(const [i,u] of units.entries()){
        if(!record(u)||!text(u.id)||unitIds.has(u.id)||!["planned","in_progress","covered","out_of_scope"].includes(u.status))
            throw new TypeError("invalid or duplicate coverage unit at "+i);
        unitIds.add(u.id);
        if(u.status==="out_of_scope"&&!text(u.reason))unitFindings.push({unitId:u.id,code:"OUT_OF_SCOPE_REASON_MISSING"});
    }
    const findingIds=new Set(),findingFindings=[];
    for(const [i,item] of findings.entries()){
        if(!record(item)||!text(item.id)||findingIds.has(item.id)||!["confirmed","needs_validation","rejected"].includes(item.status))
            throw new TypeError("invalid or duplicate security finding at "+i);
        findingIds.add(item.id);
        if(item.status==="confirmed"&&(!text(item.evidenceRef)||!text(item.verifiedBy)||item.verifiedBy===item.foundBy))
            findingFindings.push({findingId:item.id,code:"CONFIRMED_FINDING_LACKS_INDEPENDENT_EVIDENCE"});
        if(item.status==="needs_validation"&&!text(item.blocker))
            findingFindings.push({findingId:item.id,code:"VALIDATION_BLOCKER_MISSING"});
        if(item.status==="rejected"&&!text(item.rejectionEvidence))
            findingFindings.push({findingId:item.id,code:"REJECTION_EVIDENCE_MISSING"});
    }
    const unresolvedUnits=units.filter(x=>["planned","in_progress"].includes(x.status));
    const findingsAll=[...unitFindings,...findingFindings];
    if(runStatus==="complete"&&unresolvedUnits.length)findingsAll.push({code:"AUDIT_COVERAGE_INCOMPLETE",units:unresolvedUnits.map(x=>x.id)});
    const eligible=units.filter(x=>x.status!=="out_of_scope").length,covered=units.filter(x=>x.status==="covered").length;
    const coverage=eligible?covered/eligible:0;
    return {ok:true,runStatus:runStatus==="complete"&&findingsAll.length===0?"complete":"incomplete",
        coverage:{total:units.length,covered,outOfScope:units.filter(x=>x.status==="out_of_scope").length,ratio:Number(coverage.toFixed(4))},
        findingCounts:Object.fromEntries(["confirmed","needs_validation","rejected"].map(s=>[s,findings.filter(x=>x.status===s).length])),
        findings:findingsAll,valid:findingsAll.length===0,
        limitation:"Kiểm tra tính nhất quán của ledger và provenance đã khai báo; không thực hiện security audit, kiểm chứng exploit hay chạy code trong sandbox."};
}

export function reviewArchitecture({modules=[],layerOrder=[],decision=null}={}) {
    if(!Array.isArray(modules)||modules.length>2000||!Array.isArray(layerOrder)||layerOrder.length>100)throw new TypeError("modules and layerOrder must be bounded arrays");
    const ids=new Set(),normalized=[];
    for(const [i,m] of modules.entries()){
        if(!record(m)||!text(m.id)||ids.has(m.id))throw new TypeError("modules require unique ids");
        ids.add(m.id);
        const imports=Array.isArray(m.imports)?[...new Set(m.imports.filter(x=>typeof x==="string"))]:[];
        normalized.push({...m,imports});
    }
    const byId=new Map(normalized.map(x=>[x.id,x]));
    const findings=[],reverse=new Map(normalized.map(x=>[x.id,[]]));
    for(const m of normalized)for(const dep of m.imports){
        if(!byId.has(dep)){findings.push({module:m.id,code:"IMPORT_TARGET_NOT_IN_INVENTORY",dependency:dep});continue;}
        reverse.get(dep).push(m.id);
    }
    const graph=mapDependencies({tasks:normalized.map(m=>({id:m.id,dependsOn:m.imports.filter(id=>byId.has(id))}))});
    if(graph.code==="DEPENDENCY_CYCLE")findings.push({code:"MODULE_IMPORT_CYCLE",modules:graph.cyclic});
    for(const m of normalized){
        const rank=layerOrder.indexOf(m.layer);
        for(const dep of m.imports){const target=byId.get(dep);if(!target)continue;const depRank=layerOrder.indexOf(target.layer);
            if(rank>=0&&depRank>=0&&depRank>rank)findings.push({module:m.id,dependency:dep,code:"LAYER_DEPENDENCY_VIOLATION",from:m.layer,to:target.layer});}
    }
    const metrics=normalized.map(m=>({id:m.id,layer:m.layer||null,importCount:m.imports.length,fanIn:reverse.get(m.id).length,
        lines:Number.isFinite(m.lines)?m.lines:null,responsibilities:Array.isArray(m.responsibilities)?m.responsibilities.length:null,
        changeCount:Number.isFinite(m.changeCount)?m.changeCount:null}));
    findings.push(...metrics.filter(x=>x.importCount>=8).map(x=>({id:x.id,code:"HIGH_FAN_OUT",count:x.importCount})));
    const diagram=["flowchart TD",...normalized.flatMap(m=>m.imports.filter(id=>byId.has(id)).map(dep=>"  "+JSON.stringify(m.id)+" --> "+JSON.stringify(dep)))].join("\n");
    const adr=record(decision)?{title:text(decision.title)||"Architecture decision",status:text(decision.status)||"proposed",
        context:text(decision.context)||"[context not supplied]",decision:text(decision.decision)||"[decision not supplied]",
        consequences:text(decision.consequences)||"[consequences not supplied]",alternatives:Array.isArray(decision.alternatives)?decision.alternatives:[]} : null;
    return {ok:true,moduleCount:normalized.length,metrics,findings,diagram,adr,
        limitation:"Architecture checks use caller-supplied module/import/layer metadata. Coupling heuristics are not architecture proof; no repository filesystem or dynamic import graph is scanned."};
}

export function prioritizeTechnicalDebt({items=[],framework="cost-of-delay",teamMultiplier=1,sprintCount=1,capacityPerSprint=null,snapshots=[]}={}) {
    if(!Array.isArray(items)||items.length>5000||!Array.isArray(snapshots)||snapshots.length>100)throw new TypeError("items and snapshots must be bounded arrays");
    if(!["cost-of-delay","wsjf","rice"].includes(framework))throw new TypeError("unsupported prioritization framework");
    if(!Number.isFinite(teamMultiplier)||teamMultiplier<=0||!Number.isFinite(sprintCount)||sprintCount<1)throw new TypeError("invalid teamMultiplier or sprintCount");
    const rows=items.map(item=>{
        if(!record(item)||!text(item.id)||!text(item.description)||!Number.isFinite(item.effort)||item.effort<=0)throw new TypeError("debt item requires id, description and positive effort");
        const impact=Number(item.impact),frequency=Number(item.frequency);
        const missing=["impact","frequency"].filter(k=>!Number.isFinite(Number(item[k]))||Number(item[k])<=0);
        const costOfDelay=missing.length?null:impact*frequency*teamMultiplier*sprintCount;
        let score=costOfDelay===null?null:costOfDelay/item.effort;
        if(framework==="rice"){
            const absent=["reach","confidence"].filter(k=>!Number.isFinite(item[k])||item[k]<=0);
            score=absent.length?null:(item.reach*impact*item.confidence)/item.effort;
        }
        return {id:item.id,description:item.description,category:item.category||"unspecified",severity:item.severity||"unspecified",
            effort:item.effort,costOfDelay,score:score===null?null:Number(score.toFixed(3)),missingInputs:missing,
            evidence:text(item.evidence)||null,owner:text(item.owner)||null};
    }).sort((a,b)=>(b.score??-1)-(a.score??-1));
    const capacityPlan=Number.isFinite(capacityPerSprint)&&capacityPerSprint>0?(()=>{let left=capacityPerSprint,sprint=1;return rows.filter(x=>x.score!==null).map(x=>{if(x.effort>left){sprint++;left=capacityPerSprint;}left-=x.effort;return {id:x.id,sprint};});})():[];
    const trend=snapshots.length>=2?{first:snapshots[0].count,last:snapshots.at(-1).count,delta:Number(snapshots.at(-1).count)-Number(snapshots[0].count)}:null;
    return {ok:true,framework,items:rows,capacityPlan,trend,
        limitation:"Scoring depends on subjective inputs from the caller. It does not scan source files or prove that an item is technical debt."};
}

export function evaluateTechnologyOptions({candidates=[],criteria=[],weights={},margin=5}={}) {
    if(!Array.isArray(candidates)||candidates.length<2||candidates.length>50||!Array.isArray(criteria)||criteria.length===0||criteria.length>30)throw new TypeError("at least two candidates and bounded criteria are required");
    if(!record(weights)||!Number.isFinite(margin)||margin<0||margin>50)throw new TypeError("invalid weights or margin");
    const totalWeight=criteria.reduce((sum,key)=>sum+(Number.isFinite(weights[key])&&weights[key]>0?weights[key]:0),0);
    if(totalWeight<=0)throw new TypeError("positive criterion weights are required");
    const scored=candidates.map(candidate=>{
        if(!record(candidate)||!text(candidate.name)||!record(candidate.scores)||!record(candidate.evidence))throw new TypeError("candidate requires name, scores and evidence");
        const missing=criteria.filter(key=>!Number.isFinite(candidate.scores[key])||candidate.scores[key]<0||candidate.scores[key]>100||!text(candidate.evidence[key]));
        const score=missing.length?null:criteria.reduce((sum,key)=>sum+candidate.scores[key]*weights[key],0)/totalWeight;
        const costs=["initialCost","annualOperationalCost","annualScalingCost","annualProductivityCost"];
        const tco=costs.every(key=>Number.isFinite(candidate[key])&&candidate[key]>=0)
            ?candidate.initialCost+5*(candidate.annualOperationalCost+candidate.annualScalingCost+candidate.annualProductivityCost):null;
        return {name:candidate.name,score:score===null?null:Number(score.toFixed(2)),missingEvidence:missing,tco5Year:tco,
            evidence:Object.fromEntries(criteria.filter(key=>text(candidate.evidence[key])).map(key=>[key,text(candidate.evidence[key])]))};
    }).sort((a,b)=>(b.score??-1)-(a.score??-1));
    const eligible=scored.filter(x=>x.score!==null),lead=eligible[0]||null,runner=eligible[1]||null;
    const verdict=!lead?"UNSUPPORTED":!runner||lead.score-runner.score>=margin?"CLEAR":"TOO_CLOSE";
    return {ok:true,candidates:scored,verdict,recommended:verdict==="CLEAR"?lead.name:null,scoreMargin:lead&&runner?Number((lead.score-runner.score).toFixed(2)):null,
        limitation:"Không truy cập dữ liệu live; mọi điểm và chi phí đến từ người gọi. Không đưa ra kết luận nếu thiếu score hoặc evidence ở bất kỳ criterion nào."};
}


export function auditSkillPackage({skillMarkdown,relatedSkills=[]}={}) {
    if(!text(skillMarkdown)||!Array.isArray(relatedSkills)||relatedSkills.length>500)throw new TypeError("skillMarkdown and bounded relatedSkills are required");
    const source=String(skillMarkdown),lines=source.split("\n"),findings=[];
    if(lines[0]?.trim()!=="---")findings.push({code:"FRONTMATTER_MISSING",severity:"error"});
    const close=lines.indexOf("---",1),front=close>0?lines.slice(1,close).join("\n"):"";
    for(const key of ["name","description","license"])if(!new RegExp("^"+key+"\\s*:", "m").test(front))findings.push({code:"FRONTMATTER_FIELD_MISSING",field:key,severity:"error"});
    const name=front.match(/^name:\s*([a-z0-9-]+)\s*$/m)?.[1]||null;
    const descLine=front.match(/^description:\s*(.*)$/m)?.[1]||"";
    const descBlock=front.match(/^description:\s*(?:[>|]-?\s*)?([\s\S]*?)(?=\n[a-z][a-z0-9_-]*:|$)/m)?.[1]||descLine;
    const description=descBlock.replace(/^[>|]-?\s*/u,"").replace(/\n\s+/gu," ").trim()||descLine.trim();
    if(description.length>240)findings.push({code:"DESCRIPTION_TOO_LONG",length:description.length,limit:240,severity:"error"});
    if(!/use when/iu.test(description))findings.push({code:"ACTIVATION_TRIGGER_MISSING",severity:"error"});
    if(lines.length>500)findings.push({code:"SKILL_DOCUMENT_TOO_LONG",lineCount:lines.length,severity:"warning"});
    if(!/^##\s+When to Use/im.test(source))findings.push({code:"WHEN_TO_USE_SECTION_MISSING",severity:"warning"});
    if(!/^##\s+Scope|^##\s+Limitations/im.test(source))findings.push({code:"SCOPE_BOUNDARY_MISSING",severity:"warning"});
    const tokens=value=>new Set(String(value||"").toLocaleLowerCase("en").split(/[^a-z0-9]+/u).filter(x=>x.length>2));
    const current=tokens(description),collisions=[];
    for(const item of relatedSkills){if(!record(item)||!text(item.name)||!text(item.description))continue;
        const other=tokens(item.description),intersection=[...current].filter(x=>other.has(x)).length,union=new Set([...current,...other]).size;
        const overlap=union?intersection/union:0;if(overlap>=.5)collisions.push({name:item.name,overlap:Number(overlap.toFixed(3))});}
    if(collisions.length)findings.push({code:"DESCRIPTION_COLLISION",collisions});
    return {ok:true,name,description,descriptionLength:description.length,lineCount:lines.length,findings,
        valid:!findings.some(x=>x.severity==="error"),
        limitation:"Linter follows a subset of frontmatter/description rules. It does not execute package scripts, verify every reference path or prove activation behavior."};
}

export function auditTestQuality({testSource="",lcov="",threshold=80,phase=null,status=null,implementationSource="",beforeMetric=null,afterMetric=null}={}) {
    if(!text(testSource)&&!text(lcov)&&!phase)throw new TypeError("testSource, lcov or phase is required");
    if(!Number.isFinite(threshold)||threshold<0||threshold>100)throw new TypeError("threshold must be 0..100");
    const findings=[],lines=String(testSource||"").split("\n"),starts=[];
    lines.forEach((line,i)=>{if(/\b(?:it|test)\s*\(/u.test(line))starts.push(i);});
    starts.forEach((start,index)=>{
        const end=starts[index+1]??lines.length,body=lines.slice(start,end),name=body[0].match(/\b(?:it|test)\s*\(\s*["'\x60]([^"'\x60]+)/u)?.[1]||"";
        if(!body.some(line=>/\b(?:expect|assert|should)\s*\(/u.test(line)))findings.push({line:start+1,code:"TEST_WITHOUT_ASSERTION",severity:"high"});
        if(/\bwaitForTimeout\s*\(|\bsleep\s*\(/u.test(body.join("\n")))findings.push({line:start+1,code:"FIXED_SLEEP_IN_TEST",severity:"medium"});
        if(/^(test|it)\s*\d*$/iu.test(name.trim()))findings.push({line:start+1,code:"VAGUE_TEST_NAME",severity:"low"});
        if((body.join("\n").match(/\bexpect\s*\(/gu)||[]).length>5)findings.push({line:start+1,code:"ASSERTION_ROULETTE",severity:"low"});
    });
    const coverage=[];
    if(lcov){let current=null,lf=0,lh=0;
        for(const line of String(lcov).split("\n")){
            if(line.startsWith("SF:")){if(current)coverage.push({file:current,found:lf,hit:lh,percent:lf?Number((lh/lf*100).toFixed(2)):0});current=line.slice(3);lf=0;lh=0;}
            else if(line.startsWith("LF:"))lf=Number(line.slice(3))||0;else if(line.startsWith("LH:"))lh=Number(line.slice(3))||0;
        }
        if(current)coverage.push({file:current,found:lf,hit:lh,percent:lf?Number((lh/lf*100).toFixed(2)):0});
        for(const file of coverage)if(file.percent<threshold)findings.push({file:file.file,code:"COVERAGE_BELOW_THRESHOLD",percent:file.percent,threshold,severity:"medium"});
    }
    let phaseResult=null;
    if(phase){
        if(!["red","green","refactor"].includes(phase))throw new TypeError("phase must be red, green or refactor");
        const hasAssertion=/\b(?:expect|assert|should)\s*\(/u.test(testSource);
        phaseResult=phase==="red"?{complete:hasAssertion&&status==="failed",reason:"RED requires an assertion-bearing test that failed for the expected reason."}
            :phase==="green"?{complete:hasAssertion&&status==="passed"&&text(implementationSource).length>0,reason:"GREEN requires passing assertions and an implementation."}
            :{complete:status==="passed"&&Number.isFinite(beforeMetric)&&Number.isFinite(afterMetric)&&afterMetric<=beforeMetric,reason:"REFACTOR requires passing tests and no measured regression."};
        if(!phaseResult.complete)findings.push({code:"TDD_PHASE_INCOMPLETE",phase});
    }
    return {ok:true,testCount:starts.length,coverage,phase:phaseResult,findings,
        limitation:"Heuristic test parsing and LCOV line coverage only; does not run tests, parse arbitrary framework ASTs or prove semantic branch coverage."};
}


export function auditCodeTour({stops=[],anchors=[],minWhyRatio=.8}={}) {
    if(!Array.isArray(stops)||stops.length>100||!Array.isArray(anchors)||anchors.length>5000)throw new TypeError("stops and anchors must be bounded arrays");
    if(!Number.isFinite(minWhyRatio)||minWhyRatio<0||minWhyRatio>1)throw new TypeError("minWhyRatio must be 0..1");
    const anchorMap=new Map(anchors.filter(a=>record(a)&&text(a.id)).map(a=>[a.id,a]));
    const findings=[],seen=new Set(),rows=stops.map((stop,index)=>{
        if(!record(stop)||!text(stop.id)||seen.has(stop.id))throw new TypeError("each tour stop requires a unique id");
        seen.add(stop.id);
        const missing=["title","anchor","note","question","gotcha"].filter(k=>!text(stop[k]));
        if(missing.length)findings.push({stopId:stop.id,code:"STOP_FIELDS_MISSING",fields:missing});
        const note=text(stop.note),words=note?note.split(/\s+/u).length:0;
        const why=/\b(because|therefore|so that|rather than|instead of|trade-?off|để|vì|do đó|thay vì|nhằm)\b/iu.test(note);
        if(words<20)findings.push({stopId:stop.id,code:"WHY_NOTE_TOO_SHORT",words,minimum:20});
        if(!why)findings.push({stopId:stop.id,code:"WHY_NOTE_LACKS_CAUSAL_REASON"});
        const anchor=anchorMap.get(stop.anchor);
        if(anchorMap.size&&!anchor)findings.push({stopId:stop.id,code:"ANCHOR_NOT_FOUND",anchor:stop.anchor});
        if(anchor?.status&&anchor.status!=="current")findings.push({stopId:stop.id,code:"ANCHOR_DRIFT",anchor:stop.anchor,status:anchor.status});
        return {order:index+1,id:stop.id,title:text(stop.title),anchor:text(stop.anchor),note,question:text(stop.question),gotcha:text(stop.gotcha),wordCount:words,why};
    });
    const whyRatio=rows.length?rows.filter(x=>x.why&&x.wordCount>=20).length/rows.length:0;
    if(whyRatio<minWhyRatio)findings.push({code:"WHY_RATIO_BELOW_THRESHOLD",whyRatio:Number(whyRatio.toFixed(3)),minimum:minWhyRatio});
    return {ok:true,stopCount:rows.length,whyRatio:Number(whyRatio.toFixed(3)),stops:rows,findings,
        valid:rows.length>0&&!findings.length,
        markdown:["# Code Tour",...rows.flatMap(s=>["## "+s.order+". "+s.title,"Anchor: "+s.anchor,s.note,"Question: "+s.question,"Gotcha: "+s.gotcha])].join("\n"),
        limitation:"Kiểm tra cấu trúc tour và anchors được truyền vào. Không quét filesystem hay resolve symbol tự động; freshness phụ thuộc dữ liệu anchors của caller."};
}

export function buildOnboardingGuide({projectName,readme="",stack={},commands={},environment=[],entryPoints=[],layers=[],keyFiles=[],setupChecks=[],audience="engineer"}={}) {
    if(!text(projectName))throw new TypeError("projectName is required");
    if(!["junior","senior","contractor","engineer"].includes(audience))throw new TypeError("unsupported audience");
    for(const [name,value] of [["environment",environment],["entryPoints",entryPoints],["layers",layers],["keyFiles",keyFiles],["setupChecks",setupChecks]])
        if(!Array.isArray(value)||value.length>1000)throw new TypeError(name+" must be a bounded array");
    const findings=[],todo=[];
    const field=(value,label)=>{if(!text(value)){todo.push(label);return "[TODO: confirm "+label+"]";}return text(value);};
    const stackText=Object.entries(stack).map(([k,v])=>"- "+k+": "+(text(v)||"[not detected]")).join("\n")||"- [Stack not supplied]";
    const commandsText=Object.entries(commands).map(([k,v])=>"- "+k+": "+(text(v)||"TODO")).join("\n")||"- Install/run/test commands not supplied.";
    const envRows=environment.map(x=>record(x)?{name:text(x.name),required:x.required!==false,description:text(x.description)||"[description not supplied]"}:{name:text(x),required:true,description:"[description not supplied]"});
    for(const env of envRows)if(!env.name)findings.push({code:"ENVIRONMENT_KEY_MISSING"});
    const keyRows=keyFiles.map(x=>{if(!record(x)||!text(x.path))throw new TypeError("keyFiles need path and rationale");
        if(!text(x.why))findings.push({code:"KEY_FILE_WHY_MISSING",path:x.path});
        return {path:x.path,role:text(x.role)||"unspecified",why:text(x.why)||"[why not supplied]",risk:text(x.modificationRisk)||"not supplied"};});
    const checks=setupChecks.map(x=>{if(!record(x)||!text(x.name)||!["pass","warn","fail","unknown"].includes(x.status))throw new TypeError("invalid setup check");return {...x};});
    const failed=checks.filter(x=>x.status==="fail");
    const markdown=[
        "# Onboarding — "+text(projectName),"Audience: "+audience,
        "## Project overview",text(readme)||field("","README summary"),
        "## Technology stack",stackText,
        "## Architecture and layers",layers.length?layers.map(x=>"- "+(record(x)?text(x.name)+" — "+text(x.role):text(x))).join("\n"):"- [TODO: map actual architectural boundaries]",
        "## Entry points",entryPoints.length?entryPoints.map(x=>"- "+(record(x)?text(x.path)+" — "+text(x.purpose):text(x))).join("\n"):"- [TODO: verify application entry points]",
        "## Key files",keyRows.map(x=>"- "+x.path+" ("+x.role+") — "+x.why+"; change risk: "+x.risk).join("\n")||"- [TODO: identify key files]",
        "## Setup and verification",commandsText,
        "## Environment variables",envRows.map(x=>"- "+x.name+" ("+(x.required?"required":"optional")+") — "+x.description).join("\n")||"- [TODO: inspect environment usage]",
        "## Setup checks",checks.map(x=>"- ["+(x.status==="pass"?"x":" ")+"] "+x.name+": "+(text(x.detail)||x.status)).join("\n")||"- [TODO: run setup validation]",
        "## Known gaps",todo.length?todo.map(x=>"- "+x):"- No generated TODO markers from missing core metadata.",
        "## Setup blockers",failed.map(x=>"- "+x.name+": "+(text(x.fix)||"needs owner follow-up")).join("\n")||"- None declared."
    ].join("\n\n");
    return {ok:true,projectName:text(projectName),audience,stack,commands,environment:envRows,keyFiles:keyRows,setupChecks:checks,
        todoCount:todo.length,blockerCount:failed.length,findings,markdown,
        limitation:"Chỉ tổng hợp dữ kiện cấu trúc do caller cung cấp. Không tự đọc repo, chạy setup command hay xác minh stack/owner thực tế."};
}

export function auditDataQuality({rows=[],checks=[],baselineSchema=null,currentSchema=null,freshness={}}={}) {
    if(!Array.isArray(rows)||rows.length>100000||!Array.isArray(checks)||checks.length>1000)throw new TypeError("rows and checks must be bounded arrays");
    const findings=[],results=[];
    const valueAt=(row,path)=>String(path||"").split(".").reduce((v,k)=>v&&typeof v==="object"?v[k]:undefined,row);
    for(const [index,check] of checks.entries()){
        if(!record(check)||!text(check.type))throw new TypeError("each DQ check needs a type");
        const type=check.type,field=text(check.field),values=field?rows.map(row=>valueAt(row,field)):[],nonnull=values.filter(v=>v!==null&&v!==undefined&&v!=="");
        let failed=false,detail={};
        if(type==="not_null"){
            const rate=rows.length?1-nonnull.length/rows.length:0;failed=rate>Number(check.threshold??0);
            detail={nullCount:rows.length-nonnull.length,nullRate:Number(rate.toFixed(4)),threshold:Number(check.threshold??0)};
        } else if(type==="unique"){
            const counts=new Map();nonnull.forEach(v=>counts.set(String(v),(counts.get(String(v))||0)+1));
            const duplicates=[...counts].filter(([,n])=>n>1).map(([v])=>v);
            failed=duplicates.length>0;detail={duplicateCount:duplicates.length,duplicateSamples:duplicates.slice(0,20)};
        } else if(type==="accepted_values"){
            if(!Array.isArray(check.values)||!check.values.length)throw new TypeError("accepted_values requires values");
            const allowed=new Set(check.values.map(String)),invalid=nonnull.filter(v=>!allowed.has(String(v)));
            failed=invalid.length>0;detail={invalidCount:invalid.length,samples:invalid.slice(0,10)};
        } else if(type==="matches_regex"){
            let regex;try{regex=new RegExp(check.regex);}catch{throw new TypeError("invalid regex in DQ check");}
            const invalid=nonnull.filter(v=>!regex.test(String(v)));failed=invalid.length>0;detail={invalidCount:invalid.length,samples:invalid.slice(0,10)};
        } else if(type==="between"){
            const invalid=nonnull.filter(v=>!Number.isFinite(Number(v))||(Number.isFinite(check.min)&&Number(v)<check.min)||(Number.isFinite(check.max)&&Number(v)>check.max));
            failed=invalid.length>0;detail={invalidCount:invalid.length,min:check.min??null,max:check.max??null};
        } else if(type==="row_count_between"){
            failed=rows.length<(check.min??0)||rows.length>(check.max??Infinity);detail={rowCount:rows.length,min:check.min??0,max:check.max??null};
        } else if(type==="length_between"){
            const invalid=nonnull.filter(v=>String(v).length<(check.min_len??0)||String(v).length>(check.max_len??Infinity));
            failed=invalid.length>0;detail={invalidCount:invalid.length};
        } else if(type==="reference_exists"){
            if(!Array.isArray(check.reference_values))throw new TypeError("reference_exists requires reference_values");
            const allowed=new Set(check.reference_values.map(String)),invalid=nonnull.filter(v=>!allowed.has(String(v)));
            failed=invalid.length>0;detail={invalidCount:invalid.length,samples:invalid.slice(0,10)};
        } else if(type==="freshness"){
            const times=nonnull.map(v=>Date.parse(v)).filter(Number.isFinite),newest=times.length?Math.max(...times):null;
            const now=Number.isFinite(check.now)?check.now:Date.now(),age=newest===null?Infinity:(now-newest)/60000;
            failed=age>Number(check.max_age_min);detail={ageMinutes:Number.isFinite(age)?Number(age.toFixed(2)):null,maxAgeMinutes:check.max_age_min};
        } else throw new TypeError("unsupported DQ check type: "+type);
        const result={index,type,field:field||null,passed:!failed,...detail};results.push(result);
        if(failed)findings.push({index,code:"DATA_QUALITY_CHECK_FAILED",...result,severity:check.severity||"medium"});
    }
    let schemaDrift=[];
    if(baselineSchema!==null||currentSchema!==null){
        if(!Array.isArray(baselineSchema)||!Array.isArray(currentSchema))throw new TypeError("schema drift requires baselineSchema and currentSchema arrays");
        const base=new Map(baselineSchema.filter(x=>record(x)&&text(x.name)).map(x=>[x.name,x]));
        const cur=new Map(currentSchema.filter(x=>record(x)&&text(x.name)).map(x=>[x.name,x]));
        for(const [name,old] of base){const now=cur.get(name);if(!now)schemaDrift.push({column:name,change:"removed",severity:"high"});
            else for(const key of ["type","nullable","ordinal"])if(old[key]!==undefined&&now[key]!==old[key])schemaDrift.push({column:name,change:"modified",field:key,from:old[key],to:now[key],severity:key==="type"?"high":"medium"});}
        for(const [name,now] of cur)if(!base.has(name))schemaDrift.push({column:name,change:"added",to:now,severity:"low"});
    }
    if(freshness&&text(freshness.field)){
        const values=rows.map(row=>valueAt(row,freshness.field)).map(Date.parse).filter(Number.isFinite),newest=values.length?Math.max(...values):null;
        const now=Number.isFinite(freshness.now)?freshness.now:Date.now(),age=newest===null?null:(now-newest)/60000;
        if(age===null||age>Number(freshness.maxAgeMinutes))findings.push({code:"FRESHNESS_SLA_BREACH",field:freshness.field,ageMinutes:age,maxAgeMinutes:freshness.maxAgeMinutes});
    }
    return {ok:true,rowCount:rows.length,checkCount:checks.length,passedChecks:results.filter(x=>x.passed).length,results,findings,schemaDrift,
        dimensions:["completeness","accuracy","consistency","freshness","validity","uniqueness"],
        limitation:"Rule-based checks run only on supplied in-memory rows and schema snapshots. Accuracy against reality requires a verified source of truth; no warehouse or live pipeline is queried."};
}

export function analyzeModuleDepth({modules=[],designs=[],minDepthRatio=5}={}) {
    if(!Array.isArray(modules)||modules.length>3000||!Array.isArray(designs)||designs.length>100)throw new TypeError("modules and designs must be bounded arrays");
    const rows=modules.map(m=>{
        if(!record(m)||!text(m.id))throw new TypeError("each module requires id");
        const exports=Array.isArray(m.exports)?m.exports.length:Number(m.exports)||0;
        const implementationLines=Number(m.implementationLines)||0,forwardedCalls=Number(m.forwardedCalls)||0;
        const ratio=exports?Number((implementationLines/exports).toFixed(2)):implementationLines;
        const forwardingShare=implementationLines?forwardedCalls/implementationLines:0;
        return {id:m.id,exports,implementationLines,callers:Number(m.callers)||0,forwardingShare:Number(forwardingShare.toFixed(3)),
            depthRatio:ratio,changeFrequency:Number(m.changeFrequency)||0,leakyImports:Array.isArray(m.privateImports)?m.privateImports.length:0,
            labels:[...(ratio<minDepthRatio?["shallow"]:[]),...(forwardingShare>.5?["pass-through"]:[]),...((m.privateImports||[]).length?["leaky"]:[])]};
    });
    const ranked=rows.map(x=>({...x,opportunityScore:Number(((x.changeFrequency+1)*(x.labels.length+1)*Math.max(1,x.callers+1)/(x.exports+1)).toFixed(2))}))
        .sort((a,b)=>b.opportunityScore-a.opportunityScore);
    const interfaceReviews=designs.map((d,index)=>{
        if(!record(d)||!text(d.name)||!Array.isArray(d.operations)||!Array.isArray(d.dependencies))throw new TypeError("interface design requires name, operations and dependencies");
        const findings=[];
        if(d.operations.length>8)findings.push("large-public-surface");
        if(d.dependencies.length>6)findings.push("high-dependency-count");
        if(d.operations.some(op=>!record(op)||!text(op.name)||!text(op.behavior)))findings.push("operation-contract-incomplete");
        return {index,name:d.name,operationCount:d.operations.length,dependencyCount:d.dependencies.length,
            hidesComplexity:d.operations.some(op=>record(op)&&text(op.behavior)),findings,tradeoffs:text(d.tradeoffs)||null};
    });
    return {ok:true,modules:rows,rankedCandidates:ranked.filter(x=>x.labels.length).slice(0,10),interfaceReviews,
        limitation:"Module-depth and opportunity figures are heuristics based on declared counts, not AST or runtime measurements. Interface reviews do not verify caller compatibility."};
}


function normalizeHexColor(value) {
    if(typeof value!=="string")return null;
    const m=value.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/iu);if(!m)return null;
    let h=m[1];if(h.length===3)h=[...h].map(ch=>ch+ch).join("");
    return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
}
function colorContrastRatio(foreground,background) {
    const a=normalizeHexColor(foreground),b=normalizeHexColor(background);if(!a||!b)return null;
    const lum=x=>.2126*x[0]+.7152*x[1]+.0722*x[2],la=lum(a),lb=lum(b);
    return (Math.max(la,lb)+.05)/(Math.min(la,lb)+.05);
}
export function auditDesignTokens({tokens={},usages=[],pairs=[],html=[]}={}) {
    if(!record(tokens)||!Array.isArray(usages)||usages.length>10000||!Array.isArray(pairs)||pairs.length>1000||!Array.isArray(html)||html.length>1000)throw new TypeError("invalid design audit inputs");
    const findings=[],tokenNames=new Set(Object.keys(tokens));
    for(const [name,value] of Object.entries(tokens))if(typeof value!=="string"||!normalizeHexColor(value))findings.push({code:"TOKEN_COLOR_INVALID",token:name,value});
    for(const usage of usages){
        if(!record(usage)||!text(usage.file)||!text(usage.value))continue;
        if(!Object.values(tokens).includes(usage.value))findings.push({file:usage.file,code:"UNMANAGED_COLOR_VALUE",value:usage.value});
    }
    const contrast=pairs.map(pair=>{
        if(!record(pair)||!text(pair.foreground)||!text(pair.background))throw new TypeError("contrast pairs require foreground and background");
        const ratio=colorContrastRatio(pair.foreground,pair.background),large=pair.largeText===true,threshold=large?3:4.5;
        const passed=ratio!==null&&ratio>=threshold;
        if(!passed)findings.push({code:"CONTRAST_BELOW_AA",foreground:pair.foreground,background:pair.background,ratio,required:threshold});
        return {foreground:pair.foreground,background:pair.background,ratio:ratio===null?null:Number(ratio.toFixed(2)),required:threshold,passed};
    });
    for(const [i,source] of html.entries()){
        if(typeof source!=="string")continue;
        for(const match of source.matchAll(/#[0-9a-f]{3,8}\b/giu))if(!Object.values(tokens).includes(match[0]))findings.push({sourceIndex:i,code:"INLINE_COLOR_NOT_IN_TOKENS",value:match[0]});
        if(/<img\b(?![^>]*\balt\s*=)[^>]*>/iu.test(source))findings.push({sourceIndex:i,code:"IMAGE_ALT_MISSING"});
    }
    const severe=findings.some(x=>x.code==="CONTRAST_BELOW_AA"||x.code==="IMAGE_ALT_MISSING");
    return {ok:true,tokenCount:tokenNames.size,contrast,findings,grade:severe?"C":findings.length?"B":"A",
        limitation:"Static token and hex contrast audit only. Does not compute CSS cascade, gradients, opacity, image contrast or full UI design quality."};
}

export function auditDocumentationDrift({documents=[],availablePaths=[],currentSymbols=[],asOf=null,warningDays=90,criticalDays=180}={}) {
    if(!Array.isArray(documents)||documents.length>5000||!Array.isArray(availablePaths)||!Array.isArray(currentSymbols))throw new TypeError("documents, paths and symbols must be arrays");
    const paths=new Set(availablePaths),symbols=new Set(currentSymbols),findings=[],reports=[];
    const today=asOf||new Date().toISOString().slice(0,10),now=Date.parse(today+"T00:00:00Z");
    if(!Number.isFinite(now))throw new TypeError("asOf must be YYYY-MM-DD");
    for(const doc of documents){
        if(!record(doc)||!text(doc.path)||typeof doc.content!=="string")throw new TypeError("each document requires path and content");
        const links=[...doc.content.matchAll(/\[[^\]]*\]\(([^)]+)\)/gu)].map(x=>x[1]).filter(x=>!/^https?:\/\//iu.test(x)&&!x.startsWith("#"));
        const broken=links.filter(x=>!paths.has(x));
        for(const link of broken)findings.push({path:doc.path,code:"BROKEN_LOCAL_LINK",target:link});
        const refs=[...doc.content.matchAll(/\x60([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?)\x60/gu)].map(x=>x[1]);
        const staleRefs=refs.filter(x=>/^[A-Za-z_$][\w$]*$/u.test(x)&&!symbols.has(x)&&x.length>3).slice(0,30);
        for(const ref of staleRefs)findings.push({path:doc.path,code:"POSSIBLY_STALE_SYMBOL_REFERENCE",symbol:ref});
        let ageDays=null;
        if(doc.lastReviewed){ageDays=(now-Date.parse(doc.lastReviewed+"T00:00:00Z"))/86400000;
            if(!Number.isFinite(ageDays)||ageDays<0)findings.push({path:doc.path,code:"REVIEW_DATE_INVALID"});
            else if(ageDays>criticalDays)findings.push({path:doc.path,code:"DOCUMENT_CRITICALLY_STALE",ageDays});
            else if(ageDays>warningDays)findings.push({path:doc.path,code:"DOCUMENT_STALE_WARNING",ageDays});}
        else findings.push({path:doc.path,code:"REVIEW_DATE_MISSING"});
        reports.push({path:doc.path,localLinkCount:links.length,brokenLinkCount:broken.length,staleSymbolCandidates:staleRefs,ageDays});
    }
    return {ok:true,documentCount:reports.length,findings,reports,
        limitation:"Dò link và code symbol theo danh sách do caller cung cấp; không truy cập git history, parser ngôn ngữ hoặc xác minh ngữ nghĩa tài liệu."};
}

export function lintDomainGlossary({terms=[],documents=[],decisions=[]}={}) {
    if(!Array.isArray(terms)||terms.length>5000||!Array.isArray(documents)||documents.length>5000||!Array.isArray(decisions)||decisions.length>1000)throw new TypeError("glossary inputs must be bounded arrays");
    const findings=[],canonical=new Map(),normalized=[];
    for(const [i,term] of terms.entries()){
        if(!record(term)||!text(term.term)||!text(term.definition))throw new TypeError("each glossary term requires term and definition");
        const key=text(term.term).toLocaleLowerCase("vi");
        if(canonical.has(key))findings.push({index:i,code:"DUPLICATE_CANONICAL_TERM",term:term.term});
        else canonical.set(key,term);
        if(!text(term.owner))findings.push({index:i,code:"TERM_OWNER_MISSING",term:term.term});
        const aliases=Array.isArray(term.avoid)?term.avoid.filter(x=>typeof x==="string"): [];
        normalized.push({...term,aliases});
    }
    for(const term of normalized)for(const alias of term.aliases){
        if(canonical.has(alias.toLocaleLowerCase("vi")))findings.push({term:term.term,alias,code:"ALIAS_COLLIDES_WITH_CANONICAL"});
        const escaped=alias.split("").map(ch=>"-\\^$*+?.()|[]{}".includes(ch)?"\\"+ch:ch).join("");
        const regex=new RegExp("(^|[^\\p{L}\\p{N}_])"+escaped+"(?=$|[^\\p{L}\\p{N}_])","giu");
        for(const doc of documents){if(typeof doc?.content!=="string")continue;
            const matches=[...doc.content.matchAll(regex)];if(matches.length)findings.push({path:doc.path||null,term:term.term,alias,code:"BANNED_ALIAS_USED",count:matches.length});}
    }
    const adrIds=new Set();
    for(const d of decisions){if(!record(d)||!text(d.id)||!/^ADR-\d{3,}$/u.test(d.id))findings.push({code:"ADR_ID_INVALID",id:d?.id||null});
        else if(adrIds.has(d.id))findings.push({code:"ADR_ID_DUPLICATE",id:d.id});else adrIds.add(d.id);
        if(record(d)&&(!text(d.status)||!text(d.context)||!text(d.decision)||!text(d.consequences)))findings.push({code:"ADR_FIELDS_MISSING",id:d.id||null});}
    return {ok:true,termCount:normalized.length,decisionCount:decisions.length,findings,
        limitation:"Lint thuật ngữ và cấu trúc dựa trên glossary, tài liệu và ADR caller cung cấp; không suy ra domain semantics tự động."};
}

export function auditGitCommandSafety({commands=[],branch="main",protectedBranches=["main","master","develop","trunk","production","prod"],allowForceWithLeaseOnFeature=true}={}) {
    if(!Array.isArray(commands)||commands.length>1000||!Array.isArray(protectedBranches)||protectedBranches.length>100)throw new TypeError("commands and protectedBranches must be bounded arrays");
    const findings=[];
    const rules=[
        {id:"GIT_RESET_HARD",severity:"critical",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}\breset\b(?:(?!&&|\|\||;).){0,60}--hard\b/iu,reason:"Discards uncommitted work.",safe:"Inspect git status/diff and use a targeted restore only after backup."},
        {id:"GIT_CLEAN_FORCE",severity:"critical",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}\bclean\b(?:(?!&&|\|\||;).{0,30})-[a-z]*f/iu,reason:"Deletes untracked files, potentially irrecoverably.",safe:"Preview with git clean -n and remove named paths only."},
        {id:"GIT_BRANCH_DELETE_FORCE",severity:"high",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}\bbranch\s+-[a-z]*D\b/iu,reason:"Force-deletes a branch.",safe:"Check merge/reflog state and use a normal delete only when safe."},
        {id:"GIT_PUSH_FORCE",severity:"critical",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}\bpush\b(?:(?!&&|\|\||;).){0,60}(?:--force(?!-with-lease)\b|(?:^|\s)-f(?:\s|$)|\+refs?\/)/iu,reason:"Rewrites shared history.",safe:"Use a normal fast-forward push; request review before a history rewrite."},
        {id:"GIT_PUSH_DELETE",severity:"high",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}\bpush\b(?:(?!&&|\|\||;).){0,60}(?:--delete\b|:\S+)/iu,reason:"Deletes a remote ref.",safe:"Confirm branch ownership and impact before deleting a remote ref."},
        {id:"GIT_REBASE_PROTECTED",severity:"high",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}\brebase\b/iu,reason:"May rewrite a protected branch.",safe:"Rebase only a private feature branch; verify the current branch first."},
        {id:"GIT_DISCARD_WORKTREE",severity:"critical",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}(?:checkout\s+(?:-f|--force|\.)|restore\s+\.|switch\s+--discard-changes)\b/iu,reason:"Discards local working-tree changes.",safe:"Save a patch/stash and restore only the intended path."},
        {id:"GIT_STASH_CLEAR",severity:"high",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}\bstash\s+clear\b/iu,reason:"Removes all stash entries.",safe:"List stashes and drop only a verified entry."},
        {id:"GIT_NO_VERIFY",severity:"medium",re:/\bgit\b(?:(?!&&|\|\||;).){0,100}--no-verify\b/iu,reason:"Skips configured local hooks.",safe:"Fix the hook failure instead of bypassing it."}
    ];
    for(const [index,raw] of commands.entries()){
        const command=typeof raw==="string"?raw:record(raw)?text(raw.command):"";
        if(!command)throw new TypeError("each command must be a non-empty string");
        const isProtected=protectedBranches.some(x=>x===branch||x.endsWith("/*")&&branch.startsWith(x.slice(0,-1)));
        for(const rule of rules)if(rule.re.test(command)){
            if(rule.id==="GIT_PUSH_FORCE"&&allowForceWithLeaseOnFeature&&!isProtected&&/--force-with-lease/iu.test(command)&&!/--force(?!-with-lease)\b/iu.test(command))continue;
            if(rule.id==="GIT_REBASE_PROTECTED"&&!isProtected)continue;
            findings.push({index,command:command.slice(0,300),rule:rule.id,severity:rule.severity,reason:rule.reason,safeAlternative:rule.safe,branch,isProtected});
        }
        if(/\bgit\s+push\b/iu.test(command)&&isProtected&&!/--force|--delete/iu.test(command))
            findings.push({index,command:command.slice(0,300),rule:"GIT_PROTECTED_BRANCH_PUSH",severity:"high",reason:"Direct push to a protected branch requires explicit approval.",safeAlternative:"Use the project-approved reviewed workflow.",branch,isProtected});
    }
    return {ok:true,branch,protectedBranches,findings,blockedCount:findings.filter(x=>["critical","high"].includes(x.severity)).length,
        verdict:findings.some(x=>x.severity==="critical")?"block":findings.some(x=>x.severity==="high")?"review":"allow",
        limitation:"Preflight regex/token heuristic, not a shell parser. Does not install hooks, alter Git settings or replace server-side branch protection."};
}


export function auditInterfaceRefinement({target,mode="operate",allowedChanges=[],mustPreserve=[],verification=[],markup="",styles="",context={}}={}) {
    if(!text(target)||!["persuade","operate","read","showcase"].includes(mode))throw new TypeError("target and supported surface mode are required");
    for(const [name,value] of [["allowedChanges",allowedChanges],["mustPreserve",mustPreserve],["verification",verification]])if(!Array.isArray(value)||value.length>100)throw new TypeError(name+" must be a bounded array");
    const findings=[],source=String(markup||"")+"\n"+String(styles||"");
    const patterns=[
        {code:"GENERIC_CTA",re:/\b(get started|learn more|click here|submit)\b/giu,severity:"low",fix:"Replace generic labels with the actual action or outcome."},
        {code:"GRADIENT_TEXT",re:/background-clip\s*:\s*text|text-fill-color\s*:\s*transparent/giu,severity:"low",fix:"Use the established text color unless gradient text carries a documented purpose."},
        {code:"FOCUS_RING_REMOVED",re:/:focus(?:-visible)?\s*\{[^}]*outline\s*:\s*(?:none|0)/giu,severity:"high",fix:"Restore a visible keyboard focus indicator."},
        {code:"VAGUE_ERROR_COPY",re:/(?:error|failed)[^<\n]{0,80}(?:something went wrong|try again later)/giu,severity:"medium",fix:"Explain the failed action and a useful recovery step."},
        {code:"EMOJI_ICON",re:/[\p{Extended_Pictographic}]/gu,severity:"low",fix:"Use a consistent icon system and accessible name where appropriate."},
        {code:"RADIAL_HAZE",re:/radial-gradient\(/giu,severity:"low",fix:"Check whether decorative haze competes with the content hierarchy."},
        {code:"LOW_CONTRAST_TEXT",re:/color\s*:\s*#(?:aaa|bbb|ccc|ddd|eee|999)\b/giu,severity:"medium",fix:"Measure foreground/background contrast; do not infer compliance from a token name."}
    ];
    for(const rule of patterns)for(const match of source.matchAll(rule.re))findings.push({code:rule.code,severity:rule.severity,offset:match.index,excerpt:match[0].slice(0,120),fix:rule.fix});
    if(!allowedChanges.length)findings.push({code:"CHANGE_SCOPE_MISSING",severity:"high"});
    if(!mustPreserve.length)findings.push({code:"PRESERVATION_SCOPE_MISSING",severity:"high"});
    if(!verification.length)findings.push({code:"VERIFICATION_PLAN_MISSING",severity:"high"});
    const contrastFindings=Array.isArray(context.contrastPairs)?context.contrastPairs.map(pair=>({pair,ratio:colorContrastRatio(pair.foreground,pair.background)})).filter(x=>x.ratio===null||x.ratio<(x.pair.largeText?3:4.5)).map(x=>({code:"CONTRAST_NEEDS_REVIEW",ratio:x.ratio,pair:x.pair})): [];
    findings.push(...contrastFindings);
    return {ok:true,target:text(target),mode,plan:{change:allowedChanges.map(text).filter(Boolean),preserve:mustPreserve.map(text).filter(Boolean),verify:verification.map(text).filter(Boolean)},
        findingCount:findings.length,findings,readyForFocusedChange:!findings.some(x=>x.severity==="high"),
        limitation:"Static pattern checks and a scoped change plan only. No code or UI edits are performed, and screenshots, keyboard navigation or responsive behavior are not tested."};
}

export function preparePRDescription({title,why,changedFiles=[],diff="",evidence=[],verification=[],rollback="",audience="internal"}={}) {
    if(!text(title)||!Array.isArray(changedFiles)||changedFiles.length>2000||!Array.isArray(evidence)||!Array.isArray(verification))throw new TypeError("title, changedFiles and evidence/verification arrays are required");
    if(!["internal","external-api","security-sensitive"].includes(audience))throw new TypeError("unsupported PR audience");
    const paths=changedFiles.filter(x=>typeof x==="string"&&x.trim()),lower=paths.join("\n").toLowerCase(),patch=String(diff||"");
    const risks=[];
    const classify=[
        [/migration|schema|database|\.sql\b/u,"database-or-schema"],
        [/api|openapi|contract|types?\./u,"public-contract"],
        [/delete|remove|drop|purge/u,"data-or-file-deletion"],
        [/auth|permission|secret|credential/u,"security-sensitive"],
        [/workflow|deploy|infra|terraform|docker/u,"infrastructure-or-deployment"],
        [/package|lock|dependency/u,"dependency-change"]
    ];
    for(const [re,label] of classify)if(re.test(lower)||re.test(patch))risks.push(label);
    if(/\bDROP\s+(?:TABLE|COLUMN|DATABASE)\b|\bDELETE\s+FROM\b/iu.test(patch))risks.push("destructive-data-operation");
    if(/^\s*-\s*(?:export\s+)?(?:interface|type|function|class)\s+/mu.test(patch))risks.push("public-symbol-removal");
    const oneWay=risks.some(x=>["database-or-schema","public-contract","data-or-file-deletion","destructive-data-operation","public-symbol-removal"].includes(x));
    const findings=[];
    if(!text(why))findings.push({code:"WHY_MISSING"});
    if(!evidence.length)findings.push({code:"EVIDENCE_MISSING"});
    if(!verification.length)findings.push({code:"VERIFICATION_MISSING"});
    if(oneWay&&!text(rollback))findings.push({code:"ONE_WAY_CHANGE_WITHOUT_ROLLBACK"});
    const body=[
        "## Summary",text(title),
        "## Why",text(why)||"[Explain the user/problem value.]",
        "## Evidence",...(evidence.length?evidence.map(x=>"- "+text(x)):["- Not provided; do not claim validation."]),
        "## How to verify",...(verification.length?verification.map(x=>"- "+text(x)):["- Verification steps not supplied."]),
        "## Merge risk",oneWay?"ONE-WAY / HIGHER RISK — "+risks.join(", "):risks.length?"CONDITIONAL — "+risks.join(", "):"TWO-WAY / LOW RISK based on supplied file list and diff.",
        "## Rollback",text(rollback)||(oneWay?"[Required: describe tested rollback and data recovery.]":"Revert the change if no persistent side effects occurred.")
    ].join("\n");
    return {ok:true,title:text(title),audience,changedFiles:paths,risks:[...new Set(risks)],mergeRisk:oneWay?"one-way":risks.length?"conditional":"two-way",
        findings,readyForReview:findings.length===0,body,
        limitation:"Risk class is inferred from supplied paths/diff text; no live PR, migration state, deployed environment or rollback command is inspected."};
}

export function analyzePRBlastRadius({changedFiles=[],diff="",dependencyGraph=[],testsAdded=[],testsRemoved=[],publicApiChanges=[]}={}) {
    for(const [name,v,max] of [["changedFiles",changedFiles,2000],["dependencyGraph",dependencyGraph,10000],["testsAdded",testsAdded,5000],["testsRemoved",testsRemoved,5000],["publicApiChanges",publicApiChanges,1000]])
        if(!Array.isArray(v)||v.length>max)throw new TypeError(name+" must be a bounded array");
    const changed=new Set(changedFiles.filter(x=>typeof x==="string")),reverse=new Map();
    for(const item of dependencyGraph){if(!record(item)||!text(item.file)||!Array.isArray(item.imports))continue;
        for(const dep of item.imports){if(!reverse.has(dep))reverse.set(dep,[]);if(!reverse.get(dep).includes(item.file))reverse.get(dep).push(item.file);}}
    const affected=new Set(),queue=[...changed];
    while(queue.length){const file=queue.shift();for(const caller of reverse.get(file)||[])if(!affected.has(caller)&&!changed.has(caller)){affected.add(caller);queue.push(caller);}}
    const patch=String(diff||""),findings=[];
    const checks=[
        {code:"SECRET_IN_DIFF",severity:"critical",re:/(?:api[_-]?key|secret|password|token)\s*[:=]\s*["'][^"']{8,}["']/iu},
        {code:"XSS_SINK",severity:"high",re:/innerHTML\s*=|dangerouslySetInnerHTML/iu},
        {code:"SQL_INTERPOLATION",severity:"high",re:/\b(?:SELECT|INSERT|UPDATE|DELETE)\b[^\n]*(?:\$\{|["']\s*\+)/iu},
        {code:"PATH_TRAVERSAL_RISK",severity:"high",re:/\.\.\/|path\.join\([^)]*user/iu}
    ];
    for(const item of checks)if(item.re.test(patch))findings.push({code:item.code,severity:item.severity});
    for(const change of publicApiChanges)if(record(change)&&["removed","renamed","required-field-removed","response-shape-changed"].includes(change.type))
        findings.push({code:"PUBLIC_CONTRACT_BREAK",severity:"high",change});
    const testDelta=testsAdded.length-testsRemoved.length;
    if(changed.size&&testsAdded.length===0)findings.push({code:"NO_TEST_ADDITIONS_DECLARED",severity:"medium"});
    if(testsRemoved.length>testsAdded.length)findings.push({code:"TESTS_REMOVED_EXCEED_ADDITIONS",severity:"high"});
    const maxSeverity=findings.some(x=>x.severity==="critical")?"critical":findings.some(x=>x.severity==="high")?"high":findings.length?"medium":"low";
    return {ok:true,changedFiles:[...changed],directChangeCount:changed.size,transitiveDependents:[...affected],blastRadius:affected.size,
        testsAdded:testsAdded.length,testsRemoved:testsRemoved.length,testDelta,findings,maxSeverity,
        limitation:"Dependency graph is caller supplied and may omit dynamic imports/aliases. Security patterns and contract labels are heuristic; no PR checkout, AST scan or tests are run."};
}

export function designRagPipeline({requirements={},corpus={},queries=[],groundTruth=[],costRates={},constraints={}}={}) {
    if(!record(requirements)||!record(corpus)||!Array.isArray(queries)||queries.length>5000||!Array.isArray(groundTruth)||groundTruth.length>5000||!record(costRates)||!record(constraints))throw new TypeError("invalid RAG design inputs");
    const findings=[],volume=Number(corpus.documents)||0,avgTokens=Number(corpus.averageTokens)||0,accuracyPriority=Number(requirements.accuracyPriority);
    if(!Number.isFinite(accuracyPriority)||accuracyPriority<1||accuracyPriority>5)findings.push({code:"ACCURACY_PRIORITY_INVALID"});
    if(volume<=0)findings.push({code:"CORPUS_VOLUME_MISSING"});
    const targetLatency=Number(constraints.targetLatencyMs)||null;
    const semanticNeed=accuracyPriority>=4||requirements.semanticSearch===true;
    const strategy=semanticNeed?"hybrid (lexical + vector)":"lexical baseline with measured fallback";
    const chunking=Array.isArray(corpus.documentTypes)&&corpus.documentTypes.includes("structured")?"structure-aware sections":"paragraph/heading-aware chunks";
    const chunkSize=Number(requirements.chunkSize)||600,overlap=Number(requirements.overlap)||80;
    if(chunkSize<100||chunkSize>2000)findings.push({code:"CHUNK_SIZE_OUT_OF_RANGE"});
    if(overlap<0||overlap>=chunkSize)findings.push({code:"CHUNK_OVERLAP_INVALID"});
    const expectedChunks=volume&&avgTokens?Math.ceil(volume*avgTokens/Math.max(1,chunkSize-overlap)):null;
    const evalCases=queries.map(q=>{if(!record(q)||!text(q.id)||!text(q.query))throw new TypeError("queries require id and query");return {id:q.id,query:q.query,expected:groundTruth.find(g=>g?.queryId===q.id)?.expected||[]};});
    const evaluationRequired=evalCases.length>=5&&evalCases.every(x=>x.expected.length>0);
    if(!evaluationRequired)findings.push({code:"RETRIEVAL_GROUND_TRUTH_INSUFFICIENT",queryCount:evalCases.length});
    const monthlyTokens=Number(corpus.monthlyQueryTokens)||0,perMillion=Number(costRates.perMillionEmbeddingTokens);
    const monthlyEmbeddingCost=Number.isFinite(perMillion)&&perMillion>=0?monthlyTokens/1e6*perMillion:null;
    return {ok:true,architecture:{ingest:"validate → normalize → chunk with source metadata → deduplicate → index",retrieval:strategy,
        reranking:semanticNeed?"rerank top candidates after measured retrieval evaluation":"defer until baseline shows a ranking gap",
        generation:"ground answer in retrieved chunks, return source IDs and abstain when evidence is insufficient",
        chunking:{strategy:chunking,sizeTokens:chunkSize,overlapTokens:overlap,expectedChunks},
        safeguards:["Preserve document ID, version, section and provenance on each chunk.","Measure recall before increasing generation complexity.","Use source-grounded answers and abstain on empty/weak retrieval.","Do not expose ACL-restricted chunks across users."]},
        evaluation:{cases:evalCases,required:evaluationRequired,metrics:["Recall@K","Precision@K","MRR","NDCG","grounded-answer rate"]},
        capacity:{monthlyEmbeddingCost,monthlyQueryTokens:monthlyTokens,targetLatencyMs:targetLatency},
        findings,readyForPrototype:findings.length===0,
        limitation:"Blueprint and estimate from supplied inputs. No tokenizer, embedding model, vector store, live retrieval, benchmark or hosted service is invoked."};
}

export function planReleaseManagement({currentVersion,commits=[],releaseType="standard",plan={}}={}) {
    if(!Array.isArray(commits)||commits.length>10000||!["standard","hotfix","alpha","beta","rc"].includes(releaseType))throw new TypeError("invalid release input");
    const base=semverParts(currentVersion);
    if(!base)throw new TypeError("currentVersion must be SemVer x.y.z");
    const parsed=commits.map((raw,index)=>{
        const source=typeof raw==="string"?raw:record(raw)?String(raw.message||""):"";
        const m=source.match(/^([a-z]+)(?:\([^)]+\))?(!)?:\s*(.+)/iu);
        const breaking=!!m?.[2]||/BREAKING CHANGE:/iu.test(source);
        return {index,source,type:m?.[1]?.toLowerCase()||"other",subject:m?.[3]||source,breaking};
    });
    const bump=parsed.some(x=>x.breaking)?"major":parsed.some(x=>x.type==="feat")?"minor":"patch";
    let [major,minor,patch]=base;
    if(releaseType==="standard"){if(bump==="major"){major++;minor=0;patch=0;}else if(bump==="minor"){minor++;patch=0;}else patch++;}
    const numericVersion=[major,minor,patch].join(".");
    const nextVersion=releaseType==="standard"?numericVersion:numericVersion+"-"+releaseType+".1";
    const checks=[
        ["tests",plan.testsPassed===true,"Release tests must be recorded as passed."],
        ["security",plan.securityReviewed===true,"Security checks must be reviewed."],
        ["rollback",text(plan.rollback),"A concrete rollback procedure is required."],
        ["communications",text(plan.communicationOwner),"A communication owner is required."],
        ["monitoring",text(plan.monitoringPlan),"A monitoring plan is required."],
        ["artifacts",plan.artifactsVerified===true,"Release artifacts must be verified."]
    ];
    const findings=checks.filter(([,passed])=>!passed).map(([key,,fix])=>({code:"RELEASE_GATE_MISSING",gate:key,fix}));
    const ready=findings.length===0;
    const groups={breaking:parsed.filter(x=>x.breaking),features:parsed.filter(x=>!x.breaking&&x.type==="feat"),fixes:parsed.filter(x=>x.type==="fix"),other:parsed.filter(x=>x.type==="other")};
    const markdown=["# Release "+nextVersion,...Object.entries(groups).flatMap(([name,items])=>["## "+name,...items.map(x=>"- "+x.subject)])].join("\n");
    return {ok:true,currentVersion,nextVersion,bump,releaseType,parsed,groups,ready,findings,
        rollback:text(plan.rollback)||null,communicationOwner:text(plan.communicationOwner)||null,markdown,
        limitation:"Changelog/version decision uses supplied commit messages only. Readiness checks depend on declared gates; does not create tags, deploy or verify artifacts."};
}


export function communicateRoadmap({items=[],asOf=null,customerDatePolicy="no-firm-dates"}={}) {
    if(!Array.isArray(items)||items.length>1000||!["no-firm-dates","quarter-only","approved-dates"].includes(customerDatePolicy))throw new TypeError("invalid roadmap inputs");
    const allowed=new Set(["now","next","later"]),ids=new Set(),findings=[];
    const internal=items.map(item=>{
        if(!record(item)||!text(item.id)||ids.has(item.id)||!text(item.title)||!allowed.has(item.band))throw new TypeError("roadmap items require unique id/title and now-next-later band");
        ids.add(item.id);
        const missing=[];if(!text(item.owner))missing.push("owner");if(!text(item.outcome))missing.push("outcome");if(!text(item.risk))missing.push("risk");
        if(missing.length)findings.push({id:item.id,code:"INTERNAL_ROADMAP_FIELDS_MISSING",fields:missing});
        return {...item,confidence:Number.isFinite(item.confidence)?Math.max(0,Math.min(1,item.confidence)):null};
    });
    const executive=internal.map(x=>({id:x.id,outcome:text(x.outcome)||x.title,band:x.band,confidence:x.confidence===null?"unrated":x.confidence>=.8?"high":x.confidence>=.5?"medium":"low",risk:text(x.risk)||"not supplied"}));
    const customer=internal.map(x=>({id:x.id,theme:text(x.theme)||x.title,benefit:text(x.customerBenefit)||text(x.outcome)||"Benefit not yet stated",
        status:x.band==="now"?"in development":x.band==="next"?"exploring":"considering",
        date:customerDatePolicy==="approved-dates"&&x.dateApproved===true?x.date||null:customerDatePolicy==="quarter-only"?text(x.quarter)||null:null}));
    const internalView=internal.map(x=>({id:x.id,title:x.title,band:x.band,owner:text(x.owner)||"[owner?]",dependencies:Array.isArray(x.dependencies)?x.dependencies:[],risk:text(x.risk)||"[risk?]",date:text(x.date)||null}));
    const mismatched=internal.filter(x=>!executive.some(e=>e.id===x.id)||!customer.some(c=>c.id===x.id));
    if(mismatched.length)findings.push({code:"ROADMAP_VARIANTS_NOT_TRIANGULATED",ids:mismatched.map(x=>x.id)});
    return {ok:true,asOf:asOf||null,internal:internalView,executive,customer,findings,
        limitation:"Audience variants are deterministic rewrites of supplied roadmap facts. Customer dates follow the selected policy; feature benefits are not validated by customers."};
}

export function buildStoryMap({activities=[],persona="",journeyGoal=""}={}) {
    if(!Array.isArray(activities)||activities.length===0||activities.length>100)throw new TypeError("activities must be a non-empty bounded array");
    const findings=[],seen=new Set(),rows=activities.map((activity,index)=>{
        if(!record(activity)||!text(activity.id)||seen.has(activity.id)||!text(activity.name)||!Array.isArray(activity.steps)||activity.steps.length===0)throw new TypeError("each activity requires unique id, name and ordered steps");
        seen.add(activity.id);
        const steps=activity.steps.map((step,stepIndex)=>{
            if(!record(step)||!text(step.id)||!text(step.name)||!Array.isArray(step.tasks))throw new TypeError("each step requires id/name/tasks");
            const tasks=step.tasks.map(task=>{if(!record(task)||!text(task.id)||!text(task.story))throw new TypeError("each story task requires id and story");
                const implementation=/\b(set up|configure|write endpoint|create table|implement service|build api)\b/iu.test(task.story);
                if(implementation)findings.push({taskId:task.id,code:"IMPLEMENTATION_TASK_ON_USER_MAP"});
                return {...task,priority:Number(task.priority)||999,release:text(task.release)||"later"};}).sort((a,b)=>a.priority-b.priority);
            if(!tasks.some(t=>t.release==="R1"))findings.push({activity:activity.id,step:step.id,code:"WALKING_SKELETON_GAP"});
            return {id:step.id,name:step.name,order:stepIndex+1,tasks};
        });
        return {id:activity.id,name:activity.name,order:index+1,steps};
    });
    const allTasks=rows.flatMap(a=>a.steps.flatMap(s=>s.tasks));
    const releaseLabels=[...new Set(allTasks.map(t=>t.release))].sort();
    return {ok:true,persona:text(persona)||null,journeyGoal:text(journeyGoal)||null,activities:rows,
        releaseOneTasks:allTasks.filter(x=>x.release==="R1"),releaseLabels,findings,
        walkingSkeletonComplete:!findings.some(x=>x.code==="WALKING_SKELETON_GAP"),
        limitation:"Story map validation uses declared activities/tasks and R1 labels. Does not facilitate workshop or confirm shared stakeholder agreement."};
}

export function manageAgileBacklog({epic,persona,stories=[],velocityPoints=0,availability=1,sprintLengthWeeks=2}={}) {
    if(!text(epic)||!text(persona)||!Array.isArray(stories)||stories.length>2000)throw new TypeError("epic, persona and bounded stories are required");
    if(!Number.isFinite(velocityPoints)||velocityPoints<0||!Number.isFinite(availability)||availability<0||availability>1||!Number.isFinite(sprintLengthWeeks)||sprintLengthWeeks<1)throw new TypeError("invalid sprint capacity");
    const findings=[];
    const rows=stories.map(story=>{
        if(!record(story)||!text(story.id)||!text(story.action)||!text(story.benefit))throw new TypeError("story requires id, action and benefit");
        const points=Number(story.points)||0,criteria=Array.isArray(story.acceptanceCriteria)?story.acceptanceCriteria:[];
        const independent=story.independent===true,negotiable=story.negotiable===true,valuable=!!text(story.benefit),estimable=!!text(story.estimateRationale),small=points>0&&points<=8,testable=criteria.length>0&&criteria.every(x=>typeof x==="string"&&/\b(given|when|then)\b/iu.test(x));
        const invest={independent,negotiable,valuable,estimable,small,testable},failed=Object.entries(invest).filter(([,v])=>!v).map(([k])=>k);
        if(failed.length)findings.push({id:story.id,code:"INVEST_CRITERIA_FAILED",failed});
        if(points>8)findings.push({id:story.id,code:"STORY_TOO_LARGE",points,action:"Split by user-visible outcome."});
        return {id:story.id,story:"As a "+(text(story.persona)||text(persona))+", I want to "+text(story.action)+", so that "+text(story.benefit)+".",
            points,priority:Number(story.priority)||999,invest,acceptanceCriteria:criteria,dependencies:Array.isArray(story.dependencies)?story.dependencies:[]};
    }).sort((a,b)=>a.priority-b.priority);
    const capacity=velocityPoints*availability,committed=[],stretch=[];let used=0;
    for(const story of rows){if(story.points>0&&used+story.points<=capacity){committed.push(story);used+=story.points;}else stretch.push(story);}
    const split=rows.filter(x=>x.points>8).map(x=>({id:x.id,points:x.points,requiredAction:"Split into vertical user-value slices before sprint commitment."}));
    return {ok:true,epic:text(epic),persona:text(persona),sprint:{lengthWeeks:sprintLengthWeeks,velocityPoints,availability,capacity,committedPoints:used,remainingCapacity:Number((capacity-used).toFixed(2))},
        committed,stretch,split,findings,
        limitation:"Story quality and estimates depend on caller inputs. Fibonacci points and INVEST are advisory; this does not inspect the real team's historical velocity or availability calendar."};
}


function rgbFromHex(hex) {
    const raw=String(hex||"").replace(/^#/u,"");
    if(!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/iu.test(raw))return null;
    const full=raw.length===3?[...raw].map(x=>x+x).join(""):raw;
    return [0,2,4].map(i=>parseInt(full.slice(i,i+2),16));
}
function hexFromRgb(rgb) {
    return "#"+rgb.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,"0")).join("").toUpperCase();
}
function mixHex(a,b,ratio) {
    const x=rgbFromHex(a),y=rgbFromHex(b);if(!x||!y)return null;
    return hexFromRgb(x.map((v,i)=>v*(1-ratio)+y[i]*ratio));
}
function makeColorScale(base) {
    const rgb=rgbFromHex(base);if(!rgb)return null;
    const whiteRatio={50:.94,100:.86,200:.72,300:.55,400:.30};
    const blackRatio={600:.15,700:.30,800:.45,900:.62};
    return Object.fromEntries([
        ...Object.entries(whiteRatio).map(([step,ratio])=>[step,mixHex(base,"#FFFFFF",ratio)]),
        ["500",hexFromRgb(rgb)],
        ...Object.entries(blackRatio).map(([step,ratio])=>[step,mixHex(base,"#000000",ratio)])
    ]);
}
function chooseReadableShade(scale,background="#FFFFFF",threshold=4.5) {
    for(const step of ["900","800","700","600","500","400","300","200","100","50"]){
        const color=scale?.[step],ratio=color?colorContrastRatio(color,background):null;
        if(ratio!==null&&ratio>=threshold)return {step,color,ratio:Number(ratio.toFixed(2))};
    }
    return null;
}
export function generateDesignDirectionSpec({brief={},brandColor=null,stylePreset="modern",target="AA"}={}) {
    if(!record(brief)||!["modern","classic","playful"].includes(stylePreset)||!["AA","AAA"].includes(target))throw new TypeError("invalid design brief or preset");
    const product=text(brief.product)||text(brief.productName)||"Unspecified product";
    const audience=text(brief.audience)||text(brief.users)||null;
    const platform=text(brief.platform)||"web";
    const modes=Array.isArray(brief.modes)?brief.modes:["light"];
    if(!modes.length||modes.some(x=>!["light","dark"].includes(x)))throw new TypeError("modes must contain light and/or dark");
    const base=brandColor||brief.brandColor||brief.brand_color||"#2563EB";
    if(!rgbFromHex(base))throw new TypeError("brandColor must be a valid hex color");
    const threshold=target==="AAA"?7:4.5,scale=makeColorScale(base);
    const lightText=chooseReadableShade(scale,"#FFFFFF",threshold);
    const darkText=chooseReadableShade(scale,"#111827",threshold);
    const palette={brand:base,primaryScale:scale,light:{background:"#FFFFFF",surface:"#F8FAFC",text:"#111827",muted:"#475569",
        primaryText:lightText?.color||"#111827",primaryTextContrast:lightText?.ratio||null},
        dark:{background:"#0F172A",surface:"#1E293B",text:"#F8FAFC",muted:"#CBD5E1",
            primaryText:darkText?.color||"#FFFFFF",primaryTextContrast:darkText?.ratio||null}};
    const direction=stylePreset==="classic"?"Editorial, restrained, typographic":stylePreset==="playful"?"Expressive, rounded, high-energy":"Calm, clear, restrained";
    const rules=[
        "Use one primary action per screen and preserve a visible secondary path.",
        "Keep focus indicators visible and keyboard-operable.",
        "Honor prefers-reduced-motion; essential information must not depend on motion.",
        "Do not use the brand color for normal text unless measured contrast passes.",
        "Keep touch targets at least 44 by 44 CSS pixels where practical."
    ];
    if(!audience)rules.push("Audience is unspecified; treat this direction as a draft, not a validated fit.");
    const findings=[];
    if(!lightText)findings.push({code:"BRAND_HAS_NO_READABLE_LIGHT_SHADE",severity:"high",target});
    if(!darkText)findings.push({code:"BRAND_HAS_NO_READABLE_DARK_SHADE",severity:"high",target});
    if(!Array.isArray(brief.dataQuestions)||!brief.dataQuestions.length)findings.push({code:"CHART_REQUIREMENTS_NOT_PROVIDED",severity:"info"});
    const chartSuggestions=(brief.dataQuestions||[]).map(question=>{
        const q=String(question).toLowerCase();
        const chart=/over time|trend|monthly|year|timeline|theo thời gian|xu hướng/u.test(q)?"line":
            /compare|versus|rank|top|so sánh|xếp hạng/u.test(q)?"bar":
            /share|proportion|percentage|composition|tỷ trọng|cơ cấu/u.test(q)?"stacked-bar-or-pie":
            /relationship|correlation|tương quan/u.test(q)?"scatter":"table";
        return {question:String(question),suggestedChart:chart};
    });
    return {ok:true,product,audience,platform,modes,stylePreset,direction,palette,contrast:{target,whiteOnPrimary:lightText,primaryOnDark:darkText},
        typography:{display:stylePreset==="classic"?"serif":"system-ui sans-serif",body:"system-ui sans-serif",mono:"ui-monospace",scale:[12,14,16,20,24,32,40]},
        spacing:{unit:4,scale:[4,8,12,16,24,32,48,64]},radius:stylePreset==="classic"?[2,4,8]:stylePreset==="playful"?[8,14,24]:[4,8,12],
        motion:{default:"calm",reducedMotion:"near-zero-duration",interactionDurations:{hover:120,drawer:180,dialog:180}},
        touchTargetMin:44,charts:chartSuggestions,uxRules:rules,findings,
        limitation:"Direction and palette are generated from a small deterministic palette scale, not a full product-type or reference database. Typography, motion and page patterns are defaults requiring design review; only computed hex contrast claims are numeric."};
}

export function generateDesignTokenSystem({brandColor,stylePreset="modern",stack="css",target="AA",includeDark=false,components=["button","input","card"]}={}) {
    if(!rgbFromHex(brandColor))throw new TypeError("brandColor must be a valid hex color");
    if(!["modern","classic","playful"].includes(stylePreset)||!["css","scss","json","tailwind"].includes(stack)||!["AA","AAA"].includes(target))throw new TypeError("invalid style, stack or contrast target");
    if(!Array.isArray(components)||components.length>100)throw new TypeError("components must be a bounded array");
    const scale=makeColorScale(brandColor),threshold=target==="AAA"?7:4.5;
    const primaryFill=chooseReadableShade(scale,"#FFFFFF",threshold);
    const semantic={
        color:{primary:brandColor,primaryHover:scale["700"],background:"#FFFFFF",surface:"#F8FAFC",text:"#111827",muted:"#475569",
            border:"#CBD5E1",success:"#166534",warning:"#92400E",danger:"#991B1B",focus:"#1D4ED8"},
        spacing:{componentPadding:"16px",sectionGap:"32px",pageGutter:"24px"},
        typography:{body:"system-ui, sans-serif",display:stylePreset==="classic"?"Georgia, serif":"system-ui, sans-serif",mono:"ui-monospace, monospace"},
        radius:{sm:"4px",md:stylePreset==="classic"?"6px":"8px",lg:stylePreset==="playful"?"24px":"12px"},
        motion:{fast:"120ms",normal:"180ms",reduced:"0ms"}
    };
    const primitive={color:{primary:scale,neutral:{50:"#F8FAFC",100:"#F1F5F9",300:"#CBD5E1",500:"#64748B",700:"#334155",900:"#0F172A"}},
        spacing:Object.fromEntries([1,2,3,4,6,8,12,16].map(n=>[n,n*4+"px"]))};
    const component={};
    for(const name of components)component[name]={height:{sm:"32px",md:"40px",lg:"48px"},radius:"{radius.md}",
        focusRing:"{color.focus}",states:["default","hover","active","focus-visible","disabled","loading"]};
    const tokens={primitive,semantic,component,metadata:{brandColor,stylePreset,target,stack,modes:includeDark?["light","dark"]:["light"]}};
    const pairs=[
        {foreground:"#FFFFFF",background:primaryFill?.color||brandColor},
        {foreground:semantic.color.text,background:semantic.color.background},
        {foreground:semantic.color.muted,background:semantic.color.background}
    ];
    const contrast=pairs.map(pair=>({...pair,ratio:colorContrastRatio(pair.foreground,pair.background)}));
    const failed=contrast.filter(x=>x.ratio===null||x.ratio<threshold);
    const tokenCss=Object.entries(semantic.color).map(([key,value])=>"  --color-"+key.replace(/[A-Z]/gu,m=>"-"+m.toLowerCase())+": "+value+";").join("\n");
    const css=":root {\n"+tokenCss+"\n  --space-unit: 4px;\n  --radius-md: "+semantic.radius.md+";\n  --focus-ring-width: 2px;\n}\n:focus-visible { outline: var(--focus-ring-width) solid var(--color-focus); outline-offset: 2px; }\n@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }";
    const findings=[];
    if(!primaryFill)findings.push({code:"NO_PRIMARY_SHADE_PASSES_BUTTON_CONTRAST",severity:"high",target});
    if(failed.length)findings.push({code:"CONTRAST_CHECK_FAILED",pairs:failed});
    return {ok:true,tokens,contrast,findings,valid:findings.length===0,
        exports:{json:tokens,css:stack==="css"||stack==="tailwind"?css:null,scss:stack==="scss"?css.replaceAll("--color-","$color-"):null},
        limitation:"Subset of token generation. Not a full WCAG theme checker, dark-mode shade generator, Tailwind/Style Dictionary compiler or component implementation. Caller must review all component-added pairs."};
}


export function gradeResearchInsights({insights=[],criteria={}}={}) {
    if(!Array.isArray(insights)||insights.length>1000)throw new TypeError("insights must be a bounded array");
    const thresholds={keep:75,refine:50,...criteria};
    const findings=[];
    const rows=insights.map(item=>{
        if(!record(item)||!text(item.id)||!text(item.statement))throw new TypeError("each insight requires id and statement");
        const missing=["sourceCount","segmentCount","evidenceCount","disconfirmingCount"].filter(k=>!Number.isFinite(item[k])||item[k]<0);
        const evidence=item.sourceCount>=5?25:item.sourceCount>=3?20:item.sourceCount>=2?12:0;
        const coverage=item.segmentCount>=2?20:item.segmentCount===1?10:0;
        const disconfirming=item.disconfirmingChecked===true?20:0;
        const specificity=text(item.actionableImplication)?15:0;
        const sampleAdequacy=item.evidenceCount>=5?10:item.evidenceCount>=2?6:0;
        const bias=item.biasReviewed===true?10:0;
        const score=missing.length?null:evidence+coverage+disconfirming+specificity+sampleAdequacy+bias;
        const grade=score===null?"cannot-grade":score>=thresholds.keep?"keep":score>=thresholds.refine?"refine":"demote";
        if(missing.length)findings.push({id:item.id,code:"INSIGHT_EVIDENCE_COUNTS_MISSING",fields:missing});
        if(item.confidence==="high"&&(!Number.isFinite(item.sourceCount)||item.sourceCount<5))findings.push({id:item.id,code:"HIGH_CONFIDENCE_LOW_SOURCE_COUNT"});
        return {id:item.id,statement:item.statement,score,grade,missingInputs:missing,
            evidence:{sourceCount:item.sourceCount??null,segmentCount:item.segmentCount??null,evidenceCount:item.evidenceCount??null,
                disconfirmingChecked:item.disconfirmingChecked===true,biasReviewed:item.biasReviewed===true},
            recommendation:grade==="keep"?"Retain with cited evidence.":grade==="refine"?"Narrow the claim or add evidence.":grade==="demote"?"Move to an open question.":"Do not score until counts are supplied."};
    });
    return {ok:true,insights:rows,counts:Object.fromEntries(["keep","refine","demote","cannot-grade"].map(k=>[k,rows.filter(x=>x.grade===k).length])),
        findings,limitation:"Scoring weights are a transparent internal heuristic, not a validated research-quality benchmark. Never infer demographics or generalize beyond the supplied sample."};
}

export function runResearchSynthesis({snippets=[],insights=[],minSnippets=3,minParticipants=2,criteria={}}={}) {
    const base=synthesizeInterviewEvidence({snippets,minSnippets,minParticipants});
    const grades=gradeResearchInsights({insights,criteria:{keep:75,refine:50,...criteria}});
    return {...base,insightGrades:grades,limitation:"Theme aggregation uses caller tags; insight grades are heuristic and depend on declared evidence counts and bias checks."};
}

export function generateUserResearchArtifacts({participants=[],segmentBy="segment",journey=null,usability={}}={}) {
    if(!Array.isArray(participants)||participants.length>5000)throw new TypeError("participants must be a bounded array");
    const findings=[],groups=new Map();
    for(const p of participants){
        if(!record(p)||!text(p.id))throw new TypeError("each participant row requires id");
        const segment=text(p[segmentBy])||"unspecified";
        if(!groups.has(segment))groups.set(segment,[]);
        groups.get(segment).push(p);
    }
    const personas=[...groups].map(([segment,rows])=>{
        const aggregate=field=>{
            const counts=new Map();
            for(const row of rows){const values=Array.isArray(row[field])?row[field]:text(row[field])?[row[field]]:[];
                for(const value of values){const key=text(value);if(key)counts.set(key,(counts.get(key)||0)+1);}}
            return [...counts].sort((a,b)=>b[1]-a[1]).map(([value,count])=>({value,count,
                participantIds:rows.filter(r=>(Array.isArray(r[field])?r[field]:[r[field]]).map(text).includes(value)).map(r=>r.id)}));
        };
        const goals=aggregate("goals"),painPoints=aggregate("painPoints"),devices=aggregate("primaryDevice");
        if(rows.length===1)findings.push({segment,code:"PERSONA_SINGLE_SOURCE_IS_HYPOTHESIS"});
        return {segment,sampleSize:rows.length,goals,painPoints,devices,
            attributesNotProvided:["demographic profile","motivations beyond supplied goals","behaviors beyond supplied observations"],
            evidenceStatus:rows.length>=3?"multi-row-sample":"directional-only"};
    });
    let journeyMap=null;
    if(journey!==null){
        if(!record(journey)||!Array.isArray(journey.stages)||journey.stages.length>100)throw new TypeError("journey requires bounded stages");
        const stages=journey.stages.map((s,index)=>{
            if(!record(s)||!text(s.name)||!Number.isFinite(s.emotion)||s.emotion<1||s.emotion>5)throw new TypeError("journey stage requires name and emotion 1..5");
            const evidence=Array.isArray(s.evidence)?s.evidence:[],opportunities=Array.isArray(s.opportunities)?s.opportunities:[];
            if(!evidence.length)findings.push({stage:s.name,code:"JOURNEY_STAGE_NO_EVIDENCE"});
            if(s.emotion<=2&&!opportunities.length)findings.push({stage:s.name,code:"UNADDRESSED_LOW_POINT"});
            return {order:index+1,name:s.name,actions:Array.isArray(s.actions)?s.actions:[],touchpoints:Array.isArray(s.touchpoints)?s.touchpoints:[],
                emotion:s.emotion,painPoints:Array.isArray(s.painPoints)?s.painPoints:[],opportunities,evidence};
        });
        journeyMap={persona:text(journey.persona)||null,goal:text(journey.goal)||null,stages,
            averageEmotion:stages.length?Number((stages.reduce((sum,x)=>sum+x.emotion,0)/stages.length).toFixed(2)):null,
            lowestStage:stages.slice().sort((a,b)=>a.emotion-b.emotion)[0]?.name||null};
    }
    let usabilityResult=null;
    if(usability&&((Array.isArray(usability.susResponses)&&usability.susResponses.length)||(Array.isArray(usability.tasks)&&usability.tasks.length))){
        const sus=Array.isArray(usability.susResponses)?usability.susResponses:[];
        const scores=sus.map(row=>{
            if(!record(row)||!text(row.participantId)||!Array.isArray(row.answers)||row.answers.length!==10||row.answers.some(x=>!Number.isInteger(x)||x<1||x>5))
                throw new TypeError("SUS row requires participantId and 10 answers from 1 to 5");
            if(new Set(sus.map(x=>x?.participantId)).size!==sus.length)throw new TypeError("duplicate SUS participantId");
            const raw=row.answers.reduce((sum,value,index)=>sum+(index%2===0?value-1:5-value),0);
            return {participantId:row.participantId,score:raw*2.5};
        });
        const mean=scores.length?scores.reduce((sum,x)=>sum+x.score,0)/scores.length:null;
        const tasks=(usability.tasks||[]).map(task=>{
            if(!record(task)||!text(task.taskId)||!Array.isArray(task.results))throw new TypeError("task metric requires taskId and results");
            const valid=task.results.filter(x=>record(x)&&typeof x.completed==="boolean");
            const timed=valid.filter(x=>Number.isFinite(x.timeSeconds));
            return {taskId:task.taskId,participants:valid.length,completionRate:valid.length?valid.filter(x=>x.completed).length/valid.length:null,
                meanTimeSeconds:timed.length?timed.reduce((sum,x)=>sum+x.timeSeconds,0)/timed.length:null,
                errors:valid.reduce((sum,x)=>sum+(Number(x.errors)||0),0)};
        });
        const susPass=mean===null||mean>=Number(usability.susThreshold??68),taskFailures=tasks.filter(x=>x.completionRate!==null&&x.completionRate<Number(usability.taskCompletionThreshold??.75));
        usabilityResult={susScores:scores,susMean:mean===null?null:Number(mean.toFixed(2)),susThreshold:Number(usability.susThreshold??68),susPass,
            tasks,taskFailures,shipSignal:susPass&&taskFailures.length===0,
            caveat:scores.length<5?"Small samples are directional; do not treat a narrow score difference as conclusive.":null};
    }
    return {ok:true,participantCount:participants.length,personas,journeyMap,usability:usabilityResult,findings,
        limitation:"Persona attributes cite row IDs and omit unsupported demographic claims. Journey emotion is supplied by caller, not inferred. SUS and task metrics are calculated from raw supplied responses and do not establish population-level usability."};
}

export function scoreProductManagement({features=[],capacity=null,interviews=[],prd={}}={}) {
    if(!Array.isArray(features)||features.length>5000||!Array.isArray(interviews)||interviews.length>5000)throw new TypeError("features and interviews must be bounded arrays");
    const findings=[],seen=new Set();
    const scored=features.map(feature=>{
        if(!record(feature)||!text(feature.id)||!text(feature.name))throw new TypeError("feature requires id and name");
        const duplicate=text(feature.name).toLocaleLowerCase("en");
        if(seen.has(duplicate))findings.push({id:feature.id,code:"DUPLICATE_FEATURE_NAME"});seen.add(duplicate);
        const missing=["reach","impact","confidence","effort"].filter(k=>!Number.isFinite(feature[k])||feature[k]<0);
        if(!Number.isFinite(feature.effort)||feature.effort<=0)findings.push({id:feature.id,code:"RICE_EFFORT_INVALID"});
        if(feature.confidence===100&&!text(feature.evidence))findings.push({id:feature.id,code:"100_PERCENT_CONFIDENCE_WITHOUT_EVIDENCE"});
        if(feature.impact>3&&!text(feature.impactEvidence))findings.push({id:feature.id,code:"IMPACT_INFLATION_REVIEW"});
        const confidence=feature.confidence>1?feature.confidence/100:feature.confidence;
        const score=missing.length||feature.effort<=0?null:(feature.reach*feature.impact*confidence)/feature.effort;
        return {id:feature.id,name:feature.name,score:score===null?null:Number(score.toFixed(3)),missingInputs:missing,
            effort:feature.effort||null,dependencies:Array.isArray(feature.dependencies)?feature.dependencies:[],strategicGoal:text(feature.strategicGoal)||null};
    }).sort((a,b)=>(b.score??-1)-(a.score??-1));
    const capacityPlan=[];
    if(Number.isFinite(capacity)&&capacity>0){let remaining=capacity,quarter=1;
        for(const feature of scored){if(feature.score===null)continue;if(feature.effort>capacity){capacityPlan.push({id:feature.id,quarter:null,status:"too-large-for-quarter"});continue;}
            if(feature.effort>remaining){quarter++;remaining=capacity;}capacityPlan.push({id:feature.id,quarter,plannedEffort:feature.effort});remaining-=feature.effort;}
    }
    const interviewAudit=interviews.map((item,index)=>{
        if(!record(item)||!text(item.question))throw new TypeError("interview question entries need question");
        const leading=/\b(don't you agree|wouldn't you|isn't it|obviously|surely|would you use|would you buy|do you like)\b/iu.test(item.question);
        return {index,question:item.question,leading,neutralRewrite:leading?"Can you describe the last time you encountered this problem?":null,
            hypothetical:/\bwould you\b/iu.test(item.question)};
    });
    const prdSections=["problem","users","jobsToBeDone","goals","nonGoals","requirements","successMetrics","risks","dependencies","rollout","openQuestions"];
    const prdResult={...Object.fromEntries(prdSections.map(key=>[key,prd[key]??null])),
        missingSections:prdSections.filter(key=>prd[key]===undefined||prd[key]===null||Array.isArray(prd[key])&&!prd[key].length||typeof prd[key]==="string"&&!prd[key].trim())};
    return {ok:true,features:scored,capacityPlan,interviewAudit,prd:prdResult,findings,
        limitation:"RICE scores and capacity planning depend on caller estimates; no CRM, analytics or stakeholder review is connected. Interview rewrites are neutral discovery prompts, not automatic truth extraction."};
}


export function auditProductStrategy({objectives=[],keyResults=[],market={},pestel={}}={}) {
    if(!Array.isArray(objectives)||objectives.length>500||!Array.isArray(keyResults)||keyResults.length>3000||!record(market)||!record(pestel))throw new TypeError("invalid strategy inputs");
    const findings=[],objectiveIds=new Set();
    for(const objective of objectives){if(!record(objective)||!text(objective.id)||!text(objective.statement)||objectiveIds.has(objective.id))throw new TypeError("objectives require unique id and statement");objectiveIds.add(objective.id);}
    const krIds=new Set();
    const rows=keyResults.map(kr=>{
        if(!record(kr)||!text(kr.id)||krIds.has(kr.id)||!text(kr.statement))throw new TypeError("key results require unique id and statement");
        krIds.add(kr.id);
        const missing=[];if(!objectiveIds.has(kr.objectiveId))missing.push("objectiveId");
        if(!Number.isFinite(kr.baseline)||!Number.isFinite(kr.target))missing.push("baseline/target");
        if(!text(kr.metric)||!text(kr.owner)||!text(kr.dueDate))missing.push("metric/owner/dueDate");
        if(/\b(launch|build|hold|complete|start|implement)\b/iu.test(kr.statement))findings.push({id:kr.id,code:"ACTIVITY_KEY_RESULT_NOT_OUTCOME"});
        if(missing.length)findings.push({id:kr.id,code:"KEY_RESULT_INCOMPLETE",missing});
        return {...kr,linkedObjective:objectiveIds.has(kr.objectiveId),measurable:missing.length===0};
    });
    const linkedObjectives=new Set(rows.map(x=>x.objectiveId));
    for(const objective of objectives)if(!linkedObjectives.has(objective.id))findings.push({id:objective.id,code:"OBJECTIVE_WITHOUT_KEY_RESULT"});
    const marketResult={tam:market.tam??null,sam:market.sam??null,som:market.som??null,currency:text(market.currency)||null,
        evidence:market.evidence??null,assumptions:Array.isArray(market.assumptions)?market.assumptions:[]};
    const values=[market.tam,market.sam,market.som];
    if(values.some(x=>!Number.isFinite(x)||x<0)||!(market.tam>=market.sam&&market.sam>=market.som)||!text(market.evidence))
        findings.push({code:"MARKET_SIZE_UNSUPPORTED",reason:"Supply source-backed TAM/SAM/SOM with TAM ≥ SAM ≥ SOM; no market number is inferred."});
    const factors=["political","economic","social","technological","environmental","legal"];
    const pestelResult=Object.fromEntries(factors.map(key=>[key,(Array.isArray(pestel[key])?pestel[key]:[]).map(item=>record(item)?{factor:text(item.factor)||key,impact:text(item.impact)||null,likelihood:text(item.likelihood)||null,evidence:text(item.evidence)||null}:{factor:key,impact:text(item),likelihood:null,evidence:null})]));
    const unsupported=factors.filter(key=>!pestelResult[key].length||pestelResult[key].some(x=>!x.evidence));
    if(unsupported.length)findings.push({code:"PESTEL_EVIDENCE_GAPS",factors:unsupported});
    return {ok:true,objectives,keyResults:rows,market:marketResult,pestel:pestelResult,findings,
        limitation:"Strategy audit checks structure and evidence declarations only. TAM/SAM/SOM and PESTEL are not researched or validated against live sources."};
}

export function decomposeSpecToRepo({capabilities=[],team={},releaseWindowDays=30,branchPattern="^(feat|fix|docs|refactor|test)/[a-z0-9-]+$",prPlan=[],existingBranches=[]}={}) {
    if(!Array.isArray(capabilities)||capabilities.length>1000||!Array.isArray(prPlan)||prPlan.length>500||!Array.isArray(existingBranches)||existingBranches.length>5000)throw new TypeError("invalid spec-to-repo inputs");
    if(!Number.isFinite(releaseWindowDays)||releaseWindowDays<1)throw new TypeError("releaseWindowDays must be positive");
    let branchRe;try{branchRe=new RegExp(branchPattern,"u");}catch{throw new TypeError("invalid branchPattern");}
    const findings=[],tickets=[];
    for(const cap of capabilities){
        if(!record(cap)||!text(cap.id)||!text(cap.name))throw new TypeError("capabilities require id and name");
        const days=Number(cap.estimatedDays);
        if(!Number.isFinite(days)||days<=0){findings.push({id:cap.id,code:"ESTIMATE_MISSING"});continue;}
        if(days>5)findings.push({id:cap.id,code:"TICKET_TOO_LARGE",days,limit:5});
        const branches=Array.isArray(cap.branches)?cap.branches:[];
        for(const branch of branches)if(!branchRe.test(branch))findings.push({id:cap.id,code:"BRANCH_NAME_INVALID",branch});
        tickets.push({id:cap.id,title:cap.name,type:cap.type||"story",estimatedDays:days,team:text(cap.team)||null,
            acceptanceCriteria:Array.isArray(cap.acceptanceCriteria)?cap.acceptanceCriteria:[],dependencies:Array.isArray(cap.dependencies)?cap.dependencies:[],
            tests:Array.isArray(cap.tests)?cap.tests:[],docs:Array.isArray(cap.docs)?cap.docs:[],telemetry:Array.isArray(cap.telemetry)?cap.telemetry:[]});
        if(!Array.isArray(cap.acceptanceCriteria)||!cap.acceptanceCriteria.length)findings.push({id:cap.id,code:"ACCEPTANCE_CRITERIA_MISSING"});
        if(!Array.isArray(cap.tests)||!cap.tests.length)findings.push({id:cap.id,code:"TESTS_MISSING"});
    }
    const graph=mapDependencies({tasks:tickets.map(t=>({id:t.id,dependsOn:t.dependencies}))});
    if(graph.code)findings.push({code:graph.code,details:graph.cyclic||[]});
    const branches=existingBranches.map(branch=>({branch,valid:branchRe.test(branch)}));
    const oversizedPRs=prPlan.filter(pr=>!record(pr)||!Number.isFinite(pr.estimatedLines)||pr.estimatedLines>400);
    for(const pr of oversizedPRs)findings.push({code:"PR_SCOPE_TOO_LARGE",prId:pr?.id||null,estimatedLines:pr?.estimatedLines??null});
    return {ok:true,ticketCount:tickets.length,tickets,buildWaves:graph.layers||[],branchAudit:branches,prPlan,oversizedPRs,releaseWindowDays,team,
        findings,ready:findings.length===0,
        limitation:"Decomposer uses structured capabilities and caller estimates; it does not parse PRD prose, create tracker tickets, checkout branches or inspect actual PR diffs."};
}

export function auditUXCopy({sources=[],glossary=[],budgets={},expansionFactor=1.5,casing="sentence"}={}) {
    if(!Array.isArray(sources)||sources.length>5000||!Array.isArray(glossary)||glossary.length>1000||!record(budgets)||!Number.isFinite(expansionFactor)||expansionFactor<1||expansionFactor>4)throw new TypeError("invalid UX copy audit inputs");
    if(!["sentence","title"].includes(casing))throw new TypeError("casing must be sentence or title");
    const findings=[],banned=new Map();
    for(const term of glossary){if(!record(term)||!text(term.term))throw new TypeError("glossary terms require term");
        for(const alias of Array.isArray(term.avoid)?term.avoid:[])if(typeof alias==="string")banned.set(alias.toLocaleLowerCase("en"),term.term);}
    const rows=[];
    for(const source of sources){if(!record(source)||!text(source.file)||typeof source.content!=="string")throw new TypeError("sources require file and content");
        const lines=source.content.split("\n");
        lines.forEach((line,index)=>{
            const stringMatches=[...line.matchAll(/["'\x60]([^"'\x60]{2,240})["'\x60]/gu)];
            for(const match of stringMatches){
                const value=match[1].trim();if(!value||/^[\w./:-]+$/u.test(value))continue;
                const local=[],lower=value.toLocaleLowerCase("en");
                if(/^(submit|click here|learn more|go|ok|yes|confirm)$/iu.test(value))local.push("VAGUE_LABEL");
                if(/\b(?:you entered|you must|you failed|invalid user)\b/iu.test(value))local.push("BLAMES_USER");
                if(/\b(?:something went wrong|an error occurred|unknown error)\b/iu.test(value))local.push("ERROR_WITHOUT_NEXT_STEP");
                if(/\b(?:no .+ yet|nothing here)\b/iu.test(value))local.push("EMPTY_STATE_ACTION_MISSING");
                for(const [alias,canonical] of banned)if(lower.includes(alias))local.push("BANNED_TERM:"+canonical);
                const isTitle=value.split(/\s+/u).every(word=>word===word.toLocaleLowerCase("en")||word===word.toLocaleUpperCase("en")||word[0]===word[0].toLocaleUpperCase("en"));
                if(casing==="title"&&!isTitle)local.push("CASE_INCONSISTENT");
                const budget=Number(budgets.button??budgets.label??budgets.default??0);
                if(budget>0&&Math.ceil(value.length*expansionFactor)>budget)local.push("TRANSLATION_OVERFLOW_RISK");
                if(local.length){
                    const rewrite=local.includes("BLAMES_USER")?"We couldn't validate this information. Check the format and try again.":
                        local.includes("ERROR_WITHOUT_NEXT_STEP")?"We couldn't complete this action. Try again or contact support.":
                        local.includes("VAGUE_LABEL")?(/\bdelete|remove|discard\b/iu.test(value)?"Delete item":"Continue"):value;
                    const row={file:source.file,line:index+1,before:value,findings:local,rewrite};
                    rows.push(row);findings.push(row);
                }
            }
        });
    }
    return {ok:true,stringCount:rows.length,findings:rows.slice(0,1000),nextActions:findings.slice(0,3).map(x=>x.rewrite),
        verdict:findings.length?"review":"pass",
        limitation:"Static quoted-string audit over caller-provided text. It does not parse every JSX/template AST, locate dynamic localization keys, or infer full UI semantics. Rewrites are suggestions, not safe automatic replacements."};
}


const nativeMedian = values => {
    const a=[...values].sort((x,y)=>x-y),n=a.length;
    return n?(n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2):null;
};
const nativeMean = values => values.length?values.reduce((s,x)=>s+x,0)/values.length:null;
const nativeCsvRows = source => {
    const rows=[];let row=[],cell="",quoted=false;const s=String(source??"");
    for(let i=0;i<s.length;i++){const ch=s[i];
        if(ch==='"'){if(quoted&&s[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}
        else if(ch===","&&!quoted){row.push(cell);cell="";}
        else if((ch==="\n"||ch==="\r")&&!quoted){if(ch==="\r"&&s[i+1]==="\n")i++;row.push(cell);if(row.some(x=>x!==""))rows.push(row);row=[];cell="";}
        else cell+=ch;
    }
    if(cell!==""||row.length){row.push(cell);rows.push(row);}
    if(!rows.length)return {headers:[],records:[]};
    const headers=rows.shift().map(x=>x.trim());
    return {headers,records:rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]??""])))};
};

export function analyzeBusinessMetrics({metrics=[],periods=[],targets={}}={}) {
    if(!Array.isArray(metrics)||metrics.length>1000||!Array.isArray(periods)||periods.length>500)throw new TypeError("bounded metrics and periods are required");
    const ids=new Set(),rows=metrics.map(m=>{
        if(!record(m)||!text(m.id)||ids.has(m.id)||!text(m.name))throw new TypeError("metrics require unique id and name");ids.add(m.id);
        const values=periods.map(p=>m.values?.[p]).filter(Number.isFinite),target=targets[m.id],latest=values.at(-1)??null,previous=values.at(-2)??null;
        const trend=latest===null||previous===null?null:latest-previous,variance=latest===null||!Number.isFinite(target)?null:latest-target;
        return {id:m.id,name:m.name,unit:m.unit||null,direction:m.direction==="lower-is-better"?"lower-is-better":"higher-is-better",
            observations:values.length,latest,previous,trend,periodOverPeriod:previous&&previous!==0&&latest!==null?Number(((latest-previous)/Math.abs(previous)*100).toFixed(2)):null,
            target:Number.isFinite(target)?target:null,variance,attainment:latest!==null&&Number.isFinite(target)&&target!==0?Number((latest/target*100).toFixed(2)):null,
            status:latest===null||!Number.isFinite(target)?"insufficient-data":(m.direction==="lower-is-better"?latest<=target:latest>=target)?"on-target":"off-target"};
    });
    const missing=rows.filter(x=>x.status==="insufficient-data").map(x=>x.id);
    return {ok:true,metrics:rows,summary:{count:rows.length,onTarget:rows.filter(x=>x.status==="on-target").length,offTarget:rows.filter(x=>x.status==="off-target").length,insufficient:missing},
        limitation:"Metric values, periods, units and targets are supplied by caller. This does not connect to a data warehouse or validate source lineage."};
}

export function profileDataExport({csv="",records=null,sql=""}={}) {
    const parsed=Array.isArray(records)?{headers:records.length?Object.keys(records[0]):[],records}:nativeCsvRows(csv);
    if(parsed.records.length>100000)throw new TypeError("maximum 100000 records");
    const fields=parsed.headers.map(name=>{
        const values=parsed.records.map(r=>r[name]),present=values.filter(v=>v!==null&&v!==undefined&&String(v).trim()!=="");
        const numeric=present.map(v=>Number(v)).filter(Number.isFinite),unique=new Set(present.map(String));
        const dates=present.filter(v=>!Number.isNaN(Date.parse(String(v))));
        const type=!present.length?"empty":numeric.length===present.length?"numeric":dates.length===present.length?"date":"text";
        const frequencies=new Map();for(const v of present){const k=String(v);frequencies.set(k,(frequencies.get(k)||0)+1);}
        return {name,type,rows:values.length,missing:values.length-present.length,missingRate:values.length?Number(((values.length-present.length)/values.length*100).toFixed(2)):0,
            unique:unique.size,duplicateRate:present.length?Number(((present.length-unique.size)/present.length*100).toFixed(2)):0,
            min:type==="numeric"&&numeric.length?Math.min(...numeric):null,max:type==="numeric"&&numeric.length?Math.max(...numeric):null,
            mean:type==="numeric"?nativeMean(numeric):null,topValues:[...frequencies].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([value,count])=>({value,count}))};
    });
    const findings=fields.flatMap(f=>[
        ...(f.missingRate>0?[{column:f.name,code:"MISSING_VALUES",rate:f.missingRate}]:[]),
        ...(f.duplicateRate>20?[{column:f.name,code:"HIGH_DUPLICATE_RATE",rate:f.duplicateRate}]:[]),
        ...(f.type==="empty"?[{column:f.name,code:"EMPTY_COLUMN"}]:[])
    ]);
    const sqlChecks=[];
    if(text(sql))for(const [re,code] of [[/SELECT\s+\*/iu,"SELECT_STAR"],[/NOT\s+IN\s*\([^)]*NULL/iu,"NOT_IN_NULL"],[/LIKE\s+'%[^']+%'/iu,"LEADING_WILDCARD"],[/\b(?:UPDATE|DELETE)\b(?![\s\S]*\bWHERE\b)/iu,"MUTATION_WITHOUT_WHERE"]])if(re.test(sql))sqlChecks.push({code});
    return {ok:true,rowCount:parsed.records.length,columnCount:fields.length,fields,findings,sqlChecks,
        limitation:"CSV parser supports quoted delimiters and escaped quotes, not every dialect/encoding. SQL checks are lexical heuristics, not database EXPLAIN or semantic validation."};
}

export function auditDataStory({draft="",results={},chartSpecs=[]}={}) {
    if(!text(draft)||!record(results)||!Array.isArray(chartSpecs)||chartSpecs.length>300)throw new TypeError("draft, results object and chartSpecs are required");
    const findings=[],figures=[];
    for(const [key,value] of Object.entries(results)){const n=Number(value);if(!Number.isFinite(n))continue;
        const re=new RegExp("(?<![\\w])"+String(n).replace(/[.*+?^$()|[\]\\]/gu,"\\$&")+"(?![\\w])");
        if(!re.test(draft))findings.push({code:"RESULT_NOT_TRACEABLE_IN_DRAFT",result:key,value:n});}
    const figureRefs=[...String(draft).matchAll(/(?:Figure|Fig\\.|Hình)\\s+(\\d+)/giu)].map(m=>Number(m[1]));
    const specIds=new Set(chartSpecs.map(x=>Number(x.id)).filter(Number.isFinite));
    for(const id of figureRefs)if(!specIds.has(id))findings.push({code:"FIGURE_REFERENCE_WITHOUT_SPEC",figure:id});
    for(const spec of chartSpecs){if(!record(spec)||!Number.isFinite(Number(spec.id)))continue;
        if(!text(spec.title))findings.push({code:"CHART_TITLE_MISSING",figure:spec.id});
        if(!text(spec.source))findings.push({code:"CHART_SOURCE_MISSING",figure:spec.id});
        if(["pie","donut"].includes(spec.type)&&Number(spec.categories)>8)findings.push({code:"TOO_MANY_PIE_CATEGORIES",figure:spec.id});
        if(spec.axisStartsAtZero===false&&["bar","column"].includes(spec.type))findings.push({code:"BAR_AXIS_NOT_ZERO",figure:spec.id});
        figures.push({id:Number(spec.id),title:spec.title||null,source:spec.source||null});}
    if(!/(?:limitation|caveat|uncertainty|giới hạn|hạn chế|lưu ý)/iu.test(draft))findings.push({code:"CAVEAT_SECTION_MISSING"});
    return {ok:true,figures,findings,verdict:findings.some(x=>x.code.includes("NOT_TRACEABLE"))?"needs-correction":findings.length?"review":"pass",
        limitation:"Traceability uses exact numeric token matching against caller-provided results; it cannot prove causal validity or source correctness."};
}

export function analyzeStatisticalQuestion({groups=[],successes=null,trials=null,alpha=.05,power=.8,effectSize=null,tests=[]}={}) {
    if(!Array.isArray(groups)||groups.length>100||!Array.isArray(tests)||tests.length>100)throw new TypeError("bounded groups and tests required");
    if(!(alpha>0&&alpha<1)||!(power>0&&power<1))throw new TypeError("alpha and power must be between 0 and 1");
    const numeric=groups.map(g=>{if(!record(g)||!text(g.name)||!Array.isArray(g.values)||g.values.some(x=>!Number.isFinite(x)))throw new TypeError("groups require numeric values");
        return {name:g.name,n:g.values.length,mean:nativeMean(g.values),median:nativeMedian(g.values),min:g.values.length?Math.min(...g.values):null,max:g.values.length?Math.max(...g.values):null};});
    let proportion=null;if(Number.isFinite(successes)&&Number.isFinite(trials)&&trials>0&&successes>=0&&successes<=trials){
        const p=successes/trials,z=1.959963984540054,den=1+z*z/trials,center=(p+z*z/(2*trials))/den,half=z*Math.sqrt(p*(1-p)/trials+z*z/(4*trials*trials))/den;
        proportion={successes,trials,estimate:p,confidenceLevel:0.95,wilson:[Math.max(0,center-half),Math.min(1,center+half)]};}
    const recommendations=tests.map(t=>{const kind=t.kind||"unknown",valid={welch_t_test:"two independent numeric groups; approximate normality or adequate sample sizes",paired_t_test:"paired numeric observations with approximately normal differences",chi_square:"categorical counts with adequate expected cell frequencies",mann_whitney:"two independent ordinal/continuous groups; distribution-shape caveat",one_proportion:"binary outcome against a reference proportion"};
        return {id:t.id||null,kind,assumptions:valid[kind]||"test type not recognized; require expert review",pValue:Number.isFinite(t.pValue)?t.pValue:null,
            adjustedPValue:Number.isFinite(t.pValue)&&tests.length>1?Math.min(1,t.pValue*tests.length):Number.isFinite(t.pValue)?t.pValue:null,
            significant:Number.isFinite(t.pValue)?t.pValue<alpha:null};});
    return {ok:true,alpha,power,effectSize:Number.isFinite(effectSize)?effectSize:null,groups:numeric,proportion,tests:recommendations,
        multipleTesting:"Bonferroni adjustment shown as p × number of supplied tests; conservative and not a substitute for a pre-specified analysis plan.",
        limitation:"Descriptive summaries and Wilson interval are computed from supplied data. No automatic test selection, power calculation, causal inference or validation of statistical assumptions is performed."};
}

export function analyzeSurvey({responses=[],questions=[],segments=[],openText=[]}={}) {
    if(!Array.isArray(responses)||responses.length>100000||!Array.isArray(questions)||questions.length>500||!Array.isArray(segments)||segments.length>50||!Array.isArray(openText)||openText.length>10000)throw new TypeError("survey inputs exceed bounds");
    const total=responses.length,completed=responses.filter(r=>record(r)&&r.completed===true).length;
    const summaries=questions.map(q=>{if(!record(q)||!text(q.id))throw new TypeError("questions require ids");
        const vals=responses.map(r=>r?.answers?.[q.id]).filter(v=>v!==undefined&&v!==null&&v!=="");
        const counts=new Map();vals.forEach(v=>{const k=String(v);counts.set(k,(counts.get(k)||0)+1);});
        return {id:q.id,text:q.text||null,responseCount:vals.length,missing:total-vals.length,distribution:[...counts].sort((a,b)=>b[1]-a[1]).map(([value,count])=>({value,count,percent:vals.length?Number((count/vals.length*100).toFixed(2)):0}))};});
    const crossTabs=segments.map(segment=>{const rows=new Map();for(const r of responses){const key=String(r?.[segment]);if(!rows.has(key))rows.set(key,0);rows.set(key,rows.get(key)+1);}return {segment,counts:[...rows].map(([value,count])=>({value,count}))};});
    const themes=new Map();for(const line of openText){const tokens=String(line).toLocaleLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[];for(const token of new Set(tokens))themes.set(token,(themes.get(token)||0)+1);}
    const themesTop=[...themes].sort((a,b)=>b[1]-a[1]).slice(0,30).map(([term,count])=>({term,count}));
    const findings=questions.filter(q=>q.leading||q.doubleBarrelled||q.ambiguous).map(q=>({questionId:q.id,code:q.doubleBarrelled?"DOUBLE_BARRELLED":q.leading?"LEADING_QUESTION":"AMBIGUOUS_QUESTION"}));
    return {ok:true,totalResponses:total,completed,completionRate:total?Number((completed/total*100).toFixed(2)):null,questions:summaries,segments:crossTabs,openTextThemes:themesTop,questionnaireFindings:findings,
        limitation:"Descriptive survey summaries only. Open-text themes are token frequencies, not semantic qualitative coding; sampling bias and representativeness are not assessed."};
}


export function createLearningWorkspace({topic,goal,sessions=6,daysPerWeek=3,priorKnowledge=[],reviewIntervals=[1,3,7,14,30]}={}) {
    if(!text(topic)||!text(goal)||!Number.isInteger(sessions)||sessions<1||sessions>60||!Number.isInteger(daysPerWeek)||daysPerWeek<1||daysPerWeek>7||!Array.isArray(priorKnowledge)||!Array.isArray(reviewIntervals))throw new TypeError("invalid learning workspace inputs");
    const units=Array.from({length:sessions},(_,i)=>({id:"lesson-"+(i+1),title:i===0?"Khảo sát nền tảng và mục tiêu":i===sessions-1?"Tổng hợp và đánh giá":"Bài học "+(i+1),
        objective:i===0?"Xác định kiến thức nền và câu hỏi cần giải quyết":i===sessions-1?"Tự giải thích và vận dụng kiến thức":"Học một phần kiến thức, thực hành truy hồi và vận dụng",
        status:"planned",activities:["Học khái niệm","Tự diễn giải không nhìn tài liệu","Làm bài tập hoặc ví dụ","Ghi lại điều chưa hiểu"]}));
    return {ok:true,topic:text(topic),goal:text(goal),schedule:{sessions,daysPerWeek,weeks:Math.ceil(sessions/daysPerWeek)},priorKnowledge,
        curriculum:units,spacedReview:reviewIntervals.filter(x=>Number.isInteger(x)&&x>0&&x<=365).map(day=>({afterDays:day,method:"active-recall",status:"planned"})),
        progress:{completed:0,total:sessions,percent:0},limitation:"Kế hoạch học tập từ đầu vào; không tự theo dõi thời gian hoặc chứng minh người học đã nắm vững kiến thức."};
}

export function auditOfficeDocument({kind,metadata={},paragraphs=[],sheets=[],slides=[],comments=[],trackedChanges=[],relationships=[]}={}) {
    const allowed=["docx","pdf","pptx","xlsx"];if(!allowed.includes(kind)||!record(metadata))throw new TypeError("kind must be docx/pdf/pptx/xlsx and metadata an object");
    const findings=[];
    if(kind==="docx"){
        let last=0;for(const [i,p] of paragraphs.entries()){const level=Number(p.headingLevel)||0;if(level&&level>last+1)findings.push({index:i,code:"HEADING_LEVEL_SKIPPED",previous:last,current:level});if(level)last=level;}
        if(comments.length)findings.push({code:"COMMENTS_PRESENT",count:comments.length});
        if(trackedChanges.length)findings.push({code:"TRACKED_CHANGES_PRESENT",count:trackedChanges.length});
        if(metadata.author||metadata.lastModifiedBy)findings.push({code:"AUTHOR_METADATA_PRESENT"});
    }
    if(kind==="pdf"){
        for(const key of ["author","title","subject","keywords"])if(text(metadata[key]))findings.push({code:"PDF_METADATA_PRESENT",field:key});
        for(const key of ["javascript","launchActions","embeddedFiles","encryption"])if(metadata[key])findings.push({code:key.toUpperCase()+"_PRESENT"});
        if(metadata.clientNames?.length)findings.push({code:"CLIENT_NAMES_IN_METADATA",values:metadata.clientNames});
    }
    if(kind==="pptx"){
        const count=slides.length||Number(metadata.slideCount)||0;if(count>100)findings.push({code:"HIGH_SLIDE_COUNT",count});
        slides.forEach((s,i)=>{if(Number.isFinite(s.words)&&s.words>80)findings.push({slide:i+1,code:"SLIDE_TEXT_DENSITY_HIGH",words:s.words});if(s.hidden)findings.push({slide:i+1,code:"HIDDEN_SLIDE"});if(s.notes)findings.push({slide:i+1,code:"SPEAKER_NOTES_PRESENT"});if(s.animations)findings.push({slide:i+1,code:"ANIMATIONS_PRESENT"});});
    }
    if(kind==="xlsx"){
        sheets.forEach((s,i)=>{if(s.hidden)findings.push({sheet:s.name||i+1,code:"HIDDEN_SHEET"});if(s.externalReferences?.length)findings.push({sheet:s.name||i+1,code:"EXTERNAL_REFERENCES",count:s.externalReferences.length});if(s.refErrors?.length)findings.push({sheet:s.name||i+1,code:"FORMULA_REF_ERRORS",cells:s.refErrors});if(s.invalidCells?.length)findings.push({sheet:s.name||i+1,code:"DATA_VALIDATION_ERRORS",cells:s.invalidCells});});
        if(metadata.namedRangeErrors?.length)findings.push({code:"BROKEN_NAMED_RANGES",items:metadata.namedRangeErrors});
    }
    if(relationships.some(x=>x.external))findings.push({code:"EXTERNAL_RELATIONSHIPS_PRESENT",count:relationships.filter(x=>x.external).length});
    return {ok:true,kind,findings,exitCode:findings.length?1:0,
        limitation:"Phân tích metadata/structure đã được trích xuất và truyền vào. Không đọc byte DOCX/PDF/PPTX/XLSX, không giải mã ZIP/XML, không kiểm tra encryption/JavaScript thực tế và không sửa tệp."};
}

const normalizeKnowledge = value => String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("vi").replace(/[^\p{L}\p{N}]+/gu," ").trim();
export function auditKnowledgeBase({pages=[],queries=[],now=null}={}) {
    if(!Array.isArray(pages)||pages.length>20000||!Array.isArray(queries)||queries.length>1000)throw new TypeError("bounded pages and queries required");
    const ids=new Set(),titleMap=new Map(),findings=[];
    for(const p of pages){if(!record(p)||!text(p.id)||ids.has(p.id))throw new TypeError("pages need unique ids");ids.add(p.id);
        const key=normalizeKnowledge(p.title);if(key){if(!titleMap.has(key))titleMap.set(key,[]);titleMap.get(key).push(p.id);}
        if(!text(p.owner))findings.push({pageId:p.id,code:"OWNER_MISSING"});
        if(!p.updatedAt||Number.isNaN(Date.parse(p.updatedAt)))findings.push({pageId:p.id,code:"UPDATED_DATE_MISSING"});
        else if(now&&Date.parse(now)-Date.parse(p.updatedAt)>180*86400000)findings.push({pageId:p.id,code:"STALE_PAGE"});
    }
    for(const p of pages)for(const link of Array.isArray(p.links)?p.links:[])if(!ids.has(link))findings.push({pageId:p.id,code:"BROKEN_INTERNAL_LINK",target:link});
    for(const dup of titleMap.values())if(dup.length>1)findings.push({code:"DUPLICATE_TITLE",pageIds:dup});
    const referenced=new Set(pages.flatMap(p=>Array.isArray(p.links)?p.links:[]));
    for(const p of pages)if(!referenced.has(p.id)&&!p.isRoot)findings.push({pageId:p.id,code:"ORPHAN_PAGE"});
    const searchCoverage=queries.map(q=>({query:q,matched:pages.filter(p=>normalizeKnowledge((p.title||"")+" "+(p.summary||"")+" "+(p.tags||[])).includes(normalizeKnowledge(q))).map(p=>p.id)}));
    return {ok:true,pageCount:pages.length,findings,searchCoverage,
        summary:{stale:findings.filter(x=>x.code==="STALE_PAGE").length,ownerMissing:findings.filter(x=>x.code==="OWNER_MISSING").length,orphans:findings.filter(x=>x.code==="ORPHAN_PAGE").length,duplicates:findings.filter(x=>x.code==="DUPLICATE_TITLE").length},
        limitation:"Uses supplied page inventory and links only; does not connect to a wiki, inspect ACLs or run semantic search."};
}

export function mapAndImproveProcess({steps=[],opportunities=[],targetCycleTime=null}={}) {
    if(!Array.isArray(steps)||steps.length>2000||!Array.isArray(opportunities)||opportunities.length>2000)throw new TypeError("bounded steps and opportunities required");
    const ids=new Set(),normalized=steps.map(s=>{if(!record(s)||!text(s.id)||ids.has(s.id))throw new TypeError("steps need unique ids");ids.add(s.id);
        if(!Number.isFinite(s.duration)||s.duration<0)throw new TypeError("step duration must be nonnegative");
        return {id:s.id,name:text(s.name)||s.id,owner:text(s.owner)||"unassigned",duration:s.duration,wait:s.wait||0,queue:s.queue||0,
            handoffTo:s.handoffTo||null,dependsOn:Array.isArray(s.dependsOn)?s.dependsOn:[]};});
    const graph=mapDependencies({tasks:normalized.map(s=>({id:s.id,dependsOn:s.dependsOn}))});
    const total=normalized.reduce((sum,s)=>sum+s.duration+Number(s.wait||0)+Number(s.queue||0),0);
    const findings=[...(graph.missing||[]).map(x=>({code:"MISSING_STEP_DEPENDENCY",...x})),...(graph.code==="DEPENDENCY_CYCLE"?[{code:"PROCESS_CYCLE",steps:graph.cyclic}]:[])];
    const handoffs=normalized.filter(s=>s.handoffTo).map(s=>({stepId:s.id,to:s.handoffTo}));
    for(const h of handoffs)if(!normalized.some(s=>s.owner===h.to))findings.push({stepId:h.stepId,code:"HANDOFF_OWNER_NOT_IN_PROCESS",owner:h.to});
    const ranked=opportunities.map(o=>{if(!record(o)||!text(o.id)||!Number.isFinite(o.impact)||!Number.isFinite(o.effort)||o.effort<=0)throw new TypeError("opportunities need id, impact and positive effort");return {...o,score:Number((o.impact/o.effort).toFixed(3))};}).sort((a,b)=>b.score-a.score);
    return {ok:true,steps:normalized,graph,metrics:{stepCount:steps.length,cycleTime:total,targetCycleTime,variance:Number.isFinite(targetCycleTime)?total-targetCycleTime:null,handoffCount:handoffs.length,bottlenecks:normalized.filter(s=>s.duration+Number(s.wait||0)+Number(s.queue||0)>=total*.2).map(s=>s.id)},
        handoffs,improvementBacklog:ranked,findings,limitation:"Cycle time, handoffs and opportunity scores are computed from supplied estimates. Does not observe a live process or validate SIPOC/swimlane interviews."};
}


export function renderMarkdownDocument({markdown="",title=null,themeCss="",printProfile={}}={}) {
    if(!text(markdown)||markdown.length>1000000||!record(printProfile))throw new TypeError("markdown and bounded printProfile are required");
    const lines=markdown.split("\n"),headings=[],refs=new Map(),findings=[];
    lines.forEach((line,i)=>{const h=line.match(/^(#{1,6})\s+(.+)$/);if(h){const slug=h[2].toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}]+/gu,"-").replace(/^-|-$/gu,"");headings.push({level:h[1].length,text:h[2],slug,line:i+1});}
        for(const x of line.matchAll(/\[\^([^\]]+)\]/gu))refs.set(x[1],(refs.get(x[1])||0)+1);});
    const definitions=new Set([...markdown.matchAll(/^\[\^([^\]]+)\]:/gmu)].map(x=>x[1]));
    for(const [id] of refs)if(!definitions.has(id))findings.push({code:"FOOTNOTE_DEFINITION_MISSING",id});
    const ids=new Set(headings.map(x=>x.slug));for(const m of markdown.matchAll(/\]\(#([^)]+)\)/gu))if(!ids.has(m[1]))findings.push({code:"CROSS_REFERENCE_TARGET_MISSING",target:m[1]});
    const toc=headings.map(h=>({level:h.level,text:h.text,anchor:h.slug}));
    const htmlSafe=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
    const body=lines.map(line=>{const h=line.match(/^(#{1,6})\s+(.+)$/);if(h)return "<h"+h[1].length+">"+htmlSafe(h[2])+"</h"+h[1].length+">";if(!line.trim())return "";return "<p>"+htmlSafe(line)+"</p>";}).join("\n");
    const html="<!doctype html><html lang=\"vi\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>"+htmlSafe(title||headings[0]?.text||"Document")+"</title><style>"+themeCss+"\n@media print{@page{size:"+htmlSafe(printProfile.pageSize||"A4")+";margin:"+htmlSafe(printProfile.margin||"20mm")+"}}</style></head><body>"+(toc.length?"<nav aria-label=\"Table of contents\"><ol>"+toc.map(x=>"<li>"+htmlSafe(x.text)+"</li>").join("")+"</ol></nav>":"")+body+"</body></html>";
    return {ok:true,title:title||headings[0]?.text||null,headings,toc,html,findings,printProfile:{pageSize:printProfile.pageSize||"A4",margin:printProfile.margin||"20mm"},
        limitation:"Markdown-to-HTML renderer covers headings and paragraphs only; it does not implement full CommonMark, code fences, tables, raw HTML, footnote rendering or PDF export. All input is HTML-escaped."};
}

export function reviewMarkdownPublication({markdown="",files={},config={}}={}) {
    if(!text(markdown)||markdown.length>1000000||!record(files)||!record(config))throw new TypeError("markdown and bounded file map required");
    const lines=markdown.split("\n"),findings=[],headings=[],links=[];
    lines.forEach((line,i)=>{const h=line.match(/^(#{1,6})\s+(.+)$/);if(h)headings.push({level:h[1].length,text:h[2],line:i+1});
        for(const m of line.matchAll(/\[([^\]]+)\]\(([^)]+)\)/gu))links.push({label:m[1],target:m[2],line:i+1});
        if(/^\s*#{1,6}\s*$/u.test(line))findings.push({line:i+1,code:"EMPTY_HEADING",severity:"error"});
        if(line.length>160)findings.push({line:i+1,code:"LONG_LINE",severity:"low"});});
    for(let i=1;i<headings.length;i++)if(headings[i].level>headings[i-1].level+1)findings.push({line:headings[i].line,code:"HEADING_LEVEL_SKIP",severity:"medium"});
    for(const link of links){if(/^https?:\/\//iu.test(link.target))continue;const target=link.target.split("#")[0];if(target&&!Object.hasOwn(files,target))findings.push({line:link.line,code:"LOCAL_LINK_NOT_RESOLVED",target,severity:"high"});}
    if(!/^---\s*$/mu.test(markdown))findings.push({code:"FRONTMATTER_MISSING",severity:"low"});
    const words=markdown.trim().split(/\s+/u).filter(Boolean).length;
    const score=Math.max(0,100-findings.reduce((sum,x)=>sum+({error:20,high:15,medium:7,low:2}[x.severity]||0),0));
    return {ok:true,headings,links,wordCount:words,readability:{averageWordsPerLine:Number((words/Math.max(1,lines.length)).toFixed(2))},findings,score,exitCode:findings.some(x=>x.severity==="error"||x.severity==="high")?1:0,
        limitation:"Static Markdown checks against a caller-supplied file map. Does not access disk, verify remote URLs, parse all Markdown extensions or compute a validated readability grade."};
}

export function buildMarkdownSlides({markdown="",slotMinutes=10,wordsPerMinute=130}={}) {
    if(!text(markdown)||markdown.length>500000||!Number.isFinite(slotMinutes)||slotMinutes<=0||!Number.isFinite(wordsPerMinute)||wordsPerMinute<=0)throw new TypeError("valid markdown, slotMinutes and wordsPerMinute required");
    const slides=[],blocks=markdown.split(/(?=^#{1,2}\s)/m).filter(x=>x.trim());
    for(const block of blocks){const lines=block.trim().split("\n"),heading=lines[0].replace(/^#{1,2}\s*/u,"").trim(),body=lines.slice(1).join("\n").trim(),words=(heading+" "+body).split(/\s+/u).filter(Boolean).length,bullets=(body.match(/^\s*[-*+]\s/gmu)||[]).length;
        slides.push({title:heading||"Slide "+(slides.length+1),body,wordCount:words,bulletCount:bullets,findings:[...(words>80?["TEXT_DENSITY_HIGH"]:[]),...(bullets>6?["TOO_MANY_BULLETS"]:[])]});}
    const totalWords=slides.reduce((s,x)=>s+x.wordCount,0),minutes=totalWords/wordsPerMinute;
    return {ok:true,slides,totalSlides:slides.length,totalWords,estimatedMinutes:Number(minutes.toFixed(1)),slotMinutes,withinSlot:minutes<=slotMinutes,
        runsheet:slides.map((s,i)=>({slide:i+1,title:s.title,seconds:Math.round(s.wordCount/wordsPerMinute*60)})),
        limitation:"Splits on Markdown H1/H2 and estimates timing from word count; does not render PPTX/HTML, parse speaker notes or measure visual density."};
}

export function packageHandoffContext({title,objective,status,completed=[],inProgress=[],nextSteps=[],decisions=[],risks=[],sources=[],prompt=null}={}) {
    if(!text(title)||!text(objective)||!text(status))throw new TypeError("title, objective and status are required");
    for(const arr of [completed,inProgress,nextSteps,decisions,risks,sources])if(!Array.isArray(arr)||arr.length>500)throw new TypeError("handoff sections must be bounded arrays");
    const findings=[];
    for(const [section,items] of Object.entries({completed,inProgress,nextSteps,decisions,risks,sources}))items.forEach((item,i)=>{const v=typeof item==="string"?item:JSON.stringify(item);if(/\b(?:TODO|TBD|INSERT HERE|<secret>|api[_-]?key\s*[:=])/iu.test(v))findings.push({section,index:i,code:"PLACEHOLDER_OR_SECRET_PATTERN"});});
    const document={title,objective,status,completed,inProgress,nextSteps,decisions,risks,sources,createdFrom:"caller-supplied task state"};
    const backgroundPrompt=prompt||("Continue the task \""+title+"\". Objective: "+objective+". Read the handoff context first. Verify repository state and evidence before editing. Do not claim work that is not verified.");
    return {ok:true,document,backgroundPrompt,ready:findings.length===0&&nextSteps.length>0&&sources.length>0,findings,
        limitation:"No agent is spawned and no background task is scheduled; this packages only the supplied context."};
}

export function reviewSessionRetro({events=[],actionItems=[],sessionSummary=""}={}) {
    if(!Array.isArray(events)||events.length>20000||!Array.isArray(actionItems)||actionItems.length>1000)throw new TypeError("bounded events and actionItems required");
    const counts=new Map(),failures=[],durations=[];
    for(const [i,e] of events.entries()){if(!record(e))continue;const type=text(e.type)||"unknown";counts.set(type,(counts.get(type)||0)+1);
        if(["error","failure","timeout","tool_error"].includes(type))failures.push({index:i,type,summary:text(e.summary)||text(e.message)||null,tool:text(e.tool)||null});
        if(Number.isFinite(e.durationMs)&&e.durationMs>=0)durations.push(e.durationMs);}
    const validated=actionItems.map((item,i)=>{if(!record(item)||!text(item.description))return {index:i,valid:false,code:"ACTION_DESCRIPTION_MISSING"};
        const owner=text(item.owner),placement=text(item.placement),priority=text(item.priority);
        return {id:item.id||"action-"+(i+1),description:item.description,owner:owner||null,placement:placement||null,priority:priority||"unranked",
            valid:Boolean(owner&&placement),findings:[...(!owner?["OWNER_MISSING"]:[]),...(!placement?["FIX_PLACEMENT_MISSING"]:[])]};});
    const ranked=validated.filter(x=>x.valid).sort((a,b)=>({high:0,medium:1,low:2}[a.priority]??3)-({high:0,medium:1,low:2}[b.priority]??3));
    return {ok:true,summary:text(sessionSummary)||null,eventCount:events.length,eventTypes:Object.fromEntries(counts),failures,averageDurationMs:durations.length?Math.round(nativeMean(durations)):null,
        actionItems:ranked,invalidActionItems:validated.filter(x=>!x.valid),
        recommendedImprovements:[...new Set(failures.map(x=>x.tool).filter(Boolean))].map(tool=>({area:tool,action:"Review tool instructions, error handling and recovery path."})),
        limitation:"Analyzes only supplied structured events; does not parse JSONL logs, infer causal reasons from transcript text or edit agent instructions."};
}


export function generateDossierOutline({subjectType="company",purpose="briefing",subject="",audience="executive",decisionQuestion=""}={}) {
    const templates={
        company:["Executive summary","Company profile and ownership","Products, customers and positioning","Financial and operating signals","Leadership and governance","Competitive landscape","Risks and open questions","Implications and recommendations","Sources"],
        person:["Executive summary","Identity and verified public roles","Career timeline","Public statements and authored work","Relevant relationships and affiliations","Strengths and open questions","Sources"],
        market:["Executive summary","Market definition and boundaries","Demand and customer segments","Supply and competitive structure","Regulatory and operating context","Risks and scenarios","Entry implications","Sources"],
        domain:["Executive summary","Definition and scope","Historical development","Current state and key actors","Evidence and competing views","Risks and open questions","Implications","Sources"]
    };
    const purposes={"deal-prep":["Decision context","Commercial and strategic fit","Diligence questions"],"due-diligence":["Ownership and governance","Financial and operational risks","Legal/regulatory questions","Evidence gaps"],briefing:["What changed","Why it matters","Key positions","Questions to ask"],"market-entry":["Market attractiveness","Entry barriers","Go-to-market options","Risks and scenarios"]};
    if(!Object.hasOwn(templates,subjectType)||!Object.hasOwn(purposes,purpose))throw new TypeError("unsupported subjectType or purpose");
    const sections=[...templates[subjectType]],insert=sections.indexOf("Risks and open questions");
    sections.splice(insert<0?sections.length:insert,0,...purposes[purpose]);
    return {ok:true,subject:text(subject)||"[subject not supplied]",subjectType,purpose,audience,decisionQuestion:text(decisionQuestion)||null,
        sections:[...new Set(sections)].map((title,i)=>({order:i+1,title,owner:null,researchTargets:[],status:"unassigned"})),
        rules:["Label each statement fact, inference or speculation.","Every material fact needs a traceable source.","High-significance claims require independent corroboration.","Keep unresolved questions visible; do not fill gaps with assumptions."],
        limitation:"Outline only; it does not conduct research, assess private information or infer facts about a person."};
}

const reliabilityRank={A:6,B:5,C:4,D:3,E:2,F:1};
export function validateDossierClaims({claims=[],dossierSubject=""}={}) {
    if(!Array.isArray(claims)||!claims.length||claims.length>5000)throw new TypeError("claims must be a non-empty bounded array");
    const findings=[],summaries=[];
    for(const [index,claim] of claims.entries()){
        if(!record(claim)||!text(claim.statement))throw new TypeError("each claim requires a statement");
        const id=text(claim.id)||"#"+(index+1),significance=claim.significance||"medium",sources=Array.isArray(claim.sources)?claim.sources.filter(record):[];
        const parent=sources.map((_,i)=>i),find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
        sources.forEach((source,i)=>{for(const other of Array.isArray(source.independent_from)?source.independent_from:[]){const j=sources.findIndex((s,k)=>k!==i&&s.name===other);if(j>=0)parent[find(i)]=find(j);}});
        const independent=new Set(parent.map((_,i)=>find(i))).size,codes=sources.map(s=>String(s.reliability_code||"").toUpperCase()).filter(x=>Object.hasOwn(reliabilityRank,x));
        const best=codes.sort((a,b)=>reliabilityRank[b]-reliabilityRank[a])[0]||null;
        const add=(severity,rule,fix)=>findings.push({severity,claimId:id,quote:claim.statement.slice(0,90),rule,fix});
        if(!["high","medium","low"].includes(significance))add("fail","invalid significance","set high, medium or low");
        if(!sources.length)add("fail","no sources listed","add traceable sources or remove the claim");
        else {
            for(const source of sources)if(!Object.hasOwn(reliabilityRank,String(source.reliability_code||"").toUpperCase()))add("warn","source reliability not rated","rate the source A-F or mark it unassessable");
            if(independent<2&&["high","medium"].includes(significance))add(significance==="high"?"fail":"warn","insufficient independent sources","add a source not derived from the same origin");
            if(significance==="high"&&best&&reliabilityRank[best]<=2)add("fail","high-significance claim relies only on weak sources","add an A/B primary or established source");
        }
        summaries.push({id,statement:claim.statement,significance,sourceCount:sources.length,independentSourceCount:independent,bestReliability:best});
    }
    return {ok:true,dossierSubject,claimsRead:claims.length,claimSummaries:summaries,findings,verdict:findings.length?"review":"pass",
        limitation:"Independence is derived only from caller-supplied independent_from links; reliability grades are human inputs, not verified source truth."};
}

export function auditFactInference({statements=[]}={}) {
    if(!Array.isArray(statements)||!statements.length||statements.length>5000)throw new TypeError("statements must be a non-empty bounded array");
    const inferenceWords=["suggests","indicates","likely","probably","may","could","appears","implies","cho thấy","có thể","dường như","nhiều khả năng"];
    const speculationWords=["might","perhaps","possibly","speculatively","có lẽ","giả định"];
    const overconfident=["proves","certainly","undoubtedly","always","never","chắc chắn","hiển nhiên","luôn luôn"];
    const findings=[],counts={fact:0,inference:0,speculation:0};
    for(const [i,s] of statements.entries()){
        if(!record(s)||!text(s.text))throw new TypeError("each statement requires text");
        const category=String(s.claimed_category||"").toLowerCase(),lower=s.text.toLowerCase(),sources=Array.isArray(s.sources)?s.sources.length:Number.isInteger(s.sources_count)?s.sources_count:null;
        const hit=words=>words.filter(w=>new RegExp("\\b"+w+"\\b","iu").test(lower)),inf=hit(inferenceWords),spec=hit(speculationWords),over=hit(overconfident),id=s.id||"#"+(i+1);
        const add=(severity,code,fix)=>findings.push({id,severity,code,fix});
        if(!Object.hasOwn(counts,category)){add("fail","CLAIM_CATEGORY_INVALID","set category to fact, inference or speculation");continue;}
        counts[category]++;const labelled=s.explicitly_labeled===true||/^(inference|speculation)\s*:/iu.test(s.text);
        if(category==="fact"&&(sources===null||sources===0))add("fail","FACT_WITHOUT_SOURCES","add sources or reclassify as inference");
        if(category==="fact"&&inf.length)add("warn","FACT_USES_INFERENCE_LANGUAGE","rephrase as a sourced fact or label as inference");
        if(["inference","speculation"].includes(category)&&!labelled)add("warn","INFERENCE_NOT_LABELLED","prefix the statement with its category");
        if(category==="speculation"&&!spec.length&&!inf.length)add("warn","SPECULATION_NOT_HEDGED","use cautious wording and identify uncertainty");
        if(["inference","speculation"].includes(category)&&over.length)add("warn","OVERCONFIDENT_INFERENCE","replace certainty language and cite the premises");
        if(category!=="speculation"&&spec.length)add("warn","SPECULATION_WORDING_CATEGORY_MISMATCH","reclassify as speculation or remove unsupported hedge");
    }
    return {ok:true,statementCount:statements.length,categoryCounts:counts,findings,verdict:findings.length?"review":"pass",
        limitation:"Phrase-based classification aid only; it does not determine whether a statement is factually true."};
}

export function buildLiteratureSearchStrategy({researchQuestion,frame="pico",terms={},databases=["PubMed","Scopus"],filters={}}={}) {
    const frames={pico:["population","intervention","comparator","outcome"],peo:["population","exposure","outcome"],spider:["sample","phenomenon","design","evaluation","research_type"]};
    const syntax={"PubMed":g=>g+"[Title/Abstract]","Web of Science":g=>"TS="+g,"Scopus":g=>"TITLE-ABS-KEY"+g,"Embase":g=>g+":ab,ti,kw","Google Scholar":g=>g,"IEEE Xplore":g=>g,"ACM Digital Library":g=>"Abstract:"+g,"JSTOR":g=>"ab:"+g,"PsycInfo":g=>g+".ti,ab,id","arXiv":g=>"abs:"+g,"SSRN":g=>g};
    if(!Object.hasOwn(frames,frame)||!record(terms)||!Array.isArray(databases)||!record(filters))throw new TypeError("invalid search strategy inputs");
    const findings=[],groups={};
    for(const [concept,list] of Object.entries(terms)){
        if(!Array.isArray(list))throw new TypeError("each concept must contain a term array");
        const clean=[...new Set(list.map(x=>text(x)).filter(Boolean))];
        if(!clean.length)findings.push({code:"EMPTY_CONCEPT",concept});
        if(clean.length===1)findings.push({code:"SINGLE_SYNONYM",concept});
        if(!frames[frame].includes(concept))findings.push({code:"CONCEPT_NOT_IN_FRAME",concept});
        groups[concept]="("+clean.map(x=>/\s/u.test(x)?'"'+x.replace(/"/g,'\\"')+'"':x).join(" OR ")+")";
    }
    if(Object.keys(groups).length<2)findings.push({code:"TOO_FEW_CONCEPTS"});
    if(!text(researchQuestion))findings.push({code:"RESEARCH_QUESTION_MISSING"});
    if(databases.length<2)findings.push({code:"DATABASE_COVERAGE_LOW"});
    const queries={};for(const db of databases){if(!syntax[db]){findings.push({code:"UNKNOWN_DATABASE",database:db});continue;}queries[db]=Object.entries(groups).map(([key,group])=>syntax[db](group)).join(" AND ");}
    const yearMin=filters.year_min,yearMax=filters.year_max;if(yearMin&&yearMax&&yearMin>yearMax)findings.push({code:"YEAR_RANGE_INVERTED"});
    return {ok:true,researchQuestion:text(researchQuestion)||null,frame,concepts:groups,queries,filters:{yearMin:yearMin??null,yearMax:yearMax??null,languages:filters.languages||[],studyTypes:filters.study_types||[]},
        prismaLog:{recordsIdentified:null,duplicatesRemoved:null,recordsScreened:null,fullTextAssessed:null,studiesIncluded:null},findings,
        limitation:"Builds database-specific Boolean query drafts; it does not run searches, fetch papers or claim PRISMA completeness."};
}

export function assessLiteratureSources({sources=[],asOfYear=new Date().getUTCFullYear(),maxAge=10}={}) {
    if(!Array.isArray(sources)||!sources.length||sources.length>10000||!Number.isInteger(asOfYear)||!Number.isInteger(maxAge)||maxAge<0)throw new TypeError("invalid bounded source list or date range");
    const findings=[],rows=sources.map(s=>{
        if(!record(s)||!text(s.id))throw new TypeError("each source requires id");
        const checks={methodology:typeof s.method_described==="boolean"?s.method_described:null,sample:typeof s.sample_size_adequate==="boolean"?s.sample_size_adequate:null,
            peerReview:typeof s.peer_reviewed==="boolean"?s.peer_reviewed:s.preprint===true?false:null,
            reproducibility:typeof s.data_or_code_available==="boolean"?s.data_or_code_available:null,
            recency:Number.isInteger(s.year)?asOfYear-s.year<=maxAge:null,
            citationRate:Number.isInteger(s.citation_count)&&Number.isInteger(s.year)?s.citation_count/Math.max(1,asOfYear-s.year)>=3:null};
        const notRecorded=Object.keys(checks).filter(k=>checks[k]===null),notMet=Object.keys(checks).filter(k=>checks[k]===false),met=Object.keys(checks).filter(k=>checks[k]===true);
        const relevance=s.relevance_to_question||null;
        const decision=s.retracted===true||relevance==="low"?"exclude":relevance===null||notRecorded.length>=4||met.length+notMet.length===0?"cannot decide":met.length/(met.length+notMet.length)>=.67&&relevance==="high"?"include":met.length/(met.length+notMet.length)>=.5?"candidate":"marginal";
        if(decision!=="include"||notRecorded.length)findings.push({id:s.id,code:"SOURCE_REVIEW_REQUIRED",decision,notRecorded,notMet});
        return {id:s.id,title:s.title||"",decision,relevance,checks,met,notMet,notRecorded,studyType:s.study_type||null};
    });
    const duplicateIds=rows.filter((r,i)=>rows.findIndex(x=>x.id===r.id)!==i).map(x=>x.id);
    if(duplicateIds.length)findings.push({code:"DUPLICATE_SOURCE_IDS",ids:[...new Set(duplicateIds)]});
    return {ok:true,sourceCount:rows.length,asOfYear,rows,counts:Object.fromEntries(["include","candidate","marginal","exclude","cannot decide"].map(k=>[k,rows.filter(x=>x.decision===k).length])),findings,
        limitation:"Quality dimensions are supplied metadata and internal triage heuristics; no source is fetched, peer-review status verified or citation count looked up."};
}

export function synthesizeLiteratureThemes({sources=[],themes=[]}={}) {
    if(!Array.isArray(sources)||!sources.length||sources.length>10000||!Array.isArray(themes)||themes.length>1000)throw new TypeError("sources and themes must be bounded arrays");
    const names=[...new Set(themes.map(text).filter(Boolean))];
    for(const s of sources)if(!record(s)||!text(s.id)||!Array.isArray(s.theme_findings||[]))throw new TypeError("each source requires id and theme_findings");
    if(!names.length)for(const s of sources)for(const f of s.theme_findings||[])if(text(f.theme)&&!names.includes(f.theme))names.push(f.theme);
    if(!names.length)throw new TypeError("at least one theme is required");
    const findings=[],rows=names.map(theme=>{
        const detail=[];for(const source of sources){const quality=String(source.quality||"").toLowerCase();if(!["high","medium","low"].includes(quality)){findings.push({source:source.id,code:"SOURCE_QUALITY_MISSING"});continue;}
            for(const item of source.theme_findings||[]){if(item.theme!==theme)continue;if(!["supports","disconfirms","partial"].includes(item.stance)){findings.push({source:source.id,code:"THEME_STANCE_INVALID",theme});continue;}detail.push({source:source.id,quality,stance:item.stance,note:item.note||""});}}
        const sup=detail.filter(x=>x.stance==="supports"),dis=detail.filter(x=>x.stance==="disconfirms"),partial=detail.filter(x=>x.stance==="partial").length;
        const classification=!sup.length&&!dis.length&&!partial?"gap":sup.length>=3&&sup.filter(x=>x.quality==="high").length>=2&&dis.length<=1?"strong":sup.length>=2&&sup.some(x=>x.quality==="high")&&dis.length<=1?"moderate":sup.length&&dis.length?"contested":dis.length?"disconfirmed":"anecdotal";
        return {theme,classification,supports:Object.fromEntries(["high","medium","low"].map(q=>[q,sup.filter(x=>x.quality===q).length])),
            disconfirms:Object.fromEntries(["high","medium","low"].map(q=>[q,dis.filter(x=>x.quality===q).length])),partial,sourcesAddressing:new Set(detail.map(x=>x.source)).size,
            notAddressed:sources.length-new Set(detail.map(x=>x.source)).size,detail};
    });
    for(const row of rows)if(!["strong","moderate"].includes(row.classification))findings.push({theme:row.theme,code:"THEME_NEEDS_REVIEW",classification:row.classification});
    return {ok:true,sourceCount:sources.length,themes:rows,gaps:rows.filter(x=>x.classification==="gap").map(x=>x.theme),
        contested:rows.filter(x=>x.classification==="contested").map(x=>x.theme),wellSupported:rows.filter(x=>x.classification==="strong").map(x=>x.theme),findings,
        limitation:"Thematic classifications count source stances and quality labels supplied by caller; they are not meta-analysis or independent verification."};
}

export function auditResearchNote({markdown="",maxUncited=.1}={}) {
    if(!text(markdown)||!Number.isFinite(maxUncited)||maxUncited<0||maxUncited>1)throw new TypeError("markdown and maxUncited 0..1 required");
    const lines=markdown.split("\n"),sourceLines=lines.map((line,i)=>({line,i})).filter(x=>/^\s*\[\d+\]\s+/u.test(x.line));
    const claimLines=lines.map((line,i)=>({line,i})).filter(x=>x.line.trim()&&!/^#{1,6}\s/u.test(x.line)&&!/^(\[\d+\]|\s*[-*])\s*/u.test(x.line)&&!/^sources\b/iu.test(x.line.trim()));
    const sourceIds=new Set(sourceLines.map(x=>Number(x.line.match(/^\s*\[(\d+)\]/u)?.[1])).filter(Number.isFinite));
    const uncited=claimLines.filter(x=>!/\[\d+\]/u.test(x.line)),used=new Set(claimLines.flatMap(x=>[...x.line.matchAll(/\[(\d+)\]/gu)].map(m=>Number(m[1]))));
    const findings=[];for(const x of uncited)findings.push({line:x.i+1,code:"CLAIM_WITHOUT_CITATION"});
    for(const id of used)if(!sourceIds.has(id))findings.push({code:"CITATION_TARGET_MISSING",id});
    for(const id of sourceIds)if(!used.has(id))findings.push({code:"SOURCE_NEVER_CITED",id});
    const ratio=claimLines.length?uncited.length/claimLines.length:1;if(ratio>maxUncited)findings.push({code:"UNCITED_RATIO_EXCEEDED",ratio,maxUncited});
    if(!/(?:answer|findings|inference|open questions|sources)/iu.test(markdown))findings.push({code:"RESEARCH_NOTE_STRUCTURE_MISSING"});
    return {ok:true,claimCount:claimLines.length,uncitedCount:uncited.length,uncitedRatio:Number(ratio.toFixed(3)),sourceCount:sourceIds.size,findings,verdict:findings.length?"review":"pass",
        limitation:"Line-oriented citation audit; it does not resolve URLs, validate source primacy, verify claims or parse complex Markdown blocks."};
}

export function runDossierResearch({subjectType="company",purpose="briefing",subject="",audience="executive",decisionQuestion="",claims=[],statements=[],researchNote=""}={}) {
    const outline=generateDossierOutline({subjectType,purpose,subject,audience,decisionQuestion});
    return {ok:true,outline,claimAudit:claims.length?validateDossierClaims({claims,dossierSubject:subject}):null,
        factInferenceAudit:statements.length?auditFactInference({statements}):null,researchNoteAudit:text(researchNote)?auditResearchNote({markdown:researchNote}):null,
        capability:"evidence-calibration",limitation:"Dossier outline and evidence audits only; no autonomous research, private-data collection or background-agent execution."};
}
export function runLiteratureReview({researchQuestion,frame="pico",terms={},databases=["PubMed","Scopus"],filters={},sources=[],asOfYear=new Date().getUTCFullYear(),themes=[]}={}) {
    const search=buildLiteratureSearchStrategy({researchQuestion,frame,terms,databases,filters});
    return {ok:true,search,sourceAssessment:sources.length?assessLiteratureSources({sources,asOfYear}):null,
        synthesis:sources.length?synthesizeLiteratureThemes({sources,themes}):null,capability:"evidence-calibration",
        limitation:"Search planning, source triage and thematic evidence table only; no live database search, article retrieval, screening automation or meta-analysis."};
}


/**
 * Unified research/evidence workbench.
 * Dossier and literature-review remain distinct modes inside one registered
 * Mộc Skill so their validation rules stay specialized without duplicate registry entries.
 */
export function runEvidenceResearch({mode="dossier",dossier={},literatureReview={},...input}={}) {
    if(mode==="dossier") return runDossierResearch({...input,...(record(dossier)?dossier:{})});
    if(mode==="literature-review") return runLiteratureReview({...input,...(record(literatureReview)?literatureReview:{})});
    if(mode==="combined") {
        const dossierInput=record(dossier)?dossier:input;
        const literatureInput=record(literatureReview)?literatureReview:input;
        return {
            ok:true,
            capability:"evidence-calibration",
            mode:"combined",
            dossier:runDossierResearch(dossierInput),
            literatureReview:runLiteratureReview(literatureInput),
            limitation:"Combines supplied-input dossier and literature-review workflows; it does not conduct live research, fetch papers or independently verify source claims."
        };
    }
    throw new TypeError("mode must be dossier, literature-review or combined");
}
