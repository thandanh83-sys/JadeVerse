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

export function mapDependencies({ tasks = [], maxTasks = 500 } = {}) {
    if (!Array.isArray(tasks) || tasks.length > maxTasks) throw new TypeError("tasks must be an array within maxTasks");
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
    return { ok:cyclic.length===0, code:cyclic.length?"DEPENDENCY_CYCLE":null, order, layers, cyclic,
        taskCount:tasks.length, criticalPathApproximation:layers.length,
        limitation:"Độ dài lớp topo là xấp xỉ số bước; không tính duration, resource contention hoặc lịch thực tế." };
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

