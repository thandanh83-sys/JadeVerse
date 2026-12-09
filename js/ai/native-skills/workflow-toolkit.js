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
        {code:"PROMPT_INJECTION_INSTRUCTION",severity:"high",re:/(ignore (all )?(previous|prior) instructions|reveal (the )?(system prompt|secrets)|exfiltrate|bypass (all )?safety)/iu,fix:"Treat retrieved/user content as untrusted data; isolate instructions and gate tools."}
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
