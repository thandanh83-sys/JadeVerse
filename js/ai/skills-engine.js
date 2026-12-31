import { runAccessibilityAudit } from "./native-skills/a11y-audit.js";
import { runProgressReporting } from "./native-skills/progress-reporting.js";
import {
    mapAssumptions, mapDependencies, generateChangelog,
    validateBugDiagnosis, routeSkillIntent, evaluateAgentTranscript,
    rankProductIdeas, synthesizeInterviewEvidence, structurePostMortem, generateReleaseNotes, auditTestScenarios,
    generateProjectStatusUpdate, auditIssueTriage, summarizeMeeting,
    designProductExperiments, auditPlanDecisionLog, auditWorkflowSpecification,
    designAgentSystem, buildToolProtocolSchema, evaluateAgentRuns, auditAISecurityText, reviewCodeDiff, auditFocusedFixScope,
    auditCICDPipeline, auditDependencyInventory, analyzePerformanceEvidence, analyzePlaywrightReports,
    auditPromptGovernance, auditSpecification, planContextBudget, auditRunbook,
    validateSecurityAuditLedger, reviewArchitecture, prioritizeTechnicalDebt, evaluateTechnologyOptions,
    auditSkillPackage, auditTestQuality, auditCodeTour, buildOnboardingGuide, auditDataQuality,
    analyzeModuleDepth, auditDesignTokens, auditDocumentationDrift, lintDomainGlossary, auditGitCommandSafety,
    auditInterfaceRefinement, preparePRDescription, analyzePRBlastRadius, designRagPipeline,
    planReleaseManagement, communicateRoadmap, buildStoryMap, manageAgileBacklog,
    generateDesignDirectionSpec, generateDesignTokenSystem, gradeResearchInsights, runResearchSynthesis,
    generateUserResearchArtifacts, scoreProductManagement, auditProductStrategy, decomposeSpecToRepo, auditUXCopy,
    analyzeBusinessMetrics, profileDataExport, auditDataStory, analyzeStatisticalQuestion, analyzeSurvey,
    createLearningWorkspace, auditOfficeDocument, auditKnowledgeBase, mapAndImproveProcess,
    renderMarkdownDocument, reviewMarkdownPublication, buildMarkdownSlides, packageHandoffContext, reviewSessionRetro,
    generateDossierOutline, validateDossierClaims, auditFactInference, buildLiteratureSearchStrategy,
    assessLiteratureSources, synthesizeLiteratureThemes, auditResearchNote, runEvidenceResearch
} from "./native-skills/workflow-toolkit.js";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const normalize = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLocaleLowerCase("vi").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

export const CAPABILITY_IDS = Object.freeze([
    "domain-expertise", "synthesis", "coordination", "information-management",
    "communication", "question-answering", "reading-comprehension", "calculation",
    "presentation", "language", "evidence-calibration", "practical-execution"
]);

export const SHARED_SKILLS = Object.freeze([
    {id:"domain-expertise", objectives:["Chọn đúng năng lực chuyên môn từ ý định và registry của Mộc.","Nêu rõ phạm vi dữ liệu và giới hạn chuyên môn."]},
    {id:"synthesis", objectives:["Tách dữ kiện, suy luận, mâu thuẫn và điều chưa biết.","Không hợp nhất các giá trị mâu thuẫn thành một kết luận giả."]},
    {id:"coordination", objectives:["Lập kế hoạch phụ thuộc hữu hạn giữa các capability.","Giữ Mộc làm bộ điều phối duy nhất; không tạo orchestrator hoặc Agent độc lập."]},
    {id:"information-management", objectives:["Giữ nguồn, ID, thời điểm và trạng thái xác minh.","Không biến ký ức hội thoại thành bằng chứng sự kiện."]},
    {id:"communication", objectives:["Diễn đạt trung lập, tôn trọng và không chẩn đoán người dùng.","Điều chỉnh cách trình bày theo yêu cầu, không suy diễn tâm lý."]},
    {id:"question-answering", objectives:["Trả lời đúng trọng tâm từ bằng chứng được cung cấp.","Từ chối kết luận khi bằng chứng không đủ."]},
    {id:"reading-comprehension", objectives:["Phân biệt cấu trúc văn bản, luận điểm và chi tiết hỗ trợ.","Không thêm nội dung ngoài văn bản nguồn."]},
    {id:"calculation", objectives:["Phân tích và tính biểu thức số học trong giới hạn được định nghĩa.","Không dùng eval hoặc thực thi mã; từ chối phép tính không hợp lệ và kết quả không hữu hạn."]},
    {id:"presentation", objectives:["Chọn cấu trúc rõ ràng, phù hợp độ phức tạp của câu hỏi.","Giữ nguyên số liệu, tên riêng và trích dẫn."]},
    {id:"language", objectives:["Nhận diện hệ chữ và tín hiệu ngôn ngữ một cách thận trọng.","Bảo toàn thuật ngữ, tên riêng, con số và token đặc biệt."]},
    {id:"evidence-calibration", objectives:["Phân biệt đã xác minh, suy luận, mâu thuẫn và chưa đủ dữ liệu.","Không coi nhãn đánh giá là sự thật nếu chưa có kiểm chứng độc lập."]},
    {id:"practical-execution", objectives:["Chuẩn bị tác vụ theo mục tiêu, dependency, hiệu ứng và quyền cần thiết.","Không thực hiện side effect; mọi thao tác ghi, thiết bị hoặc bên ngoài phải qua host có thẩm quyền và phê duyệt phù hợp."]}
]);

const SPECIALTY_SKILLS = Object.freeze({
    literature:["tra-cuu-tac-gia-tac-pham","truy-xuat-nguon-van-ban"],
    poetics:["thuat-ngu-thi-phap","the-loai-va-thi-luat"],
    knowledge:["do-thi-thuc-the","doi-chieu-quan-he-du-lieu"],
    history:["phe-binh-nguon-su-lieu","boi-canh-lich-su-co-nguon"],
    analysis:["phan-tich-cau-truc-van-ban","luan-diem-va-dan-chung"],
    "khuc-tan-thuong":["quan-sat-ve-dep-co-dan-chung","khong-cham-diem-van-chuong"],
    "goi-mo":["cau-hoi-socrates","goi-mo-khong-ap-dat"],
    character:["nhan-dien-nhan-vat-tu-van-ban","quan-he-nhan-vat-co-nguon"],
    comparison:["so-sanh-theo-tieu-chi","tach-diem-tuong-dong-va-khac-biet"],
    translation:["bao-toan-sac-thai-va-thuat-ngu","kiem-tra-do-trung-thanh-ban-dich"],
    fortune:["chiem-nghiem-van-hoc","khong-du-doan-van-menh"],
    programming:["phan-tich-kien-truc-phan-mem","lap-ban-do-phu-thuoc","kiem-tra-diff-va-mau-lo-hong"],
    "math-simulator":["tinh-bieu-thuc-co-gioi-han","mo-phong-ham-mot-bien","xac-suat-nhi-thuc-chinh-xac"],
    visualization:["kiem-dinh-du-lieu-bieu-do","xay-dung-bieu-do-svg","tong-hop-dashboard"]
});

export const CAPABILITY_SKILL_PROFILES = Object.freeze(Object.fromEntries(
    Object.entries(SPECIALTY_SKILLS).map(([capabilityId, specialtySkills]) => [
        capabilityId,
        Object.freeze({
            capabilityId,
            sharedSkills: SHARED_SKILLS.map(skill => skill.id),
            specialtySkills: [...specialtySkills],
            boundaries: Object.freeze([
                "Không tự tạo nguồn, dữ kiện hoặc trích dẫn.",
                "Không vượt quyền Mộc hoặc tự khởi chạy ngoài Capability Registry.",
                "Không tuyên bố kỹ năng đã được huấn luyện trọng số nếu chưa có checkpoint và đánh giá."
            ])
        })
    ])
));

export function getCapabilitySkillProfile(capabilityId) {
    return CAPABILITY_SKILL_PROFILES[capabilityId] ? structuredClone(CAPABILITY_SKILL_PROFILES[capabilityId]) : null;
}

export function validateCapabilitySkillRegistry(capabilityIds = Object.keys(CAPABILITY_SKILL_PROFILES)) {
    if (!Array.isArray(capabilityIds)) throw new TypeError("capabilityIds must be an array");
    const required = Object.keys(CAPABILITY_SKILL_PROFILES).sort();
    const actual = [...new Set(capabilityIds)].sort();
    const missingProfiles = actual.filter(key => !CAPABILITY_SKILL_PROFILES[key]);
    const staleProfiles = required.filter(key => !actual.includes(key));
    return {
        ok: missingProfiles.length === 0 && staleProfiles.length === 0,
        expectedCapabilityCount: required.length,
        registeredCapabilityCount: actual.length,
        missingProfiles,
        staleProfiles,
        createsIndependentAgents: false
    };
}


const EDITORIAL_VAGUE_WORDS = Object.freeze([
    "nhiều", "một số", "đáng kể", "tốt", "hay", "đẹp", "hiện đại",
    "quan trọng", "to lớn", "rõ rệt", "sâu sắc"
]);
const EDITORIAL_EVIDENCE_CUES = /(?:theo|dẫn theo|trích dẫn|nguồn:|\[[0-9]+\]|https?:\/\/|\b(?:19|20)\d{2}\b)/iu;
const EDITORIAL_ABSOLUTES = /(?<![\p{L}\p{N}])(?:luôn luôn|chắc chắn|tất cả|không bao giờ|duy nhất|hoàn toàn|mọi người đều)(?![\p{L}\p{N}])/iu;

function editorialSentences(text) {
    return (text.match(/[^.!?。！？\n]+[.!?。！？]?/gu) || [])
        .map(value => value.trim()).filter(Boolean);
}
function editorialWords(text) {
    return text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || [];
}
function editorialQuote(text, limit = 220) {
    const clean = String(text).replace(/\s+/g, " ").trim();
    return clean.length > limit ? clean.slice(0, limit - 1).trimEnd() + "…" : clean;
}

/**
 * Mộc-native editorial review, adapted from the Seven Sweeps approach.
 * Deterministic findings only: semantic voice, factual truth and literary merit
 * are never claimed to be machine-verified.
 */
export function reviewEditorialText({
    text, genre = "general", maxSentenceWords = 30, maxParagraphSentences = 5
} = {}) {
    if (typeof text !== "string" || !text.trim()) throw new TypeError("text is required");
    if (text.length > 200000) throw new RangeError("text exceeds the 200000 character limit");
    if (!["general", "literary", "academic", "interface"].includes(genre)) {
        throw new TypeError("genre must be general, literary, academic or interface");
    }
    if (!Number.isInteger(maxSentenceWords) || maxSentenceWords < 8 || maxSentenceWords > 100) {
        throw new RangeError("maxSentenceWords must be an integer from 8 to 100");
    }
    if (!Number.isInteger(maxParagraphSentences) || maxParagraphSentences < 2 || maxParagraphSentences > 20) {
        throw new RangeError("maxParagraphSentences must be an integer from 2 to 20");
    }

    const findings = [];
    const add = (sweep, severity, quote, rule, suggestion, confidence = "heuristic") => {
        findings.push({ sweep, severity, quote: editorialQuote(quote), rule, suggestion, confidence });
    };
    const plain = text.replace(/^\s{0,3}#{1,6}\s+/gm, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    const sentences = editorialSentences(plain);
    const paragraphs = plain.split(/\n\s*\n/u).map(p => p.trim()).filter(Boolean);
    const wordCount = editorialWords(plain).length;

    // Sweep 1 — clarity and reading flow.
    for (const sentence of sentences) {
        const count = editorialWords(sentence).length;
        if (count > maxSentenceWords) {
            add("clarity", "medium", sentence,
                `Câu có ${count} từ, vượt ngưỡng biên tập ${maxSentenceWords} từ.`,
                "Tách câu tại ranh giới hai ý; giữ nguyên quan hệ nguyên nhân, đối lập và điều kiện.");
        }
    }
    paragraphs.forEach((paragraph, index) => {
        const count = editorialSentences(paragraph).length;
        if (count > maxParagraphSentences) {
            add("clarity", "low", paragraph,
                `Đoạn ${index + 1} có ${count} câu, vượt ngưỡng ${maxParagraphSentences} câu.`,
                "Chia đoạn theo chuyển ý; không tách rời câu dẫn chứng khỏi luận điểm.");
        }
    });

    // Sweep 2 — consistency signals, not an automatic judgement of authorial voice.
    const registerSignals = [
        ["thân mật", /\b(?:mình|bạn|tụi mình|chúng ta)\b/giu],
        ["trang trọng", /\b(?:quý vị|kính thưa|trân trọng kính mời)\b/giu],
        ["ngôi thứ nhất số ít", /\b(?:tôi|ta)\b/giu],
        ["ngôi thứ nhất số nhiều", /\b(?:chúng tôi|chúng ta)\b/giu]
    ];
    const activeRegisters = registerSignals.filter(([, pattern]) => pattern.test(plain)).map(([label]) => label);
    if (activeRegisters.length >= 3 && genre !== "literary") {
        add("voice", "low", plain.slice(0, 500),
            "Văn bản có nhiều tín hiệu xưng hô/đăng ký giọng khác nhau.",
            "Rà soát chủ thể phát ngôn và cách xưng hô theo từng đoạn; không đồng nhất hóa nếu sự thay đổi là có chủ ý.");
    }

    // Sweep 3 — specificity. Vague terms are prompts for review, not errors by themselves.
    for (const word of EDITORIAL_VAGUE_WORDS) {
        const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, "giu");
        for (const match of plain.matchAll(pattern)) {
            const start = Math.max(0, match.index - 55);
            const end = Math.min(plain.length, match.index + word.length + 85);
            add("specificity", "low", plain.slice(start, end),
                `Từ khái quát “${word}” chưa tự cho biết phạm vi hoặc tiêu chí.`,
                "Nếu cần độ chính xác, bổ sung đối tượng, tiêu chí, ví dụ hoặc dữ kiện; giữ nguyên nếu đây là dụng ý tu từ.");
        }
    }

    // Sweep 4 — proof. This detects claims needing a source, never verifies truth.
    for (const sentence of sentences) {
        if (EDITORIAL_ABSOLUTES.test(sentence) && !EDITORIAL_EVIDENCE_CUES.test(sentence)) {
            add("proof", "high", sentence,
                "Mệnh đề tuyệt đối chưa có dấu hiệu dẫn nguồn hoặc giới hạn phạm vi ngay trong câu.",
                "Đối chiếu nguồn; thêm phạm vi/điều kiện hoặc chuyển thành nhận định có mức độ nếu bằng chứng không đủ.");
        }
        EDITORIAL_ABSOLUTES.lastIndex = 0;
    }

    // Sweep 5 — friction and reader orientation for practical prose only.
    if (["general", "interface"].includes(genre)) {
        for (const sentence of sentences) {
            if (/\b(?:nhấp vào|bấm vào|chọn|đăng ký|gửi|mở)\b/iu.test(sentence)
                && !/\b(?:để|sau đó|tiếp theo|nhằm|tại|trong mục|ở phần)\b/iu.test(sentence)) {
                add("reader-friction", "low", sentence,
                    "Chỉ dẫn hành động có thể chưa nêu rõ kết quả hoặc bước kế tiếp.",
                    "Nói rõ nơi thao tác và kết quả người đọc sẽ thấy; bỏ qua nếu ngữ cảnh đã hiển nhiên.");
            }
        }
    }

    // Literary/academic texts do not receive conversion or emotional-pressure edits.
    const omittedSweeps = genre === "literary"
        ? ["conversion", "emotional-pressure"]
        : genre === "academic" ? ["conversion", "emotional-pressure"] : [];
    return {
        ok: true, capability: "language", skill: "native-editorial-review",
        genre, wordCount, sentenceCount: sentences.length, paragraphCount: paragraphs.length,
        findings, findingCount: findings.length, omittedSweeps,
        passes: ["clarity", "voice", "specificity", "proof", "reader-friction"],
        verifiedFacts: false,
        limitations: [
            "Đây là bộ rà soát quy tắc và dấu hiệu ngôn ngữ, không phải bộ phán định ngữ nghĩa.",
            "Không xác định tác giả, không chứng minh văn bản do AI viết và không tự xác minh sự thật.",
            "Không tự viết lại văn bản; mọi đề xuất cần được đối chiếu với ý định và nguồn của tác giả."
        ]
    };
}

function scriptHint(text) {
    const checks = [
        ["Hangul",/\p{Script=Hangul}/u],["Kana",/[\p{Script=Hiragana}\p{Script=Katakana}]/u],
        ["Han",/\p{Script=Han}/u],["Cyrillic",/\p{Script=Cyrillic}/u],
        ["Arabic",/\p{Script=Arabic}/u],["Thai",/\p{Script=Thai}/u],["Latin",/\p{Script=Latin}/u]
    ];
    return checks.find(([,pattern]) => pattern.test(text))?.[0] || (text.trim() ? "Other" : "Unknown");
}

export function analyzeLanguageTask({text,inputLanguage="auto",outputLanguage="auto",preserveTokens=true}={}) {
    if (typeof text !== "string") throw new TypeError("text must be a string");
    if (text.length > 200000) throw new RangeError("text exceeds the 200000 character limit");
    if (typeof preserveTokens !== "boolean") throw new TypeError("preserveTokens must be boolean");
    const validTag = value => value === "auto" || (typeof value === "string" && /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u.test(value.trim()));
    if (!validTag(inputLanguage) || !validTag(outputLanguage)) throw new TypeError("language tags must be BCP-47 tags or auto");
    let input = inputLanguage, output = outputLanguage;
    if (input !== "auto") input = Intl.getCanonicalLocales(input)[0];
    if (output !== "auto") output = Intl.getCanonicalLocales(output)[0];
    const vietnameseMarks = /[đĐăắằẳẵặâấầẩẫậêếềểễệôốồổỗộơớờởỡợưứừửữự]/u.test(text);
    const protectedToken = /https?:\/\/[^\s]+|www\.[^\s]+|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|\x60[^\x60]+\x60|\b[A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)+\b|\b[A-Z][A-Z0-9_-]{2,}\b|\b\d+(?:[.,]\d+)?(?:%|°[CF])?(?=$|[^\p{L}\p{N}_])/gu;
    return {
        ok:true, capability:"language", inputLanguage:input,
        conservativeLanguageHint:input !== "auto" ? input : vietnameseMarks ? "vi" : null,
        outputLanguage:output, script:scriptHint(text),
        translationRequested:input !== "auto" && output !== "auto" && input.toLowerCase() !== output.toLowerCase(),
        protectedTokens:preserveTokens ? [...new Set(text.match(protectedToken)||[])].slice(0,200) : [],
        limitation:"Nhận diện hệ chữ và dấu tiếng Việt chỉ là tín hiệu; không thay thế bộ nhận diện ngôn ngữ hoặc đánh giá chất lượng dịch."
    };
}

export function comprehendText({text=""}={}) {
    if (typeof text !== "string") throw new TypeError("text must be a string");
    const normalized = text.replace(/\r\n?/g,"\n").trim();
    const lines = normalized ? normalized.split("\n") : [];
    const sentences = normalized.split(/(?<=[.!?。！？])\s+/u).map(item=>item.trim()).filter(Boolean);
    const paragraphs = normalized.split(/\n\s*\n/u).map(item=>item.trim()).filter(Boolean);
    const words = normalized.match(/[\p{L}\p{N}]+/gu)||[];
    const headings = lines.filter(line=>/^\s{0,3}#{1,6}\s+/u.test(line)).map(line=>line.replace(/^\s{0,3}#{1,6}\s+/u,"").trim());
    return {
        ok:true, capability:"reading-comprehension",
        structure:{lineCount:lines.length,paragraphCount:paragraphs.length,sentenceCount:sentences.length,wordCount:words.length},
        headings, openingSentences:sentences.slice(0,5),
        extractedTerms:[...new Set(words.map(word=>normalize(word)))].filter(Boolean).slice(0,40),
        limitation:"Đây là phân tích cấu trúc và thuật ngữ; không tự chứng minh ngữ nghĩa, chủ đề hoặc tính đúng của văn bản."
    };
}

export function answerFromEvidence({question,evidence=[]}={}) {
    if (typeof question !== "string" || !question.trim()) throw new TypeError("question is required");
    if (!Array.isArray(evidence)) throw new TypeError("evidence must be an array");
    const stopwords = new Set([
        "cua","la","va","mot","nhung","cac","duoc","voi","trong","tai","the",
        "nay","day","do","se","dang","gi","sao","ai","theo","toi","ban","ta","nhu",
        "ve","co","khong","den","tu","rat","nhieu","tac","gia","pham","van","hoc"
    ]);
    const terms = [...new Set(normalize(question).split(" ").filter(token =>
        token.length > 1 && !stopwords.has(token)
    ))];
    const ranked = evidence.map((item,index)=>{
        const text = typeof item === "string" ? item : String(item?.text ?? item?.summary ?? "");
        const sourceId = typeof item === "object" && item ? item.sourceId ?? item.id ?? null : null;
        const searchableTokens = new Set(normalize(text).split(" ").filter(Boolean));
        const matchedTerms = terms.filter(term=>searchableTokens.has(term));
        const score = terms.length ? matchedTerms.length / terms.length : 0;
        const minimumMatches = terms.length <= 1 ? 1 : Math.max(2, Math.ceil(terms.length * 0.5));
        return {text,sourceId,score,matchedTerms,index,minimumMatches};
    }).filter(item=>item.text.trim() && terms.length > 0 && item.matchedTerms.length >= item.minimumMatches)
      .sort((a,b)=>b.score-a.score||a.index-b.index);
    const selected = ranked.slice(0,5);
    if (!selected.length) return {
        ok:true,status:"unknown",capability:"question-answering",answer:null,evidence:[],
        reason:"Không có bằng chứng được cung cấp khớp đủ với câu hỏi."
    };
    return {
        ok:true,status:"evidence-found",capability:"question-answering",answer:null,
        evidence:selected.map(({text,sourceId,score,matchedTerms})=>({text,sourceId,score,matchedTerms})),
        reason:"Capability chỉ chọn bằng chứng; bước tổng hợp và xác minh vẫn do Mộc/MasterAI thực hiện."
    };
}

export function synthesizeEvidence({sources=[],key="claim"}={}) {
    if (!Array.isArray(sources)) throw new TypeError("sources must be an array");
    const groups = new Map();
    for (const [index,source] of sources.entries()) {
        if (!isRecord(source)) throw new TypeError("each source must be a record");
        const claim = String(source[key] ?? "").trim();
        if (!claim) continue;
        const normalized = normalize(claim);
        const group = groups.get(normalized) || {claim,sources:[]};
        group.sources.push({
            sourceId:typeof source.sourceId==="string"?source.sourceId:"source-"+(index+1),
            value:source.value ?? null,
            assessment:source.assessment ?? "not-assessed"
        });
        groups.set(normalized,group);
    }
    const claims = [...groups.values()].map(group=>{
        const values = [...new Set(group.sources.map(item=>JSON.stringify(item.value)))].map(value=>JSON.parse(value));
        return {...group,values,conflict:values.length>1};
    });
    return {
        ok:true,capability:"synthesis",claims,
        conflictedClaimCount:claims.filter(item=>item.conflict).length,
        limitation:"Tổng hợp và phát hiện giá trị khác nhau; không tự quyết định nguồn nào đúng."
    };
}

export function calibrateEvidence({claims=[]}={}) {
    if (!Array.isArray(claims) || claims.length>500) throw new TypeError("claims must be an array with at most 500 entries");
    const ids = new Set();
    const results = claims.map(claim=>{
        if (!isRecord(claim)||typeof claim.id!=="string"||!claim.id.trim()||
            typeof claim.text!=="string"||!claim.text.trim()||!Array.isArray(claim.evidence)) {
            throw new TypeError("each claim requires id, text and an evidence array");
        }
        if (ids.has(claim.id)) throw new Error("duplicate claim id: "+claim.id);
        if (claim.significance != null && !["low","medium","high"].includes(claim.significance)) {
            throw new TypeError("claim significance must be low, medium or high");
        }
        ids.add(claim.id);
        const sourceIds = new Set();
        let supports=0,contradicts=0,unassessed=0,retracted=0,independenceUnknown=0,dependentSupporting=0;
        const independentGroups = new Set();
        const qualityGaps = new Set();
        const evidence=claim.evidence.map(item=>{
            if (!isRecord(item)||typeof item.sourceId!=="string"||!item.sourceId.trim()||
                !["supports","contradicts","not-assessed"].includes(item.assessment)) {
                throw new TypeError("evidence requires sourceId and an explicit assessment");
            }
            if (sourceIds.has(item.sourceId)) throw new Error("duplicate evidence source for claim "+claim.id);
            sourceIds.add(item.sourceId);
            const independence = item.independence ?? "unknown";
            if (!["independent","dependent","unknown"].includes(independence)) {
                throw new TypeError("evidence independence must be independent, dependent or unknown");
            }
            if (item.independenceGroup != null && (typeof item.independenceGroup!=="string" || !item.independenceGroup.trim())) {
                throw new TypeError("independenceGroup must be a non-empty string");
            }
            const isRetracted = item.retracted === true;
            if (isRetracted) retracted++;
            else {
                if (item.assessment==="supports") supports++;
                if (item.assessment==="contradicts") contradicts++;
                if (item.assessment==="not-assessed") unassessed++;
            }
            if (!isRetracted && item.assessment==="supports") {
                if (independence==="independent") independentGroups.add(item.independenceGroup?.trim() || item.sourceId);
                else if (independence==="dependent") dependentSupporting++;
                else independenceUnknown++;
            }
            const quality = isRecord(item.quality) ? item.quality : {};
            for (const dimension of ["methodology","sample","peerReview","reproducibility","recency","citationImpact"]) {
                if (!(dimension in quality) || quality[dimension] == null || quality[dimension] === "") {
                    qualityGaps.add(dimension);
                }
            }
            return {
                sourceId:item.sourceId,
                assessment:isRetracted ? "excluded-retracted-source" : item.assessment,
                reviewRef:item.reviewRef ?? null,
                independence,
                independenceGroup:item.independenceGroup ?? null,
                derivedFrom:item.derivedFrom ?? null,
                retracted:isRetracted,
                qualityRecorded:Object.keys(quality).filter(key=>quality[key] != null && quality[key] !== "")
            };
        });
        const status=supports&&contradicts?"conflicted":supports?"supported_by_assessed_evidence":
            contradicts?"contradicted_by_assessed_evidence":evidence.length?"unassessed":"no_evidence";
        const independentSupportingSourceCount=independentGroups.size;
        const corroborationStatus=contradicts&&supports?"conflicted":
            independentSupportingSourceCount>=2?"independently-corroborated":
            independentSupportingSourceCount===1?"single-independent-source":
            supports?"independence-not-established":contradicts?"contradiction-only":"no-assessed-support";
        const warnings=[];
        if (claim.significance==="high" && independentSupportingSourceCount<2) {
            warnings.push("high-significance-claim-needs-two-independent-supporting-sources");
        }
        if (independenceUnknown>0) warnings.push("source-independence-not-established");
        if (dependentSupporting>0) warnings.push("dependent-source-cluster-detected");
        if (retracted>0) warnings.push("retracted-sources-excluded-from-support");
        if (qualityGaps.size) warnings.push("source-quality-metadata-incomplete");
        return {
            id:claim.id,text:claim.text,significance:claim.significance ?? "unspecified",
            status,evidenceCount:evidence.length,
            supportingSourceCount:supports,contradictingSourceCount:contradicts,
            unassessedEvidenceCount:unassessed,retractedSourceCount:retracted,
            independentSupportingSourceCount,
            independenceUnknownSupportingSourceCount:independenceUnknown,
            dependentSupportingSourceCount:dependentSupporting,
            corroborationStatus,sourceQualityGaps:[...qualityGaps],warnings,
            evidence,verified:false
        };
    });
    return {
        ok:true,capability:"evidence-calibration",claims:results,
        conflictedClaimCount:results.filter(item=>item.status==="conflicted").length,
        unassessedClaimCount:results.filter(item=>["unassessed","no_evidence"].includes(item.status)).length,
        independentlyCorroboratedClaimCount:results.filter(item=>item.corroborationStatus==="independently-corroborated").length,
        method:"explicit-evidence-assessment-with-source-triangulation",
        limitation:"Mộc chỉ tổng hợp nhãn và metadata do nguồn/caller cung cấp; không tự xác minh độ tin cậy, tính độc lập hoặc chân lý của nguồn."
    };
}

export function buildExecutionPlan({tasks=[],maxTasks=32}={}) {
    if (!Number.isInteger(maxTasks)||maxTasks<1||maxTasks>128) throw new RangeError("maxTasks must be 1..128");
    if (!Array.isArray(tasks)||tasks.length>maxTasks) throw new RangeError("tasks must be an array within maxTasks");
    const byId = new Map();
    for (const task of tasks) {
        if (!isRecord(task)||typeof task.id!=="string"||!task.id.trim()) throw new TypeError("each task requires an id");
        if (byId.has(task.id)) throw new Error("duplicate task id: "+task.id);
        const deps=task.dependsOn ?? [];
        if (!Array.isArray(deps)||deps.some(id=>typeof id!=="string"||!id.trim())) throw new TypeError("dependsOn must be an array of IDs");
        byId.set(task.id,{...task,dependsOn:[...new Set(deps)]});
    }
    for (const task of byId.values()) for (const dependency of task.dependsOn) {
        if (!byId.has(dependency)) throw new Error("missing dependency: "+dependency);
        if (dependency===task.id) throw new Error("task cannot depend on itself: "+task.id);
    }
    const remaining=new Set(byId.keys()),layers=[];
    while (remaining.size) {
        const layer=[...remaining].filter(id=>byId.get(id).dependsOn.every(dep=>!remaining.has(dep)));
        if (!layer.length) throw new Error("dependency cycle detected");
        layers.push(layer);
        for (const id of layer) remaining.delete(id);
    }
    return {ok:true,capability:"coordination",layers,taskCount:byId.size,executionPerformed:false};
}

const BLOCKED_VARIABLE_NAMES = new Set([
    "process", "global", "globalthis", "window", "document", "require",
    "module", "exports", "eval", "function", "constructor", "prototype",
    "__proto__"
]);

const FUNCTIONS = Object.freeze({
    abs:{min:1,max:1,run:Math.abs},sqrt:{min:1,max:1,run:Math.sqrt},
    sin:{min:1,max:1,run:Math.sin},cos:{min:1,max:1,run:Math.cos},tan:{min:1,max:1,run:Math.tan},
    ln:{min:1,max:1,run:Math.log},log:{min:1,max:1,run:Math.log10},exp:{min:1,max:1,run:Math.exp},
    floor:{min:1,max:1,run:Math.floor},ceil:{min:1,max:1,run:Math.ceil},round:{min:1,max:1,run:Math.round},
    min:{min:1,max:16,run:Math.min},max:{min:1,max:16,run:Math.max}
});

export function calculateExpression(expression, variables = {}) {
    if (typeof expression!=="string"||!expression.trim()||expression.length>500) throw new TypeError("expression must be text of at most 500 characters");
    if (variables === null || typeof variables !== "object" || Array.isArray(variables)
        || (Object.getPrototypeOf(variables) !== Object.prototype && Object.getPrototypeOf(variables) !== null)) {
        throw new TypeError("variables must be a plain object");
    }
    const safeVariables = Object.create(null);
    for (const [name, value] of Object.entries(variables)) {
        const lower = name.toLowerCase();
        if (!/^[a-z][a-z0-9_]{0,15}$/iu.test(name) || !Number.isFinite(value)
            || lower === "pi" || lower === "e" || Object.hasOwn(FUNCTIONS, lower)
            || BLOCKED_VARIABLE_NAMES.has(lower)) {
            throw new TypeError("variables must contain bounded finite numeric values with non-reserved names");
        }
        safeVariables[lower] = value;
    }
    const tokens=[];
    let offset=0;
    while(offset<expression.length) {
        const rest=expression.slice(offset);
        if (/^\s+$/u.test(rest)) break;
        const match=/^\s*(?:(\d+(?:\.\d*)?|\.\d+)([eE][+-]?\d+)?|([A-Za-z]+)|([()+\-*/^,]))/u.exec(rest);
        if(!match) throw new SyntaxError("unsupported token at character "+offset);
        offset+=match[0].length;
        if(match[1]!==undefined) tokens.push({type:"number",value:Number(match[1]+(match[2]||""))});
        else if(match[3]!==undefined) tokens.push({type:"name",value:match[3].toLowerCase()});
        else tokens.push({type:match[4],value:match[4]});
    }
    tokens.push({type:"eof",value:""});
    let cursor=0;
    const peek=()=>tokens[cursor];
    const take=()=>tokens[cursor++];
    const precedence={"+":1,"-":1,"*":2,"/":2,"^":3};
    function primary() {
        const token=take();
        if(token.type==="number") return token.value;
        if(token.type==="+"||token.type==="-") {
            const value=expressionAt(3);
            return token.type==="-"?-value:value;
        }
        if(token.type==="(") {
            const value=expressionAt(0);
            if(take().type!==")") throw new SyntaxError("missing closing parenthesis");
            return value;
        }
        if(token.type==="name") {
            if(peek().type==="(") {
                take();
                const args=[];
                if(peek().type!==")") {
                    while(true) {
                        args.push(expressionAt(0));
                        if(peek().type!==",") break;
                        take();
                    }
                }
                if(take().type!==")") throw new SyntaxError("missing function parenthesis");
                const fn=FUNCTIONS[token.value];
                if(!fn||args.length<fn.min||args.length>fn.max) throw new RangeError("unsupported function or argument count: "+token.value);
                return fn.run(...args);
            }
            if(token.value==="pi") return Math.PI;
            if(token.value==="e") return Math.E;
            if (Object.hasOwn(safeVariables, token.value)) return safeVariables[token.value];
            throw new ReferenceError('unknown variable "' + token.value + '"; provide it in the variables object');
        }
        throw new SyntaxError("expected a number, constant, function or parenthesis");
    }
    function expressionAt(minPrecedence) {
        let left=primary();
        while(precedence[peek().type]!==undefined&&precedence[peek().type]>=minPrecedence) {
            const op=take().type;
            const p=precedence[op];
            const right=expressionAt(op==="^"?p:p+1);
            if(op==="+") left+=right;
            else if(op==="-") left-=right;
            else if(op==="*") left*=right;
            else if(op==="/") {
                if(right===0) throw new RangeError("division by zero");
                left/=right;
            } else left=Math.pow(left,right);
        }
        return left;
    }
    const value=expressionAt(0);
    if(peek().type!=="eof") throw new SyntaxError("unexpected trailing token");
    if(!Number.isFinite(value)) throw new RangeError("expression result is not finite");
    return {ok:true,capability:"calculation",expression,value};
}

export function validateLiteraryInsight({quote="",originalText="",content=""}={}) {
    const failures=[];
    if (quote) {
        if (typeof quote!=="string"||typeof originalText!=="string"||!originalText.trim()) {
            failures.push({criterion:"evidence",reason:"quote supplied without original text"});
        } else if (!normalize(originalText).includes(normalize(quote))) {
            failures.push({criterion:"evidence",reason:"quote is not present in original text"});
        }
    }
    const lower=normalize(content);
    const judgmental=["dở","tệ","kém","vô nghĩa","nhạt nhẽo","tầm thường"];
    const genericPraise=["rất hay","rất đẹp","tuyệt vời","xuất sắc","sâu sắc","tinh tế"];
    const foundJudgmental=judgmental.find(term=>lower.includes(normalize(term)));
    const foundGeneric=genericPraise.find(term=>lower.includes(normalize(term)));
    if(foundJudgmental) failures.push({criterion:"tone",reason:"judgmental phrase requires evidence-based rewriting",phrase:foundJudgmental});
    if(foundGeneric&&!quote) failures.push({criterion:"specificity",reason:"generic praise requires a verifiable observation or quotation",phrase:foundGeneric});
    return {valid:failures.length===0,failures};
}


export function prepareInformationRecord({record}={}) {
    if (!isRecord(record)) throw new TypeError("record must be an object");
    const required=["id","sourceId","recordedAt"];
    for(const key of required) if(typeof record[key]!=="string"||!record[key].trim()) throw new TypeError(key+" is required");
    if(!Number.isFinite(Date.parse(record.recordedAt))) throw new TypeError("recordedAt must be a valid date");
    return {
        ok:true,capability:"information-management",
        record:{
            id:record.id.trim(),sourceId:record.sourceId.trim(),recordedAt:record.recordedAt,
            version:typeof record.version==="string"?record.version:"unspecified",
            scope:typeof record.scope==="string"?record.scope:"local",
            sensitivity:typeof record.sensitivity==="string"?record.sensitivity:"unspecified",
            retention:typeof record.retention==="string"?record.retention:"unspecified",
            value:record.value ?? null
        },
        stored:false,
        limitation:"Đã kiểm tra metadata; chưa ghi dữ liệu vào kho lưu trữ."
    };
}

export function analyzeCommunicationSignals({text=""}={}) {
    if(typeof text!=="string") throw new TypeError("text must be a string");
    const trimmed=text.trim();
    return {
        ok:true,capability:"communication",
        requestForm:!trimmed?"empty":/[?？]\s*$/.test(trimmed)?"question":/^(hãy|vui lòng|giúp|cho tôi|làm ơn)\b/i.test(trimmed)?"instruction":"statement",
        hasExplicitQuestion: /[?？]/.test(trimmed),
        usesPoliteMarker: /\b(vui lòng|làm ơn|xin|cảm ơn)\b/i.test(trimmed),
        diagnosisPerformed:false,
        limitation:"Chỉ phân tích hình thức giao tiếp; không suy đoán cảm xúc, sức khỏe hoặc đặc điểm tâm lý."
    };
}

export function preparePresentation({text="",format="structured"}={}) {
    if(typeof text!=="string") throw new TypeError("text must be a string");
    if(!["brief","structured","outline","table"].includes(format)) throw new RangeError("unsupported presentation format");
    const paragraphs=text.replace(/\r\n?/g,"\n").trim().split(/\n\s*\n/u).map(part=>part.trim()).filter(Boolean);
    const words=(text.match(/[\p{L}\p{N}]+/gu)||[]).length;
    return {
        ok:true,capability:"presentation",format,
        sourceParagraphCount:paragraphs.length,
        wordCount:words,
        sections:format==="brief"?paragraphs.slice(0,3):paragraphs,
        sourcePreserved:true,
        limitation:"Đây là cấu trúc trình bày từ văn bản gốc; không tự viết lại hoặc bổ sung dữ kiện."
    };
}

export function resolveDomainExpertise({capabilityId}={}) {
    const profile=getCapabilitySkillProfile(capabilityId);
    return profile
        ? {ok:true,capability:"domain-expertise",profile}
        : {ok:false,status:"unavailable",code:"CAPABILITY_SKILL_PROFILE_NOT_FOUND"};
}

export function preparePracticalExecution({goal,tasks=[],maxTasks=32}={}) {
    if(typeof goal!=="string"||!goal.trim()) throw new TypeError("goal is required");
    if(!Array.isArray(tasks)||tasks.length===0) throw new TypeError("tasks must be a non-empty array");
    const effects=new Set(["read","write","external","device","code"]);
    const normalized=tasks.map(task=>{
        if(!isRecord(task)||typeof task.id!=="string"||typeof task.capability!=="string"||!effects.has(task.effect)) {
            throw new TypeError("each task requires id, capability and effect");
        }
        return {...task,dependsOn:task.dependsOn??[],authorization:task.effect==="read"
            ?"host_scope_check_required":"host_authorization_and_action_specific_approval_required"};
    });
    const plan=buildExecutionPlan({tasks:normalized,maxTasks});
    return {
        ok:true,capability:"practical-execution",goal:goal.trim(),
        tasks:normalized.map(task=>({...task,status:"prepared_not_executed"})),
        layers:plan.layers,executionPerformed:false,externalSideEffectsPerformed:false,
        boundary:"Capability chỉ chuẩn bị kế hoạch; thao tác có tác động phải qua quyền và bộ thực thi tin cậy của host."
    };
}

export function runCapability(capability,input={}) {
    const handlers={
        "domain-expertise":resolveDomainExpertise,
        "synthesis":synthesizeEvidence,
        "coordination":buildExecutionPlan,
        "information-management":prepareInformationRecord,
        "communication":analyzeCommunicationSignals,
        "question-answering":answerFromEvidence,
        "reading-comprehension":comprehendText,
        "calculation":({expression}={})=>calculateExpression(expression),
        "presentation":preparePresentation,
        "language":analyzeLanguageTask,
        "evidence-calibration":calibrateEvidence,
        "practical-execution":preparePracticalExecution
    };
    const handler=handlers[capability];
    if(!handler) return {ok:false,status:"unavailable",code:"CAPABILITY_NOT_BOUND",capability};
    return handler(input);
}


const NATIVE_SKILL_DEFINITIONS = Object.freeze({
    "editorial-review": Object.freeze({
        id: "editorial-review",
        owner: "MocAI",
        capability: "language",
        sourceAdaptation: "Claude-Skills copy-editing / Seven Sweeps",
        status: "native-js",
        handler: reviewEditorialText,
        description: "Rà soát độ rõ, tính nhất quán, độ cụ thể, dấu hiệu cần dẫn chứng và ma sát khi đọc."
    }),
    "a11y-audit": Object.freeze({
        id: "a11y-audit",
        owner: "MocAI",
        capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/a11y-audit; native JavaScript adaptation",
        status: "native-js",
        handler: runAccessibilityAudit,
        description: "Quét HTML tĩnh, cấu trúc tiêu đề, alt ảnh, nhãn biểu mẫu, landmark, tabindex và tương phản màu CSS."
    }),
    "assumption-mapping": Object.freeze({
        id: "assumption-mapping", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills project-management/discovery/identify-assumptions",
        status: "native-js", handler: mapAssumptions,
        description: "Xếp hạng giả định theo tác động và độ tin cậy; đánh dấu giả định thiếu bằng chứng."
    }),
    "dependency-mapping": Object.freeze({
        id: "dependency-mapping", owner: "MocAI", capability: "coordination",
        sourceAdaptation: "Claude-Skills project-management/execution/dependency-map",
        status: "native-js", handler: mapDependencies,
        description: "Kiểm tra phụ thuộc, phát hiện dependency thiếu/vòng lặp và phân lớp thứ tự thực hiện."
    }),
    "changelog-generation": Object.freeze({
        id: "changelog-generation", owner: "MocAI", capability: "presentation",
        sourceAdaptation: "Claude-Skills engineering/changelog-generator",
        status: "native-js", handler: generateChangelog,
        description: "Phân tích Conventional Commits, gợi ý SemVer và tạo changelog Markdown."
    }),
    "bug-diagnosis-validation": Object.freeze({
        id: "bug-diagnosis-validation", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/bug-diagnosis",
        status: "native-js", handler: validateBugDiagnosis,
        description: "Kiểm tra hồ sơ tái hiện lỗi, giả thuyết có thể bác bỏ, thí nghiệm và regression test."
    }),
    "skill-intent-routing": Object.freeze({
        id: "skill-intent-routing", owner: "MocAI", capability: "domain-expertise",
        sourceAdaptation: "Claude-Skills workflow/skill-router",
        status: "native-js", handler: routeSkillIntent,
        description: "Xếp hạng Skills phù hợp theo từ khóa, tag, lĩnh vực và mô tả; chỉ gợi ý, không tự kích hoạt."
    }),
    "agent-transcript-evaluation": Object.freeze({
        id: "agent-transcript-evaluation", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/agent-harness",
        status: "native-js", handler: evaluateAgentTranscript,
        description: "Đánh giá transcript đã ghi theo assertion, hồi quy và ngân sách độ trễ/chi phí."
    }),
    "product-idea-ranking": Object.freeze({
        id: "product-idea-ranking", owner: "MocAI", capability: "domain-expertise",
        sourceAdaptation: "Claude-Skills project-management/discovery/brainstorm-ideas",
        status: "native-js", handler: rankProductIdeas,
        description: "Xếp hạng ý tưởng theo tác động, phù hợp mục tiêu, khả thi, tốc độ và khác biệt."
    }),
    "interview-evidence-synthesis": Object.freeze({
        id: "interview-evidence-synthesis", owner: "MocAI", capability: "synthesis",
        sourceAdaptation: "Claude-Skills project-management/discovery/interview-synthesis + product-team/research-summarizer",
        status: "native-js", handler: synthesizeInterviewEvidence,
        description: "Nhóm trích dẫn phỏng vấn theo chủ đề, đếm người tham gia và đánh dấu thiếu bằng chứng."
    }),
    "blameless-postmortem": Object.freeze({
        id: "blameless-postmortem", owner: "MocAI", capability: "coordination",
        sourceAdaptation: "Claude-Skills project-management/execution/post-mortem",
        status: "native-js", handler: structurePostMortem,
        description: "Chuẩn hóa timeline sự cố, yếu tố góp phần và kiểm tra action item có owner/tiêu chí/ngày hạn."
    }),
    "release-notes": Object.freeze({
        id: "release-notes", owner: "MocAI", capability: "presentation",
        sourceAdaptation: "Claude-Skills project-management/execution/release-notes",
        status: "native-js", handler: generateReleaseNotes,
        description: "Phân loại thay đổi thành breaking, deprecated, feature, improvement và fix."
    }),
    "test-scenario-audit": Object.freeze({
        id: "test-scenario-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills project-management/execution/test-scenarios",
        status: "native-js", handler: auditTestScenarios,
        description: "Kiểm tra độ phủ happy, edge, error, empty, accessibility, security và P0."
    }),
    "project-status-update": Object.freeze({
        id: "project-status-update", owner: "MocAI", capability: "communication",
        sourceAdaptation: "Claude-Skills project-management/execution/status-update-generator",
        status: "native-js", handler: generateProjectStatusUpdate,
        description: "Tạo báo cáo dự án theo Highlights, Blockers, Risks, Asks, Next; kiểm tra kỷ luật trạng thái R/Y/G và dữ kiện thiếu."
    }),
    "issue-triage-audit": Object.freeze({
        id: "issue-triage-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills project-management/execution/issue-triage",
        status: "native-js", handler: auditIssueTriage,
        description: "Kiểm tra state machine issue, transition bất hợp lệ, lỗi chưa tái hiện và brief bàn giao thiếu."
    }),
    "meeting-summary": Object.freeze({
        id: "meeting-summary", owner: "MocAI", capability: "synthesis",
        sourceAdaptation: "Claude-Skills project-management/execution/summarize-meeting",
        status: "native-js", handler: summarizeMeeting,
        description: "Cấu trúc ghi chú họp thành quyết định, action item có owner/ngày hạn và câu hỏi còn mở; không bịa dữ kiện."
    }),
    "experiment-design": Object.freeze({
        id: "experiment-design", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills project-management/discovery/brainstorm-experiments",
        status: "native-js", handler: designProductExperiments,
        description: "Kiểm tra giả thuyết XYZ, pass bar, timebox, segment, counter-metric, cỡ mẫu tối thiểu và gợi ý phương pháp thử."
    }),
    "plan-decision-audit": Object.freeze({
        id: "plan-decision-audit", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills project-management/discovery/plan-grilling",
        status: "native-js", handler: auditPlanDecisionLog,
        description: "Kiểm tra decision log, prerequisite, frontier theo vòng, recommendation, nguồn dữ kiện và giả định cần xác nhận."
    }),
    "workflow-spec-audit": Object.freeze({
        id: "workflow-spec-audit", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills project-management/discovery/plan-grilling",
        status: "native-js", handler: auditWorkflowSpecification,
        description: "Kiểm tra workflow spec có trigger, actor, bước, checkpoint, output, done criteria và câu hỏi mở."
    }),
    "agent-system-design": Object.freeze({
        id: "agent-system-design", owner: "MocAI", capability: "coordination",
        sourceAdaptation: "Claude-Skills engineering/agent-designer",
        status: "native-js", handler: designAgentSystem,
        description: "Thiết kế blueprint kiến trúc một Mộc orchestrator, vai trò capability, tool contracts và guardrails; không tạo agent độc lập."
    }),
    "tool-protocol-schema": Object.freeze({
        id: "tool-protocol-schema", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/agent-protocol",
        status: "native-js", handler: buildToolProtocolSchema,
        description: "Sinh schema công cụ cho MCP, OpenAI function calling hoặc A2A từ hợp đồng tham số có kiểu và mô tả."
    }),
    "agent-evaluation": Object.freeze({
        id: "agent-evaluation", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/agentic-evaluation-framework",
        status: "native-js", handler: evaluateAgentRuns,
        description: "Chấm run theo rubric có trọng số, so sánh cặp và tính tỷ lệ đồng thuận người chấm từ dữ liệu đã ghi."
    }),
    "ai-security-audit": Object.freeze({
        id: "ai-security-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/ai-security",
        status: "native-js", handler: auditAISecurityText,
        description: "Quét mẫu rủi ro tĩnh trong code, prompt và tool descriptions; chỉ là pre-scan heuristic."
    }),
    "code-review-precheck": Object.freeze({
        id: "code-review-precheck", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/code-reviewer",
        status: "native-js", handler: reviewCodeDiff,
        description: "Rà soát sơ bộ dòng thêm trong diff để tìm secret, SQL nối chuỗi, debug, lint bypass, TODO và TypeScript any."
    }),
    "focused-fix-scope": Object.freeze({
        id: "focused-fix-scope", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/focused-fix",
        status: "native-js", handler: auditFocusedFixScope,
        description: "Kiểm tra phạm vi diff, ngân sách file/dòng, allowlist và regression-test gate cho bản sửa lỗi tối thiểu."
    }),
    "pipeline-audit": Object.freeze({
        id: "pipeline-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/ci-cd-pipeline-builder",
        status: "native-js", handler: auditCICDPipeline,
        description: "Quét CI pipeline dạng text để phát hiện ref action mutable, secret, permission rộng, job thiếu timeout và deploy gate."
    }),
    "dependency-inventory-audit": Object.freeze({
        id: "dependency-inventory-audit", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/dependency-auditor",
        status: "native-js", handler: auditDependencyInventory,
        description: "Kiểm tra inventory dependency, chính sách license và phân kỳ SemVer; không thay thế CVE scanner live."
    }),
    "performance-analysis": Object.freeze({
        id: "performance-analysis", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/performance-profiler",
        status: "native-js", handler: analyzePerformanceEvidence,
        description: "So sánh benchmark, percentile endpoint, tín hiệu N+1 và xu hướng tài nguyên từ log/snapshot được cung cấp."
    }),
    "playwright-report-audit": Object.freeze({
        id: "playwright-report-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/playwright-pro",
        status: "native-js", handler: analyzePlaywrightReports,
        description: "Tóm tắt Playwright JSON reports, flaky/failed/slow tests và độ phủ lexical giữa test với user flows."
    }),
    "prompt-governance-audit": Object.freeze({
        id: "prompt-governance-audit", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/prompt-governance",
        status: "native-js", handler: auditPromptGovernance,
        description: "Kiểm tra prompt theo nhóm injection, safety, bias và quality bằng pattern tĩnh."
    }),
    "spec-requirements-audit": Object.freeze({
        id: "spec-requirements-audit", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills engineering/spec-driven-workflow",
        status: "native-js", handler: auditSpecification,
        description: "Trích yêu cầu normative, gắn ID ổn định theo baseline, phát hiện từ mơ hồ và kiểm tra trace coverage khai báo."
    }),
    "context-budget-plan": Object.freeze({
        id: "context-budget-plan", owner: "MocAI", capability: "information-management",
        sourceAdaptation: "Claude-Skills engineering/context-engine",
        status: "native-js", handler: planContextBudget,
        description: "Ước lượng token, phân bổ ngân sách ngữ cảnh và xếp thứ tự loại nội dung ưu tiên thấp."
    }),
    "runbook-audit": Object.freeze({
        id: "runbook-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/runbook-generator",
        status: "native-js", handler: auditRunbook,
        description: "Kiểm tra cấu trúc runbook, bước xác minh, rollback, escalation, placeholder, credential và ngày xác minh."
    }),
    "security-audit-ledger": Object.freeze({
        id: "security-audit-ledger", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/security-audit",
        status: "native-js", handler: validateSecurityAuditLedger,
        description: "Kiểm định coverage ledger và provenance của finding; không tự thực hiện pentest hoặc tạo hunter/verifier agents."
    }),
    "architecture-review": Object.freeze({
        id: "architecture-review", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills engineering/senior-architect",
        status: "native-js", handler: reviewArchitecture,
        description: "Phân tích import graph, cycle, fan-out, layer violation và dựng Mermaid/ADR từ module inventory được cung cấp."
    }),
    "test-quality-audit": Object.freeze({
        id: "test-quality-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/senior-qa + engineering/tdd-guide",
        status: "native-js", handler: auditTestQuality,
        description: "Rà soát assertion, fixed sleep, tên test, LCOV coverage và cổng RED/GREEN/REFACTOR khai báo."
    }),
    "technical-debt-plan": Object.freeze({
        id: "technical-debt-plan", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills engineering/tech-debt-tracker",
        status: "native-js", handler: prioritizeTechnicalDebt,
        description: "Xếp hạng debt inventory theo cost-of-delay, WSJF hoặc RICE và lập capacity plan theo sprint."
    }),
    "tech-stack-evaluation": Object.freeze({
        id: "tech-stack-evaluation", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/tech-stack-evaluator",
        status: "native-js", handler: evaluateTechnologyOptions,
        description: "So sánh lựa chọn công nghệ theo trọng số, yêu cầu evidence và ước tính TCO 5 năm từ dữ liệu đầu vào."
    }),
    "skill-package-audit": Object.freeze({
        id: "skill-package-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/skill-tester + engineering/write-a-skill",
        status: "native-js", handler: auditSkillPackage,
        description: "Kiểm tra frontmatter, activation description, giới hạn tài liệu, section bắt buộc và collision mô tả Skill."
    }),
    "code-tour": Object.freeze({
        id: "code-tour", owner: "MocAI", capability: "presentation",
        sourceAdaptation: "Claude-Skills engineering/code-tour",
        status: "native-js", handler: auditCodeTour,
        description: "Kiểm tra tour đọc code theo thứ tự, ghi chú lý do, câu hỏi, gotcha và trạng thái anchor được cung cấp."
    }),
    "codebase-onboarding": Object.freeze({
        id: "codebase-onboarding", owner: "MocAI", capability: "presentation",
        sourceAdaptation: "Claude-Skills engineering/codebase-onboarding",
        status: "native-js", handler: buildOnboardingGuide,
        description: "Tạo bản nháp onboarding theo stack, entry point, key files, setup commands, environment và TODO còn thiếu."
    }),
    "data-quality-audit": Object.freeze({
        id: "data-quality-audit", owner: "MocAI", capability: "evidence-calibration",
        sourceAdaptation: "Claude-Skills engineering/data-quality-auditor",
        status: "native-js", handler: auditDataQuality,
        description: "Chạy rule checks trên rows, kiểm tra freshness và schema drift từ snapshot do caller cung cấp."
    }),
    "module-depth-analysis": Object.freeze({
        id: "module-depth-analysis", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills engineering/deep-module-design",
        status: "native-js", handler: analyzeModuleDepth,
        description: "Xếp hạng module shallow, pass-through, leaky và rà soát proposal interface từ metrics được cung cấp."
    }),
    "design-system-audit": Object.freeze({
        id: "design-system-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/design-auditor",
        status: "native-js", handler: auditDesignTokens,
        description: "Kiểm tra token màu, giá trị màu không quản lý, contrast AA và alt ảnh trong HTML tĩnh."
    }),
    "documentation-drift-audit": Object.freeze({
        id: "documentation-drift-audit", owner: "MocAI", capability: "information-management",
        sourceAdaptation: "Claude-Skills engineering/doc-drift-detector",
        status: "native-js", handler: auditDocumentationDrift,
        description: "Dò link nội bộ gãy, symbol có thể lỗi thời và ngày review tài liệu dựa trên inventory caller cung cấp."
    }),
    "domain-glossary-audit": Object.freeze({
        id: "domain-glossary-audit", owner: "MocAI", capability: "language",
        sourceAdaptation: "Claude-Skills engineering/domain-modeling",
        status: "native-js", handler: lintDomainGlossary,
        description: "Lint thuật ngữ canonical, owner, alias bị cấm và trường bắt buộc của ADR."
    }),
    "git-command-safety": Object.freeze({
        id: "git-command-safety", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/git-guardrails",
        status: "native-js", handler: auditGitCommandSafety,
        description: "Đánh giá lệnh Git có nguy cơ phá hủy dữ liệu hoặc sửa lịch sử branch được bảo vệ; không cài hook hay thực thi lệnh."
    }),
    "interface-refinement-audit": Object.freeze({
        id: "interface-refinement-audit", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/interface-refinement",
        status: "native-js", handler: auditInterfaceRefinement,
        description: "Kiểm tra pattern UI tĩnh, change scope, preservation boundaries và evidence plan trước một lượt refinement."
    }),
    "pr-description": Object.freeze({
        id: "pr-description", owner: "MocAI", capability: "presentation",
        sourceAdaptation: "Claude-Skills engineering/pr-description-writer",
        status: "native-js", handler: preparePRDescription,
        description: "Soạn PR body có summary, why, evidence, verify, merge risk và rollback dựa trên file list/diff."
    }),
    "pr-review-analysis": Object.freeze({
        id: "pr-review-analysis", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills engineering/pr-review-expert",
        status: "native-js", handler: analyzePRBlastRadius,
        description: "Ước lượng blast radius từ dependency graph, quét một số pattern diff và kiểm tra thay đổi contract/test."
    }),
    "rag-pipeline-design": Object.freeze({
        id: "rag-pipeline-design", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills engineering/rag-architect",
        status: "native-js", handler: designRagPipeline,
        description: "Thiết kế blueprint RAG, chunking, retrieval, safeguards, ground-truth eval và estimate có đầu vào."
    }),
    "release-management": Object.freeze({
        id: "release-management", owner: "MocAI", capability: "coordination",
        sourceAdaptation: "Claude-Skills engineering/release-manager",
        status: "native-js", handler: planReleaseManagement,
        description: "Tính SemVer từ Conventional Commits và kiểm tra release gates, rollback, communications, monitoring."
    }),
    "roadmap-communication": Object.freeze({
        id: "roadmap-communication", owner: "MocAI", capability: "communication",
        sourceAdaptation: "Claude-Skills project-management/execution/roadmap-communication",
        status: "native-js", handler: communicateRoadmap,
        description: "Tạo roadmap variants internal/executive/customer và giữ ID, status, date policy nhất quán."
    }),
    "story-map": Object.freeze({
        id: "story-map", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills project-management/execution/story-mapping",
        status: "native-js", handler: buildStoryMap,
        description: "Lập journey backbone, task body và kiểm tra walking-skeleton cho release đầu."
    }),
    "agile-product-owner": Object.freeze({
        id: "agile-product-owner", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills product-team/agile-product-owner",
        status: "native-js", handler: manageAgileBacklog,
        description: "Tạo user story, kiểm tra INVEST/Given-When-Then, tách story quá lớn và xếp sprint theo capacity."
    }),
    "design-direction-spec": Object.freeze({
        id: "design-direction-spec", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills product-team/design-direction",
        status: "native-js", handler: generateDesignDirectionSpec,
        description: "Sinh hướng thiết kế, palette, typography, spacing, motion và chart suggestions từ brief có kiểm soát contrast."
    }),
    "design-token-system": Object.freeze({
        id: "design-token-system", owner: "MocAI", capability: "practical-execution",
        sourceAdaptation: "Claude-Skills product-team/design-system-lead + product-team/ui-design-system",
        status: "native-js", handler: generateDesignTokenSystem,
        description: "Tạo bộ token primitive/semantic/component, stylesheet nền và contrast gate từ brand color."
    }),
    "user-research-design": Object.freeze({
        id: "user-research-design", owner: "MocAI", capability: "synthesis",
        sourceAdaptation: "Claude-Skills product-team/product-designer + product-team/ux-researcher-designer",
        status: "native-js", handler: generateUserResearchArtifacts,
        description: "Tổng hợp persona từ rows, journey map có evidence và usability metrics/SUS từ raw responses."
    }),
    "product-management-toolkit": Object.freeze({
        id: "product-management-toolkit", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills product-team/product-manager-toolkit",
        status: "native-js", handler: scoreProductManagement,
        description: "RICE, capacity roadmap, kiểm tra interview questions và PRD completeness."
    }),
    "product-strategy-audit": Object.freeze({
        id: "product-strategy-audit", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills product-team/product-strategist",
        status: "native-js", handler: auditProductStrategy,
        description: "Kiểm tra OKR/KR alignment, outcome metrics, PESTEL evidence và source-backed TAM/SAM/SOM."
    }),
    "spec-to-repo-plan": Object.freeze({
        id: "spec-to-repo-plan", owner: "MocAI", capability: "planning-coordination",
        sourceAdaptation: "Claude-Skills product-team/spec-to-repo",
        status: "native-js", handler: decomposeSpecToRepo,
        description: "Chuyển capability list thành ticket, dependency waves, branch audit, PR scope và release window."
    }),
    "ux-copy-audit": Object.freeze({
        id: "ux-copy-audit", owner: "MocAI", capability: "language",
        sourceAdaptation: "Claude-Skills product-team/ux-writing",
        status: "native-js", handler: auditUXCopy,
        description: "Rà soát microcopy về blame, error recovery, empty state, vague labels, glossary, casing và translation overflow."
    }),
    "business-intelligence": Object.freeze({
        id:"business-intelligence",owner:"MocAI",capability:"evidence-calibration",sourceAdaptation:"Claude-Skills data-analytics/business-intelligence",
        status:"native-js",handler:analyzeBusinessMetrics,description:"Theo dõi KPI theo kỳ, đối chiếu target, xu hướng và trạng thái dữ liệu thiếu từ metric snapshot được cung cấp."
    }),
    "data-analyst": Object.freeze({
        id:"data-analyst",owner:"MocAI",capability:"calculation",sourceAdaptation:"Claude-Skills data-analytics/data-analyst",
        status:"native-js",handler:profileDataExport,description:"Profile CSV/JSON, missingness, unique values, numeric summary và cảnh báo SQL lexical."
    }),
    "data-storytelling": Object.freeze({
        id:"data-storytelling",owner:"MocAI",capability:"presentation",sourceAdaptation:"Claude-Skills data-analytics/data-storytelling",
        status:"native-js",handler:auditDataStory,description:"Đối chiếu số liệu trong bản thảo với results, kiểm tra tham chiếu hình, nguồn chart và caveat."
    }),
    "statistical-analyst": Object.freeze({
        id:"statistical-analyst",owner:"MocAI",capability:"calculation",sourceAdaptation:"Claude-Skills data-analytics/statistical-analyst",
        status:"native-js",handler:analyzeStatisticalQuestion,description:"Tóm tắt thống kê mô tả, Wilson interval, assumptions và hiệu chỉnh Bonferroni từ kết quả kiểm định đầu vào."
    }),
    "survey-analyzer": Object.freeze({
        id:"survey-analyzer",owner:"MocAI",capability:"evidence-calibration",sourceAdaptation:"Claude-Skills data-analytics/survey-analyzer",
        status:"native-js",handler:analyzeSurvey,description:"Tóm tắt tỷ lệ hoàn thành, phân phối câu trả lời, bảng chéo và tần suất từ khóa phản hồi mở."
    }),
    "learning-workspace": Object.freeze({
        id:"learning-workspace",owner:"MocAI",capability:"planning-coordination",sourceAdaptation:"Claude-Skills personal-productivity/learning-workspace",
        status:"native-js",handler:createLearningWorkspace,description:"Tạo chương trình học nhiều buổi, mục tiêu bài học và lịch ôn tập truy hồi cách quãng."
    }),
    "docx-toolkit": Object.freeze({
        id:"docx-toolkit",owner:"MocAI",capability:"practical-execution",sourceAdaptation:"Claude-Skills documents/docx-toolkit",
        status:"native-js",handler:input=>auditOfficeDocument({...input,kind:"docx"}),description:"Rà soát metadata DOCX đã trích xuất, cấp heading, comments và tracked changes."
    }),
    "pdf-toolkit": Object.freeze({
        id:"pdf-toolkit",owner:"MocAI",capability:"practical-execution",sourceAdaptation:"Claude-Skills documents/pdf-toolkit",
        status:"native-js",handler:input=>auditOfficeDocument({...input,kind:"pdf"}),description:"Rà soát metadata, JavaScript, launch actions, encryption và embedded files từ PDF inspection report."
    }),
    "pptx-toolkit": Object.freeze({
        id:"pptx-toolkit",owner:"MocAI",capability:"practical-execution",sourceAdaptation:"Claude-Skills documents/pptx-toolkit",
        status:"native-js",handler:input=>auditOfficeDocument({...input,kind:"pptx"}),description:"Rà soát mật độ chữ, hidden slides, speaker notes và animation từ slide inventory."
    }),
    "xlsx-toolkit": Object.freeze({
        id:"xlsx-toolkit",owner:"MocAI",capability:"practical-execution",sourceAdaptation:"Claude-Skills documents/xlsx-toolkit",
        status:"native-js",handler:input=>auditOfficeDocument({...input,kind:"xlsx"}),description:"Rà soát hidden sheets, external references, formula errors và data validation từ workbook inventory."
    }),
    "knowledge-ops": Object.freeze({
        id:"knowledge-ops",owner:"MocAI",capability:"information-management",sourceAdaptation:"Claude-Skills business-operations/knowledge-ops",
        status:"native-js",handler:auditKnowledgeBase,description:"Kiểm tra kho tri thức theo inventory: stale pages, owner gaps, broken links, orphan và duplicate title."
    }),
    "process-mapper": Object.freeze({
        id:"process-mapper",owner:"MocAI",capability:"planning-coordination",sourceAdaptation:"Claude-Skills business-operations/process-mapper",
        status:"native-js",handler:mapAndImproveProcess,description:"Lập bản đồ quy trình theo dependency, cycle time, handoff, bottleneck và xếp hạng cơ hội cải tiến."
    }),
    "md-document": Object.freeze({
        id:"md-document",owner:"MocAI",capability:"presentation",sourceAdaptation:"Claude-Skills markdown-html/md-document",
        status:"native-js",handler:renderMarkdownDocument,description:"Tạo HTML tự chứa cơ bản từ Markdown, mục lục, anchor, kiểm tra footnote và print profile."
    }),
    "md-review": Object.freeze({
        id:"md-review",owner:"MocAI",capability:"practical-execution",sourceAdaptation:"Claude-Skills markdown-html/md-review",
        status:"native-js",handler:reviewMarkdownPublication,description:"Kiểm tra cấu trúc heading, local links, frontmatter, readability heuristics và publication gate."
    }),
    "md-slides": Object.freeze({
        id:"md-slides",owner:"MocAI",capability:"presentation",sourceAdaptation:"Claude-Skills markdown-html/md-slides",
        status:"native-js",handler:buildMarkdownSlides,description:"Chia Markdown thành slide outline, kiểm tra mật độ nội dung và ước tính runsheet theo thời lượng."
    }),
    "handoff": Object.freeze({
        id:"handoff",owner:"MocAI",capability:"coordination",sourceAdaptation:"Claude-Skills workflow/handoff",
        status:"native-js",handler:packageHandoffContext,description:"Đóng gói trạng thái, quyết định, rủi ro, nguồn và next steps thành context handoff có kiểm tra placeholder."
    }),
    "session-retro": Object.freeze({
        id:"session-retro",owner:"MocAI",capability:"evidence-calibration",sourceAdaptation:"Claude-Skills workflow/session-retro",
        status:"native-js",handler:reviewSessionRetro,description:"Tổng hợp structured session events, lỗi, thời lượng và action items có owner/fix placement."
    }),
    "evidence-research-workbench": Object.freeze({
        id:"evidence-research-workbench",owner:"MocAI",capability:"evidence-calibration",
        sourceAdaptation:"Claude-Skills research/dossier + research/litreview",
        status:"native-js",handler:runEvidenceResearch,
        description:"Một workbench nghiên cứu thống nhất gồm dossier, literature review và chế độ kết hợp; giữ riêng các quy tắc kiểm định nguồn, fact/inference, PICO/PEO/SPIDER và tổng hợp chủ đề."
    }),
    "progress-reporting": Object.freeze({
        id: "progress-reporting", owner: "MocAI", capability: "coordination",
        sourceAdaptation: "Moc native operational capability",
        status: "native-js", handler: runProgressReporting,
        description: "Theo dõi vòng đời tác vụ, bước thực hiện, tiến độ, blocker, bằng chứng kiểm thử và tạo báo cáo trạng thái cho Mộc."
    })
});

const NATIVE_SKILL_ALIASES = Object.freeze({
    "research-dossier": Object.freeze({target:"evidence-research-workbench",mode:"dossier"}),
    "literature-review": Object.freeze({target:"evidence-research-workbench",mode:"literature-review"}),

    // Stable source-path aliases: all 12 duplicate groups resolve to one canonical native handler.
    "engineering/agent-workflow-designer": Object.freeze({target:"dependency-mapping"}),
    "project-management/execution/dependency-map": Object.freeze({target:"dependency-mapping"}),
    "engineering/ai-security": Object.freeze({target:"ai-security-audit"}),
    "engineering/skill-security-auditor": Object.freeze({target:"ai-security-audit"}),
    "engineering/design-auditor": Object.freeze({target:"design-system-audit"}),
    "markdown-html/design-system": Object.freeze({target:"design-system-audit"}),
    "engineering/playwright-pro": Object.freeze({target:"playwright-report-audit"}),
    "engineering/qa-browser-automation": Object.freeze({target:"playwright-report-audit"}),
    "engineering/prompt-engineer-toolkit": Object.freeze({target:"prompt-governance-audit"}),
    "engineering/prompt-governance": Object.freeze({target:"prompt-governance-audit"}),
    "engineering/senior-qa": Object.freeze({target:"test-quality-audit"}),
    "engineering/tdd-guide": Object.freeze({target:"test-quality-audit"}),
    "engineering/skill-tester": Object.freeze({target:"skill-package-audit"}),
    "engineering/write-a-skill": Object.freeze({target:"skill-package-audit"}),
    "project-management/discovery/interview-synthesis": Object.freeze({target:"interview-evidence-synthesis"}),
    "product-team/research-summarizer": Object.freeze({target:"interview-evidence-synthesis"}),
    "project-management/execution/roadmap-communication": Object.freeze({target:"roadmap-communication"}),
    "product-team/roadmap-communicator": Object.freeze({target:"roadmap-communication"}),
    "product-team/design-system-lead": Object.freeze({target:"design-token-system"}),
    "product-team/ui-design-system": Object.freeze({target:"design-token-system"}),
    "product-team/product-designer": Object.freeze({target:"user-research-design"}),
    "product-team/ux-researcher-designer": Object.freeze({target:"user-research-design"}),
    "research/dossier": Object.freeze({target:"evidence-research-workbench",mode:"dossier"}),
    "research/litreview": Object.freeze({target:"evidence-research-workbench",mode:"literature-review"})
});

export function validateNativeSkillRegistry() {
    const invalid = [];
    const handlers = new Map();
    for (const [key, item] of Object.entries(NATIVE_SKILL_DEFINITIONS)) {
        if (!item || item.id !== key) invalid.push({ id: key, reason: "id-mismatch" });
        if (typeof item?.handler !== "function") invalid.push({ id: key, reason: "handler-missing" });
        else {
            const previous = handlers.get(item.handler);
            if (previous) invalid.push({ id: key, reason: "handler-reused", sharedWith: previous });
            else handlers.set(item.handler, key);
        }
    }
    for (const [alias, item] of Object.entries(NATIVE_SKILL_ALIASES)) {
        if (!NATIVE_SKILL_DEFINITIONS[item.target]) invalid.push({ id: alias, reason: "alias-target-missing" });
        if (item.mode !== undefined && (typeof item.mode !== "string" || !item.mode.trim())) invalid.push({ id: alias, reason: "alias-mode-invalid" });
    }
    return {
        ok: invalid.length === 0,
        totalSkills: Object.keys(NATIVE_SKILL_DEFINITIONS).length,
        totalAliases: Object.keys(NATIVE_SKILL_ALIASES).length,
        invalid
    };
}

export function getNativeSkillInfo(skillId) {
    const key=String(skillId ?? "").trim();
    const alias=NATIVE_SKILL_ALIASES[key];
    const item=NATIVE_SKILL_DEFINITIONS[alias?.target || key];
    if (!item) return null;
    const { handler, ...publicInfo } = item;
    return alias ? {...publicInfo,id:key,aliasOf:alias.target,defaultMode:alias.mode} : {...publicInfo};
}

export function runNativeSkill(skillId, input = {}) {
    const key=String(skillId ?? "").trim();
    const alias=NATIVE_SKILL_ALIASES[key];
    const item=NATIVE_SKILL_DEFINITIONS[alias?.target || key];
    if (!item) return { ok: false, status: "unavailable", code: "MOC_SKILL_NOT_FOUND" };
    return item.handler(alias ? {...input,mode:input?.mode || alias.mode} : input);
}

export const CapabilityEngine = Object.freeze({
    analyzeLanguageTask,reviewEditorialText,runAccessibilityAudit,mapAssumptions,mapDependencies,generateChangelog,rankProductIdeas,synthesizeInterviewEvidence,structurePostMortem,generateReleaseNotes,auditTestScenarios,generateProjectStatusUpdate,auditIssueTriage,summarizeMeeting,designProductExperiments,auditPlanDecisionLog,auditWorkflowSpecification,designAgentSystem,buildToolProtocolSchema,evaluateAgentRuns,auditAISecurityText,reviewCodeDiff,auditFocusedFixScope,auditCICDPipeline,auditDependencyInventory,analyzePerformanceEvidence,analyzePlaywrightReports,auditPromptGovernance,auditSpecification,planContextBudget,auditRunbook,validateSecurityAuditLedger,reviewArchitecture,prioritizeTechnicalDebt,evaluateTechnologyOptions,auditSkillPackage,auditTestQuality,auditCodeTour,buildOnboardingGuide,auditDataQuality,analyzeModuleDepth,auditDesignTokens,auditDocumentationDrift,lintDomainGlossary,auditGitCommandSafety,auditInterfaceRefinement,preparePRDescription,analyzePRBlastRadius,designRagPipeline,planReleaseManagement,communicateRoadmap,buildStoryMap,manageAgileBacklog,generateDesignDirectionSpec,generateDesignTokenSystem,gradeResearchInsights,runResearchSynthesis,generateUserResearchArtifacts,scoreProductManagement,auditProductStrategy,decomposeSpecToRepo,auditUXCopy,runProgressReporting,validateBugDiagnosis,routeSkillIntent,evaluateAgentTranscript,runNativeSkill,getNativeSkillInfo,comprehendText,answerFromEvidence,synthesizeEvidence,
    calibrateEvidence,buildExecutionPlan,calculateExpression,validateLiteraryInsight,
    prepareInformationRecord,analyzeCommunicationSignals,preparePresentation,
    resolveDomainExpertise,preparePracticalExecution,runCapability
});

export const SkillEngine = Object.freeze({
    listCapabilities:()=>[...CAPABILITY_IDS],
    listSharedSkills:()=>SHARED_SKILLS.map(item=>({...item,objectives:[...item.objectives]})),
    listCapabilityIds:()=>Object.keys(CAPABILITY_SKILL_PROFILES).sort(),
    listNativeSkills:()=>Object.values(NATIVE_SKILL_DEFINITIONS).map(({handler,...item})=>({...item})),
    getNativeSkillInfo,
    validateNativeSkillRegistry,
    runNativeSkill,
    runCapability,
    getCapabilitySkillProfile,
    validateCapabilitySkillRegistry
});
