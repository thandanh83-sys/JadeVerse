/**
 * Mộc's literature-game capability.
 *
 * This is a controlled capability owned and invoked by MocAI, not another AI,
 * agent, model, knowledge base, or independent decision-maker.
 * It reads the existing DataHub and fails closed when evidence is insufficient.
 */
import { isRecommendationWork, isVerifiedSingleAuthorAttribution } from "../work-policy.js";

const MODE_ROWS = [
  ["01","literature-quiz","Đố vui văn học","recognition"],
  ["02","guess-work","Đoán tác phẩm","recognition"],
  ["03","guess-author","Đoán tác giả","recognition"],
  ["04","mixed","Trộn ngẫu nhiên","recognition"],
  ["05","guess-character","Đoán nhân vật","recognition"],
  ["06","guess-quote","Đoán câu thơ / câu văn","recognition"],
  ["07","guess-genre-from-excerpt","Đoán thể loại từ đoạn trích","recognition"],
  ["08","guess-literary-period","Đoán giai đoạn / trào lưu","recognition"],
  ["09","guess-rhetorical-device","Đoán biện pháp tu từ","recognition"],
  ["10","guess-allusion","Đoán điển tích – điển cố","recognition"],
  ["11","true-false-explain","Đúng / Sai có giải thích","assessment"],
  ["12","find-error","Tìm lỗi sai","assessment"],
  ["13","four-options","Bốn đáp án","assessment"],
  ["14","match-pairs","Ghép cặp","ordering"],
  ["15","sequence-events","Sắp xếp thứ tự","ordering"],
  ["16","fill-blank","Điền vào chỗ trống","ordering"],
  ["17","story-guess","Mộc kể — bạn đoán","story"],
  ["18","character-roleplay","Đóng vai nhân vật","story"],
  ["19","author-interview","Phỏng vấn tác giả","story"],
  ["20","literary-investigation","Điều tra văn học","story"],
  ["21","continue-writing","Viết tiếp đoạn văn","creative"],
  ["22","change-perspective","Đổi góc nhìn","creative"],
  ["23","duel-moc","Đấu trí với Mộc","creative"],
  ["24","speed-run","Đua tốc độ","creative"],
  ["25","daily-challenge","Thử thách hàng ngày","special"],
  ["26","topic-play","Chơi theo chủ đề","special"],
  ["27","school-grade","Chơi theo lớp / ôn thi","special"],
  ["28","survival","Sinh tồn","special"],
  ["29","author-focus","Theo tác giả","special"],
  ["30","work-focus","Theo tác phẩm","special"]
];
export const MOC_GAME_MODES = Object.freeze(MODE_ROWS.map(([id,key,name,group]) =>
  Object.freeze({ id, key, name, group, status: "available" })
));
const MODE_BY_KEY = new Map(MOC_GAME_MODES.map(mode => [mode.key, mode]));
const OPTION_KEYS = ["A","B","C","D"];
const clean = value => typeof value === "string" ? value.trim() : "";
const list = value => Array.isArray(value) ? value.filter(item => item != null && String(item).trim()).map(item => typeof item === "string" ? item.trim() : item) : [];
const normalize = value => clean(String(value ?? "")).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").toLocaleLowerCase("vi").replace(/[^a-z0-9]+/g," ").trim();
const unique = values => [...new Map(values.map(value => [normalize(value), value])).values()].filter(value => normalize(value));
const pick = (values, random) => values.length ? values[Math.min(values.length - 1, Math.floor(random() * values.length))] : null;
const shuffle = (values, random) => {
  const output = [...values];
  for (let i=output.length-1;i>0;i-=1) {
    const j=Math.floor(random()*(i+1));
    [output[i],output[j]]=[output[j],output[i]];
  }
  return output;
};
const seededRandom = seed => {
  let value = 2166136261;
  for (const char of String(seed)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

function hasVerifiedBibliography(work) {
  return Boolean(work && work.verificationStatus === "verified" && isRecommendationWork(work));
}
function hasPublicDomainText(record) {
  return record?.copyrightStatus === "public-domain";
}
function recordId(record) {
  return clean(String(record?.id ?? ""));
}
function makeOptions(correct, pool, random) {
  const wrong = shuffle(unique(pool).filter(value => normalize(value) !== normalize(correct)), random).slice(0,3);
  if (!clean(String(correct ?? "")) || wrong.length !== 3) return null;
  const values = shuffle([String(correct), ...wrong.map(String)], random);
  return Object.fromEntries(OPTION_KEYS.map((key,index)=>[key,values[index]]));
}
function sourceRef(work, field, value) {
  return { id: recordId(work), group: "tinh-hoa", field, value };
}
function resultQuestion({ mode, kind="choice", prompt, options=null, answer=null, explanation="", evidence=[], work=null, interaction=null, difficulty="easy" }) {
  return {
    mode, kind, prompt, options, answer, explanation, difficulty,
    evidence: evidence.filter(Boolean),
    sourceIds: [...new Set(evidence.filter(Boolean).map(item=>item.id))],
    workId: work ? recordId(work) : null,
    interaction
  };
}

export function createMocGameCapability({ dataHub, respondWithMoc = null, random = Math.random, now = () => new Date() } = {}) {
  if (!dataHub || typeof dataHub.getAllWorks !== "function" || typeof dataHub.getMetadata !== "function") {
    throw new TypeError("Mộc game capability requires the existing DataHub.");
  }
  const sessions = new Map();

  const verifiedWorks = () => dataHub.getAllWorks().filter(hasVerifiedBibliography);
  const verifiedPairs = () => verifiedWorks().filter(isVerifiedSingleAuthorAttribution).map(work => {
    const authorName = clean(work.author) || list(work.authors).map(String).join(", ");
    const resolved = clean(work.authorId)
      ? { id: clean(work.authorId), group: "ky-tai" }
      : (authorName ? dataHub.resolveIdFromQuery?.(authorName) : null);
    const authorMeta = resolved?.id ? dataHub.getMetadata(resolved.id) : null;
    if (!authorName || resolved?.group !== "ky-tai" || authorMeta?.group !== "ky-tai") return null;
    return { work, authorName, authorId: resolved.id, author: authorMeta.data };
  }).filter(Boolean);
  const getDetail = async work => {
    const detail = await dataHub.getDetail(recordId(work));
    return detail && typeof detail === "object" ? { ...work, ...detail } : work;
  };
  const verifiedTextRecord = async work => {
    const detail = await getDetail(work);
    if (!hasPublicDomainText(detail)) return null;
    return detail;
  };
  const answerFromFact = (work, field) => {
    const value = work?.[field];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (Array.isArray(value) && value.length) return value[0];
    return null;
  };

  async function buildActivity(modeKey, options = {}, sessionRandom = random) {
    const mode = MODE_BY_KEY.get(modeKey);
    if (!mode) return { ok:false, code:"UNKNOWN_GAME_MODE" };
    const works = verifiedWorks();
    const pairs = verifiedPairs();
    const difficulty = ["easy","medium","hard"].includes(options.difficulty) ? options.difficulty : "easy";
    const fail = code => ({ ok:false, code, message:"Mộc chưa có đủ dữ liệu đã xác minh để tạo lượt chơi này." });
    const choice = (work, field, prompt, explanation = "") => {
      const correct = answerFromFact(work, field);
      if (correct == null) return null;
      const pool = works.flatMap(item => {
        const value = item[field];
        return Array.isArray(value) ? value : [value];
      }).filter(value => typeof value === "string" && value.trim());
      const opts = makeOptions(correct, pool, sessionRandom);
      if (!opts) return null;
      return resultQuestion({
        mode:modeKey, prompt, options:opts, answer:OPTION_KEYS.find(key=>opts[key]===String(correct)),
        explanation: explanation || "Đáp án được đối chiếu trực tiếp với hồ sơ tác phẩm đã xác minh.",
        work, difficulty, evidence:[sourceRef(work,field,correct)]
      });
    };

    if (modeKey === "mixed") {
      const available = ["literature-quiz","guess-work","guess-author","guess-literary-period","true-false-explain","four-options","topic-play","author-focus","work-focus"];
      const candidates = shuffle(available, sessionRandom);
      for (const candidate of candidates) {
        const generated = await buildActivity(candidate, options, sessionRandom);
        if (generated.ok) return generated;
      }
      return fail("NO_VERIFIED_QUESTION_AVAILABLE");
    }
    if (modeKey === "guess-genre-from-excerpt") {
      const candidates=[];
      for(const work of works){const detail=await verifiedTextRecord(work);if(!detail)continue;const excerpt=list(detail.excerpts||detail.quotes).find(value=>typeof value==="string"&&value.trim().length>=20);if(excerpt)candidates.push({work,excerpt});}
      const selected=pick(candidates,sessionRandom);if(!selected)return fail("PUBLIC_DOMAIN_TEXT_REQUIRED");
      const genre=answerFromFact(selected.work,"the_loai")||answerFromFact(selected.work,"genre");
      if(!genre)return fail("NO_VERIFIED_GENRE_DATA");
      const opts=makeOptions(genre,works.flatMap(item=>list(item.the_loai||item.genre||item.genres)),sessionRandom);
      if(!opts)return fail("INSUFFICIENT_DISTRACTORS");
      return {ok:true,activity:resultQuestion({mode:modeKey,prompt:`Đoạn trích “${selected.excerpt.slice(0,100)}” thuộc thể loại nào?`,options:opts,answer:OPTION_KEYS.find(key=>opts[key]===String(genre)),explanation:"Đoạn trích và thể loại đều được đối chiếu với hồ sơ đã xác minh.",work:selected.work,evidence:[sourceRef(selected.work,"excerpts",selected.excerpt),sourceRef(selected.work,"the_loai",genre)]})};
    }
    if (modeKey === "literature-quiz" || modeKey === "four-options") {
      const candidates = works.filter(work => list(work.the_loai || work.genre || work.genres).length);
      const work = pick(candidates, sessionRandom);
      if (!work) return fail("NO_VERIFIED_GENRE_DATA");
      const question = choice(work, Array.isArray(work.the_loai) ? "the_loai" : (work.genre ? "genre" : "genres"),
        `Tác phẩm “${work.title}” thuộc thể loại nào?`);
      return question ? { ok:true, activity:question } : fail("INSUFFICIENT_DISTRACTORS");
    }
    if (modeKey === "guess-work" || modeKey === "guess-author" || modeKey === "author-focus") {
      let filtered = pairs;
      if (modeKey === "author-focus" && !options.authorId && !options.author) return fail("AUTHOR_REQUIRED");
      if (modeKey === "author-focus" && options.authorId) filtered = pairs.filter(pair=>pair.authorId===options.authorId);
      if (modeKey === "author-focus" && options.author) filtered = pairs.filter(pair=>normalize(pair.authorName)===normalize(options.author));
      if (!filtered.length) return fail("NO_VERIFIED_AUTHOR_WORK_RELATIONS");
      const pair = pick(filtered,sessionRandom);
      const correct = modeKey === "guess-author" ? pair.authorName : pair.work.title;
      const pool = modeKey === "guess-author"
        ? pairs.map(item=>item.authorName)
        : works.filter(item=>item.id!==pair.work.id).map(item=>item.title);
      const opts = makeOptions(correct,pool,sessionRandom);
      if (!opts) return fail("INSUFFICIENT_DISTRACTORS");
      const isAuthor = modeKey === "guess-author";
      const prompt = isAuthor
        ? `Ai là tác giả được hồ sơ xác minh của “${pair.work.title}” ghi nhận?`
        : `Tác phẩm nào trong các lựa chọn được ghi nhận thuộc tác giả ${pair.authorName}?`;
      return { ok:true, activity:resultQuestion({
        mode:modeKey,prompt,options:opts,answer:OPTION_KEYS.find(key=>opts[key]===correct),
        explanation:`Mộc đối chiếu hồ sơ “${pair.work.title}” với hồ sơ tác giả ${pair.authorName}.`,
        work:pair.work,difficulty,
        evidence:[sourceRef(pair.work,isAuthor?"author":"title",correct),sourceRef(pair.work,"authorshipStatus","verified")]
      })};
    }
    if (modeKey === "guess-literary-period") {
      const candidates=works.filter(work=>clean(work.era||work.period||work.date));
      const work=pick(candidates,sessionRandom); if(!work)return fail("NO_VERIFIED_PERIOD_DATA");
      const field=clean(work.era)?"era":(clean(work.period)?"period":"date");
      const q=choice(work,field,`Tác phẩm “${work.title}” được xếp vào giai đoạn/niên đại nào?`);
      return q?{ok:true,activity:q}:fail("INSUFFICIENT_DISTRACTORS");
    }
    if (modeKey === "guess-character") {
      const candidates=[];
      for(const work of works){ const detail=await getDetail(work); for(const character of list(detail.characters)){ if(character&&typeof character==="object"&&clean(character.name)&&clean(character.description||character.traits||character.role)) candidates.push({work,character}); } }
      const selected=pick(candidates,sessionRandom); if(!selected)return fail("NO_VERIFIED_CHARACTER_PROFILES");
      const pool=candidates.filter(item=>item.character.name!==selected.character.name).map(item=>item.character.name);
      const opts=makeOptions(selected.character.name,pool,sessionRandom); if(!opts)return fail("INSUFFICIENT_DISTRACTORS");
      return {ok:true,activity:resultQuestion({mode:modeKey,prompt:`Nhân vật nào trong “${selected.work.title}” phù hợp với mô tả: ${clean(selected.character.description||selected.character.traits||selected.character.role)}?`,options:opts,answer:OPTION_KEYS.find(key=>opts[key]===selected.character.name),explanation:`Hồ sơ nhân vật “${selected.character.name}” thuộc tác phẩm “${selected.work.title}”.`,work:selected.work,evidence:[sourceRef(selected.work,"characters",selected.character)]})};
    }
    if (modeKey === "guess-quote" || modeKey === "fill-blank") {
      const candidates=[];
      for(const work of works){ const detail=await verifiedTextRecord(work); if(!detail)continue; const lines=list(detail.quotes||detail.excerpts||detail.keyLines).filter(value=>typeof value==="string"&&value.trim().length>=12); for(const line of lines)candidates.push({work,line}); }
      const selected=pick(candidates,sessionRandom); if(!selected)return fail("PUBLIC_DOMAIN_TEXT_REQUIRED");
      if(modeKey==="guess-quote"){
        return {ok:true,activity:resultQuestion({mode:modeKey,kind:"short-answer",prompt:`Đoạn trích sau thuộc tác phẩm nào? “${selected.line.slice(0,100)}”`,answer:selected.work.title,explanation:"Đoạn trích được lấy từ trường văn bản đã gắn với hồ sơ tác phẩm.",work:selected.work,evidence:[sourceRef(selected.work,"quotes",selected.line)]})};
      }
      const words=selected.line.split(/\s+/); if(words.length<4)return fail("TEXT_TOO_SHORT");
      const index=Math.floor(words.length/2); const expected=words[index]; words[index]="_____";
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"fill-blank",prompt:`Điền phần còn thiếu trong câu trích: “${words.join(" ")}”`,answer:expected,explanation:"Đáp án được đối chiếu với câu trích đã lưu trong hồ sơ.",work:selected.work,evidence:[sourceRef(selected.work,"quotes",selected.line)]})};
    }
    if (modeKey === "guess-rhetorical-device") {
      const candidates=[];
      for(const work of works){ const detail=await getDetail(work); for(const item of list(detail.rhetoricalDevices)){ if(item&&typeof item==="object"&&clean(item.device)&&clean(item.example))candidates.push({work,item}); } }
      const selected=pick(candidates,sessionRandom); if(!selected)return fail("NO_VERIFIED_RHETORICAL_DEVICE_DATA");
      const pool=candidates.filter(item=>item.item.device!==selected.item.device).map(item=>item.item.device);
      const opts=makeOptions(selected.item.device,pool,sessionRandom); if(!opts)return fail("INSUFFICIENT_DISTRACTORS");
      return {ok:true,activity:resultQuestion({mode:modeKey,prompt:`Trong ví dụ “${selected.item.example}”, biện pháp tu từ được ghi nhận là gì?`,options:opts,answer:OPTION_KEYS.find(key=>opts[key]===selected.item.device),explanation:clean(selected.item.effect)||"Đáp án được lấy từ mục biện pháp tu từ trong hồ sơ tác phẩm.",work:selected.work,evidence:[sourceRef(selected.work,"rhetoricalDevices",selected.item)]})};
    }
    if (modeKey === "guess-allusion") {
      const candidates=[];
      for(const work of works){ const detail=await getDetail(work); for(const item of list(detail.allusions||detail.dienTich)){ if(item&&typeof item==="object"&&clean(item.name||item.title)&&clean(item.meaning||item.origin))candidates.push({work,item}); } }
      const selected=pick(candidates,sessionRandom); if(!selected)return fail("NO_VERIFIED_ALLUSION_DATA");
      const name=clean(selected.item.name||selected.item.title);
      return {ok:true,activity:resultQuestion({mode:modeKey,prompt:`Điển tích/điển cố nào được giải nghĩa như sau: ${clean(selected.item.meaning||selected.item.origin)}?`,answer:name,explanation:clean(selected.item.context)||"Thông tin được đối chiếu với hồ sơ điển tích của tác phẩm.",work:selected.work,evidence:[sourceRef(selected.work,"allusions",selected.item)]})};
    }
    if (modeKey === "true-false-explain") {
      const pairsAvailable=pairs.filter(pair=>works.some(item=>item.id!==pair.work.id));
      const pair=pick(pairsAvailable,sessionRandom); if(!pair)return fail("NO_VERIFIED_RELATIONS");
      const other=pick(pairs.filter(item=>item.authorId!==pair.authorId),sessionRandom);
      if(!other)return fail("NOT_ENOUGH_DISTINCT_AUTHORS");
      const statement=`“${pair.work.title}” được ghi nhận là tác phẩm của ${other.authorName}.`;
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"true-false",prompt:statement,answer:"false",explanation:`Hồ sơ xác minh liên kết “${pair.work.title}” với ${pair.authorName}, không phải ${other.authorName}.`,work:pair.work,evidence:[sourceRef(pair.work,"author",pair.authorName),sourceRef(pair.work,"authorshipStatus","verified")]})};
    }
    if (modeKey === "find-error") {
      const pair=pick(pairs,sessionRandom); const wrong=pick(pairs.filter(item=>item.authorId!==pair?.authorId),sessionRandom);
      if(!pair||!wrong)return fail("NOT_ENOUGH_VERIFIED_AUTHOR_DATA");
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"short-answer",prompt:`Nhận định sau có một lỗi. Hãy tìm và sửa: “${pair.work.title}” là tác phẩm của ${wrong.authorName}.`,answer:pair.authorName,explanation:`Hồ sơ xác minh ghi tác giả của “${pair.work.title}” là ${pair.authorName}.`,work:pair.work,evidence:[sourceRef(pair.work,"author",pair.authorName)]})};
    }
    if (modeKey === "match-pairs") {
      const chosen=shuffle(pairs,sessionRandom).slice(0,Math.min(4,pairs.length));
      if(chosen.length<2)return fail("NOT_ENOUGH_VERIFIED_PAIRS");
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"matching",prompt:"Ghép mỗi tác phẩm với tác giả được xác minh.",answer:chosen.map(item=>({work:item.work.title,author:item.authorName})),explanation:"Mỗi cặp được đối chiếu từ hồ sơ tác phẩm và tác giả.",evidence:chosen.map(item=>sourceRef(item.work,"author",item.authorName))})};
    }
    if (modeKey === "sequence-events") {
      const candidates=[];
      for(const work of works){const detail=await getDetail(work);const events=list(detail.eventSequence||detail.events).filter(item=>typeof item==="string"&&item.trim());if(events.length>=3)candidates.push({work,events});}
      const selected=pick(candidates,sessionRandom);if(!selected)return fail("NO_VERIFIED_EVENT_SEQUENCE");
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"ordering",prompt:`Sắp xếp các sự kiện trong “${selected.work.title}” theo trình tự được ghi trong dữ liệu.`,answer:selected.events,options:shuffle(selected.events,sessionRandom),explanation:"Trình tự lấy từ trường eventSequence/events của hồ sơ.",work:selected.work,evidence:[sourceRef(selected.work,"eventSequence",selected.events)]})};
    }
    if (modeKey === "story-guess") {
      const candidates=works.filter(work=>clean(work.summary||work.desc||work.description));
      const work=pick(candidates,sessionRandom);if(!work)return fail("NO_VERIFIED_SUMMARY");
      const summary=clean(work.summary||work.desc||work.description).slice(0,420);
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"short-answer",prompt:`Mộc tóm lược dữ kiện trong hồ sơ: “${summary}”. Hãy đoán tác phẩm.`,answer:work.title,explanation:"Đáp án được liên kết trực tiếp với hồ sơ có phần tóm tắt.",work,evidence:[sourceRef(work,"summary",summary)]})};
    }
    if (modeKey === "character-roleplay") {
      const candidates=[];
      for(const work of works){const detail=await getDetail(work);for(const character of list(detail.characters)){if(character&&typeof character==="object"&&clean(character.name)&&clean(character.description||character.traits))candidates.push({work,character});}}
      const selected=pick(candidates,sessionRandom);if(!selected)return fail("NO_VERIFIED_CHARACTER_PROFILES");
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"conversation",prompt:`Bạn đang trò chuyện với nhân vật ${selected.character.name} trong “${selected.work.title}”. Hãy bắt đầu cuộc đối thoại.`,answer:null,explanation:"Mộc phải giữ vai dựa trên hồ sơ nhân vật; không được tự thêm sự kiện ngoài dữ liệu.",work:selected.work,evidence:[sourceRef(selected.work,"characters",selected.character)],interaction:{role:"character",character:selected.character.name,profile:selected.character,guardrail:"Chỉ sử dụng đặc điểm và sự kiện có trong hồ sơ; nội dung sáng tạo phải được đánh dấu là hư cấu."}})};
    }
    if (modeKey === "author-interview") {
      const pair=pick(pairs,sessionRandom);if(!pair)return fail("NO_VERIFIED_AUTHOR_PROFILE");
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"conversation",prompt:`Mộc tổ chức phỏng vấn về sự nghiệp văn học của ${pair.authorName}. Hãy đặt câu hỏi đầu tiên.`,answer:null,explanation:"Mộc chỉ trả lời dữ kiện tiểu sử/tác phẩm có nguồn; không giả lập lời nói lịch sử như trích dẫn thật.",work:pair.work,evidence:[sourceRef(pair.work,"author",pair.authorName)],interaction:{role:"author-interview",authorId:pair.authorId,authorName:pair.authorName,guardrail:"Phân biệt dữ kiện lịch sử với lời thoại mô phỏng."}})};
    }
    if (modeKey === "literary-investigation") {
      const candidates=[];
      for(const work of works){const detail=await getDetail(work);const clues=list(detail.investigationClues||detail.clues);if(clues.length>=2)candidates.push({work,clues});}
      const selected=pick(candidates,sessionRandom);if(!selected)return fail("NO_VERIFIED_INVESTIGATION_CLUES");
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"investigation",prompt:"Giải mã tình huống bằng cách kết nối các manh mối đã xác minh.",answer:selected.work.title,explanation:"Mỗi manh mối phải truy ngược được về hồ sơ nguồn.",work:selected.work,evidence:[sourceRef(selected.work,"investigationClues",selected.clues)],interaction:{clues:selected.clues}})};
    }
    if (modeKey === "continue-writing" || modeKey === "change-perspective") {
      const work=pick(works.filter(item=>clean(item.summary||item.desc||item.description)),sessionRandom);
      if(!work)return fail("NO_VERIFIED_CONTEXT_FOR_CREATIVE_TASK");
      const prompt=modeKey==="continue-writing"
        ? `Viết một đoạn tiếp nối sáng tạo dựa trên bối cảnh đã xác minh của “${work.title}”. Không chép tiếp văn bản gốc.`
        : `Kể lại một tình huống trong “${work.title}” từ góc nhìn của một nhân vật khác. Phân biệt rõ sáng tạo với nguyên tác.`;
      return {ok:true,activity:resultQuestion({mode:modeKey,kind:"creative-response",prompt,answer:null,explanation:"Không chấm đúng/sai; Mộc nhận xét mạch lạc, nhất quán và phân biệt nguyên tác với sáng tạo.",work,evidence:[sourceRef(work,"summary",clean(work.summary||work.desc||work.description).slice(0,300))],interaction:{reviewCriteria:["mạch lạc","nhất quán với dữ kiện đã xác minh","phân biệt nguyên tác và sáng tạo"],scoring:false}})};
    }
    if (modeKey === "duel-moc") {
      const generated=await buildActivity("literature-quiz",options,sessionRandom);
      if(!generated.ok)return generated;
      return {ok:true,activity:{...generated.activity,mode:modeKey,interaction:{turn:"player",nextTurn:"moc",rules:"Mỗi lượt một câu; Mộc chỉ ra câu trả lời và bằng chứng trước khi chuyển lượt."}}};
    }
    if (modeKey === "daily-challenge") {
      const day=now().toISOString().slice(0,10);
      const q=await buildActivity("mixed",options,sessionRandom);
      return q.ok?{...q,activity:{...q.activity,mode:modeKey,interaction:{...(q.activity.interaction||{}),dailyKey:day,questionCount:5}}}:q;
    }
    if (modeKey === "speed-run" || modeKey === "survival" || modeKey === "topic-play" || modeKey === "school-grade" || modeKey === "work-focus") {
      if(modeKey==="topic-play"&&!clean(options.topic))return fail("TOPIC_REQUIRED");
      if(modeKey==="school-grade"&&!options.grade)return fail("GRADE_REQUIRED");
      if(modeKey==="work-focus"&&!clean(options.workId))return fail("WORK_ID_REQUIRED");
      let scoped=works;
      if(modeKey==="topic-play"&&options.topic){
        const topic=normalize(options.topic);
        scoped=works.filter(work=>[...list(work.tags),...list(work.topics),...list(work.keywords),...list(work.chu_de)].some(value=>normalize(value).includes(topic)));
      }
      if(modeKey==="school-grade"&&options.grade){
        const grade=String(options.grade).replace(/[^0-9]/g,"");
        scoped=works.filter(work=>[work.grade,work.schoolGrade,work.curriculumGrade].some(value=>String(value??"").replace(/[^0-9]/g,"")===grade));
      }
      if(modeKey==="work-focus"&&options.workId)scoped=works.filter(work=>recordId(work)===String(options.workId));
      if(!scoped.length)return fail("NO_VERIFIED_WORKS_FOR_SCOPE");
      const candidate=pick(scoped,sessionRandom);
      const q=choice(candidate,clean(candidate.the_loai)?"the_loai":(candidate.genre?"genre":"the_loai"),`Trong phạm vi đã chọn, “${candidate.title}” thuộc thể loại nào?`);
      if(!q)return fail("INSUFFICIENT_VERIFIED_FACTS");
      return {ok:true,activity:{...q,mode:modeKey,interaction:{...(q.interaction||{}),durationSeconds:modeKey==="speed-run"?90:null,sequence:modeKey==="survival"?"end-on-first-wrong":null,scope:{topic:options.topic||null,grade:options.grade||null,workId:options.workId||null}}}};
    }
    return fail("MODE_DATA_NOT_SUPPORTED");
  }

  function createSessionId() {
    return "moc-game-" + Math.random().toString(36).slice(2,10) + "-" + Date.now().toString(36);
  }
  async function start(options = {}) {
    const modeKey=MODE_BY_KEY.has(options.mode)?options.mode:"mixed";
    const mode=MODE_BY_KEY.get(modeKey);
    const sessionId=clean(options.sessionId)||createSessionId();
    const sessionRandom=modeKey==="daily-challenge"
      ? seededRandom(now().toISOString().slice(0,10))
      : random;
    const generated=await buildActivity(modeKey,options,sessionRandom);
    if(!generated.ok)return generated;
    const activity=generated.activity;
    const session={id:sessionId,mode:modeKey,difficulty:options.difficulty||"easy",options:{...options},activity,answer:activity.answer,score:0,streak:0,round:1,startedAt:now().getTime(),history:[],dialogue:[],status:"active",random:sessionRandom};
    sessions.set(sessionId,session);
    return {ok:true,sessionId,mode,activity:publicActivity(activity),score:0,streak:0,round:1};
  }
  function publicActivity(activity) {
    const {answer, ...visible}=activity;
    return visible;
  }
  async function next(sessionId) {
    const session=sessions.get(String(sessionId));
    if(!session||session.status!=="active")return {ok:false,code:"SESSION_NOT_ACTIVE"};
    if(session.mode==="daily-challenge"&&session.round>=5){session.status="finished";return {ok:true,complete:true,sessionId:session.id,score:session.score,rounds:session.round};}
    const generated=await buildActivity(session.mode,session.options,session.random);
    if(!generated.ok)return generated;
    session.activity=generated.activity;session.answer=generated.activity.answer;session.round+=1;
    return {ok:true,sessionId:session.id,activity:publicActivity(session.activity),round:session.round,score:session.score,streak:session.streak};
  }
  function compareAnswer(activity, expected, response) {
    if(activity.kind==="true-false"){
      const value=String(response).toLowerCase();
      return (value==="false"||value==="sai"||value==="0")=== (expected==="false");
    }
    if(activity.kind==="fill-blank"||activity.kind==="short-answer"){
      return normalize(response)===normalize(expected);
    }
    if(activity.kind==="choice")return String(response).toUpperCase()===String(expected).toUpperCase();
    return false;
  }
  async function submit(sessionId,response) {
    const session=sessions.get(String(sessionId));
    if(!session||session.status!=="active")return {ok:false,code:"SESSION_NOT_ACTIVE"};
    const activity=session.activity;
    if(session.mode==="speed-run"&&now().getTime()-session.startedAt>90000){session.status="finished";return {ok:false,code:"TIME_EXPIRED",score:session.score};}
    if(activity.kind==="creative-response"||activity.kind==="conversation"||activity.kind==="investigation"){
      return {ok:true,accepted:true,needsMocReview:true,scoring:false,mocInstruction:"Gọi MocAI.game.respond để Mộc trực tiếp phản hồi/đánh giá dựa trên bằng chứng.",evidence:activity.evidence};
    }
    if(activity.kind==="matching"){
      const expected=new Map((session.answer||[]).map(pair=>[normalize(pair.work),normalize(pair.author)]));
      const submitted=response&&typeof response==="object"&&!Array.isArray(response)?Object.entries(response):Array.isArray(response)?response.map(pair=>[pair.work,pair.author]):[];
      const actual=new Map(submitted.map(pair=>[normalize(pair[0]),normalize(pair[1])]));
      const correct=expected.size===actual.size&&[...expected].every(([work,author])=>actual.get(work)===author);
      session.history.push({round:session.round,correct});
      if(correct){session.score+=10;session.streak+=1;}else session.streak=0;
      return {ok:true,correct,explanation:activity.explanation,score:session.score,streak:session.streak,status:session.status,evidence:activity.evidence};
    }
    if(activity.kind==="ordering"){
      const expected=(session.answer||[]).map(normalize);
      const actual=Array.isArray(response)?response.map(normalize):[];
      const correct=expected.length===actual.length&&expected.every((value,index)=>value===actual[index]);
      session.history.push({round:session.round,correct});
      if(correct){session.score+=10;session.streak+=1;}else session.streak=0;
      return {ok:true,correct,explanation:activity.explanation,score:session.score,streak:session.streak,status:session.status,evidence:activity.evidence};
    }
    const correct=compareAnswer(activity,session.answer,response);
    session.history.push({round:session.round,correct,response});
    if(correct){session.score+=10;session.streak+=1;}else{session.streak=0;if(session.mode==="survival")session.status="finished";}
    return {ok:true,correct,answer:session.answer,explanation:activity.explanation,score:session.score,streak:session.streak,status:session.status,round:session.round,evidence:activity.evidence};
  }
  async function respond(sessionId,userText,options={}) {
    const session=sessions.get(String(sessionId));
    if(!session||session.status!=="active")return {ok:false,code:"SESSION_NOT_ACTIVE"};
    if(typeof userText!=="string"||!userText.trim())return {ok:false,code:"EMPTY_PLAYER_RESPONSE"};
    if(typeof respondWithMoc!=="function")return {ok:false,code:"MOC_RESPONSE_UNAVAILABLE"};
    const activity=session.activity;
    const instruction=activity.interaction?.guardrail
      || (activity.interaction?.reviewCriteria?("Đánh giá theo: "+activity.interaction.reviewCriteria.join(", ")+". Không chấm đúng/sai."): "Chỉ dùng dữ kiện có nguồn; thừa nhận rõ khi không đủ dữ liệu.");
    session.dialogue.push({role:"user",content:userText.trim()});
    const history=session.dialogue.slice(-8).map(turn=>turn.role+": "+turn.content).join("\n");
    const evidence=JSON.stringify(activity.evidence||[]);
    const query=[
      "Đây là lượt chơi văn học do Mộc điều phối.",
      "Chế độ: "+session.mode+".",
      "Chỉ dẫn của Mộc: "+instruction,
      "Ngữ cảnh chế độ do Mộc chọn: "+JSON.stringify(activity.interaction||{}),
      "Bằng chứng nguồn: "+evidence,
      "Lịch sử lượt chơi gần nhất: "+history,
      "Phản hồi người chơi: "+userText.trim(),
      "Hãy tiếp tục đúng chế độ chơi. Không bịa dữ kiện hoặc trích dẫn."
    ].join("\n");
    const result=await respondWithMoc(query,options);
    const answer=typeof result?.answer==="string"?result.answer:typeof result==="string"?result:"";
    if(answer)session.dialogue.push({role:"moc",content:answer});
    return {ok:true,response:result,dialogue:[...session.dialogue],evidence:activity.evidence};
  }
  function finish(sessionId) {
    const session=sessions.get(String(sessionId));
    if(!session)return {ok:false,code:"SESSION_NOT_FOUND"};
    session.status="finished";
    return {ok:true,sessionId:session.id,score:session.score,streak:session.streak,rounds:session.history.length,history:[...session.history]};
  }
  function getModes() { return MOC_GAME_MODES.map(mode=>({...mode})); }
  function getSession(sessionId) {
    const session=sessions.get(String(sessionId));
    if(!session)return null;
    return {id:session.id,mode:session.mode,difficulty:session.difficulty,score:session.score,streak:session.streak,round:session.round,status:session.status,history:[...session.history]};
  }
  return Object.freeze({getModes,start,next,submit,respond,finish,getSession});
}
