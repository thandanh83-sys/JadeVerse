import test from "node:test";
import assert from "node:assert/strict";
import { createMocLiteratureGamesCapability, MOC_LITERATURE_GAME_MODES } from "../js/ai/capabilities/literature-games.js";

const authors = ["Tác giả A","Tác giả B","Tác giả C","Tác giả D"];
const works = authors.map((author,index)=>({
  id:`work-${index+1}`,
  title:`Tác phẩm ${index+1}`,
  author,
  authorId:`author-${index+1}`,
  authorshipStatus:"verified",
  verificationStatus:"verified",
  the_loai:[["Thơ","Truyện ngắn","Kịch","Tùy bút"][index]],
  genre:["Thơ","Truyện ngắn","Kịch","Tùy bút"][index],
  era:["Trung đại","Hiện đại","Đương đại","Cận đại"][index],
  summary:`Tóm tắt đã xác minh cho tác phẩm ${index+1}.`,
  tags:["love","quê hương"],
  grade:12
}));
const details = new Map(works.map((work,index)=>[work.id,{
  copyrightStatus:"public-domain",
  quotes:[`Đây là câu trích dẫn công khai đã xác minh số ${index+1}.`],
  excerpts:[`Đây là đoạn trích công khai đã xác minh số ${index+1}.`],
  characters:[{name:`Nhân vật ${index+1}`,description:`Có tính cách và hành động được ghi nhận số ${index+1}.`,traits:"kiên định"}],
  rhetoricalDevices:[{device:["ẩn dụ","nhân hóa","điệp ngữ","hoán dụ"][index],example:`Ví dụ tu từ số ${index+1}`,effect:"Tạo hình ảnh và nhấn mạnh ý."}],
  allusions:[{name:`Điển cố ${index+1}`,meaning:`Ý nghĩa đã được xác minh số ${index+1}`,context:"Ngữ cảnh tác phẩm."}],
  eventSequence:[`Sự kiện A-${index}`,`Sự kiện B-${index}`,`Sự kiện C-${index}`],
  investigationClues:[`Manh mối 1-${index}`,`Manh mối 2-${index}`]
}]));
const authorMeta = new Map(authors.map((name,index)=>[`author-${index+1}`,{group:"ky-tai",data:{id:`author-${index+1}`,title:name,verificationStatus:"verified"}}]));
const dataHub = {
  getAllWorks:()=>works,
  getMetadata:id=>authorMeta.get(String(id)) || (works.some(work=>work.id===String(id))?{group:"tinh-hoa",data:works.find(work=>work.id===String(id))}:null),
  getDetail:async id=>details.get(String(id)) || {},
  resolveIdFromQuery:name=>{
    const index=authors.indexOf(name);
    return index<0?null:{id:`author-${index+1}`,group:"ky-tai"};
  }
};
const makeGame=(extra={})=>createMocLiteratureGamesCapability({dataHub,random:()=>0.31,now:()=>new Date("2026-12-11T12:00:00Z"),...extra});

test("Mộc owns one game capability with all 30 modes and no separate game AI",()=>{
  const game=makeGame();
  assert.equal(game.getModes().length,30);
  assert.equal(MOC_LITERATURE_GAME_MODES.filter(mode=>mode.status==="implemented").length,30);
  assert.equal(typeof game.start,"function");
  assert.equal(typeof game.submit,"function");
});

test("all 30 modes can create an activity from the verified fixture",async()=>{
  const game=makeGame();
  for(const mode of MOC_LITERATURE_GAME_MODES){
    const options={
      mode:mode.key,
      topic:"love",
      grade:12,
      authorId:"author-1",
      workId:"work-1"
    };
    const result=await game.start(options);
    assert.equal(result.ok,true,`${mode.id} ${mode.key}: ${result.code || "failed"}`);
    assert.ok(result.activity);
    assert.equal("answer" in result.activity,false,"answer key must not be exposed to player");
    assert.equal("explanation" in result.activity,false,"answer explanations must be withheld until submission");
    assert.ok(result.activity.evidence.every(item => !Object.prototype.hasOwnProperty.call(item,"value")),"fact values must not leak through public evidence");
  }
});

test("unverified works never enter game questions",async()=>{
  const mixedHub={...dataHub,getAllWorks:()=>[
    ...works,
    {...works[0],id:"unverified",title:"Bản ghi chưa xác minh",verificationStatus:"unverified"}
  ]};
  const game=createMocLiteratureGamesCapability({dataHub:mixedHub,random:()=>0.2});
  const result=await game.start({mode:"guess-author"});
  assert.equal(result.ok,true);
  assert.notEqual(result.activity.workId,"unverified");
});

test("exact quotation and fill-in-the-blank require public-domain text",async()=>{
  const restrictedDetails=new Map([...details.entries()].map(([id,detail])=>[id,{...detail,copyrightStatus:"copyrighted"}]));
  const restrictedHub={...dataHub,getDetail:async id=>restrictedDetails.get(String(id))||{}};
  const game=createMocLiteratureGamesCapability({dataHub:restrictedHub});
  assert.equal((await game.start({mode:"guess-quote"})).code,"PUBLIC_DOMAIN_TEXT_REQUIRED");
  assert.equal((await game.start({mode:"fill-blank"})).code,"PUBLIC_DOMAIN_TEXT_REQUIRED");
});

test("matching and ordering tasks are returned as interactive activities",async()=>{
  const game=makeGame();
  const matching=await game.start({mode:"match-pairs"});
  const ordering=await game.start({mode:"sequence-events"});
  assert.equal(matching.activity.kind,"matching");
  assert.equal(ordering.activity.kind,"ordering");
  assert.equal(matching.activity.interaction.works.length,4);
  assert.equal(matching.activity.interaction.authors.length,4);
  const correctPairs=works.map((work,index)=>({work:work.title,author:authors[index]}));
  assert.equal((await game.submit(matching.sessionId,correctPairs)).correct,true);
  assert.equal((await game.submit(ordering.sessionId,details.get("work-2").eventSequence)).correct,true);
});

test("creative activities are not graded as right or wrong",async()=>{
  const game=makeGame();
  const result=await game.start({mode:"continue-writing"});
  const submitted=await game.submit(result.sessionId,"Một đoạn viết sáng tạo.");
  assert.equal(submitted.scoring,false);
  assert.equal(submitted.needsMocReview,true);
});

test("survival ends after a wrong answer and score/streak are session-scoped",async()=>{
  const game=makeGame();
  const result=await game.start({mode:"survival"});
  const submitted=await game.submit(result.sessionId,"wrong-answer");
  assert.equal(submitted.status,"finished");
  assert.equal(submitted.streak,0);
});

test("daily challenge is deterministic for the same date",async()=>{
  const first=makeGame();
  const second=makeGame();
  const a=await first.start({mode:"daily-challenge"});
  const b=await second.start({mode:"daily-challenge"});
  assert.equal(a.activity.prompt,b.activity.prompt);
  assert.equal(a.activity.interaction.dailyKey,"2026-12-11");
});

test("conversation and creative turns are answered through Mộc's supplied dispatcher",async()=>{
  const calls=[];
  const game=makeGame({respondWithMoc:async(query)=>{calls.push(query);return {answer:"Phản hồi do Mộc điều phối."};}});
  const started=await game.start({mode:"character-roleplay"});
  const reply=await game.respond(started.sessionId,"Tại sao nhân vật lại lựa chọn như vậy?");
  assert.equal(reply.response.answer,"Phản hồi do Mộc điều phối.");
  assert.equal(calls.length,1);
  assert.match(calls[0],/Bằng chứng nguồn/);
});


test("unknown modes are rejected instead of silently becoming random mode",async()=>{
  const game=makeGame();
  assert.equal((await game.start({mode:"not-a-real-mode"})).code,"UNKNOWN_GAME_MODE");
});

test("a round cannot be skipped or scored repeatedly",async()=>{
  const game=makeGame();
  const started=await game.start({mode:"literature-quiz"});
  assert.equal((await game.next(started.sessionId)).code,"ROUND_NOT_SUBMITTED");
  const submitted=await game.submit(started.sessionId,started.activity.options[Object.keys(started.activity.options)[0]]);
  assert.equal(submitted.ok,true);
  assert.equal((await game.submit(started.sessionId,"A")).code,"ROUND_ALREADY_SUBMITTED");
});

test("true-false rejects arbitrary response strings",async()=>{
  const game=makeGame();
  const allusion=await game.start({mode:"guess-allusion"});
  assert.equal(allusion.activity.kind,"short-answer");
  const started=await game.start({mode:"true-false-explain"});
  const submitted=await game.submit(started.sessionId,"maybe");
  assert.equal(submitted.correct,false);
});

test("legacy catalogue records follow shared policy but explicitly excluded records do not",async()=>{
  const legacyWorks=works.map(work=>{const copy={...work};delete copy.verificationStatus;return copy;});
  const rejected={...works[0],id:"rejected-work",reviewStatus:"needs-source",activeInCatalogue:false};
  const mixedHub={...dataHub,getAllWorks:()=>[...legacyWorks,rejected]};
  const game=createMocLiteratureGamesCapability({dataHub:mixedHub,random:()=>0.2});
  const result=await game.start({mode:"literature-quiz"});
  assert.equal(result.ok,true);
  assert.notEqual(result.activity.workId,"rejected-work");
});


test("duel mode sends the player's choice back through Mộc's dispatcher",async()=>{
  const calls=[];
  const game=makeGame({respondWithMoc:async query=>{calls.push(query);return {answer:"Mộc đã đối chiếu lựa chọn với hồ sơ."};}});
  const started=await game.start({mode:"duel-moc"});
  const choice=Object.keys(started.activity.options)[0];
  await game.submit(started.sessionId,choice);
  const reply=await game.respond(started.sessionId,"Tôi chọn "+choice+".");
  assert.equal(reply.ok,true);
  assert.equal(reply.response.answer,"Mộc đã đối chiếu lựa chọn với hồ sơ.");
  assert.equal(calls.length,1);
});
