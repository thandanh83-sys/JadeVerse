import test from 'node:test';
import { normalizeRouteText } from '../js/utils.js';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_DATA, STATE } from '../js/config.js';
import { VDSearchEngine } from '../js/search.js';
import { DataHub } from '../js/network/data-hub.js';
import { MocAI } from '../js/ai/moc-master.js';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { getNativeMocCore } from '../js/runtime/moc-core.js';
import { RagEngine } from '../js/runtime/rag-engine.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const readJson = p => JSON.parse(readFileSync(resolve(ROOT,p),'utf8'));
function memoryStorage(){ const m=new Map(); return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(String(k),String(v)),removeItem:k=>m.delete(k),clear:()=>m.clear()}; }
function repoFetch(url){
 const raw=String(url||'').replace(/^\.\//,'').split(/[?#]/,1)[0];
 const target=normalize(resolve(ROOT,raw));
 if(!target.startsWith(ROOT+'/')||!existsSync(target)) return {ok:false,status:404,async json(){throw new Error('404 '+raw)},async text(){return ''}};
 const body=readFileSync(target,'utf8');
 return {ok:true,status:200,async json(){return JSON.parse(body)},async text(){return body}};
}
function snapshot(){
 return {works:APP_DATA.WORKS_DATA,authors:APP_DATA.AUTHOR_DATA,theory:APP_DATA.THEORY_DATA,genres:APP_DATA.THE_LOAI_DATA,cats:APP_DATA.CATEGORY_NAMES,quotes:APP_DATA.QUOTES_DATA,prompts:APP_DATA.CONTEMPLATIVE_PROMPTS,fortune:APP_DATA.FORTUNE_CONFIG,advice:APP_DATA.FORTUNE_ADVICE,records:[...STATE.GLOBAL_RECORDS],idx:[...STATE.GLOBAL_INDEX],keys:[...STATE.GLOBAL_INDEX_BY_KEY],hasLS:Object.hasOwn(globalThis,'localStorage'),ls:globalThis.localStorage,fetch:globalThis.fetch};
}
function restore(s){
 APP_DATA.WORKS_DATA=s.works; APP_DATA.AUTHOR_DATA=s.authors; APP_DATA.THEORY_DATA=s.theory; APP_DATA.THE_LOAI_DATA=s.genres; APP_DATA.CATEGORY_NAMES=s.cats; APP_DATA.QUOTES_DATA=s.quotes; APP_DATA.CONTEMPLATIVE_PROMPTS=s.prompts; APP_DATA.FORTUNE_CONFIG=s.fortune; APP_DATA.FORTUNE_ADVICE=s.advice;
 STATE.GLOBAL_RECORDS.length=0; STATE.GLOBAL_RECORDS.push(...s.records); STATE.GLOBAL_INDEX.clear(); for(const x of s.idx) STATE.GLOBAL_INDEX.set(...x); STATE.GLOBAL_INDEX_BY_KEY.clear(); for(const x of s.keys) STATE.GLOBAL_INDEX_BY_KEY.set(...x);
 if(s.hasLS) globalThis.localStorage=s.ls; else delete globalThis.localStorage; globalThis.fetch=s.fetch;
}
async function boot(){
 const works=readJson('data/data-tac-pham.json'), authors=readJson('data/data-tac-gia.json'), theory=readJson('data/data-ly-thuyet.json'), genres=readJson('data/data-tu-dien-the-loai.json'), cats=readJson('data/data-the-loai.json'), quotes=readJson('data/data-danh-ngon.json'), prompts=readJson('data/contemplative-prompts.json'), fortune=readJson('data/data-van-khi.json');
 Object.assign(APP_DATA,{WORKS_DATA:works,AUTHOR_DATA:authors,THEORY_DATA:theory,THE_LOAI_DATA:genres,CATEGORY_NAMES:cats,QUOTES_DATA:quotes,CONTEMPLATIVE_PROMPTS:prompts,FORTUNE_CONFIG:fortune.config||{},FORTUNE_ADVICE:fortune.advice||{}});
 STATE.GLOBAL_INDEX.clear(); STATE.GLOBAL_INDEX_BY_KEY.clear(); STATE.GLOBAL_RECORDS.length=0;
 const add=(items,group)=>{for(const item of items){if(!item?.id||(!item.title&&!item.name))continue;const key=group+':'+item.id;if(STATE.GLOBAL_INDEX_BY_KEY.has(key))continue;const r={key,id:item.id,group,type:group,data:item};STATE.GLOBAL_INDEX_BY_KEY.set(key,r);STATE.GLOBAL_RECORDS.push(r);if(!STATE.GLOBAL_INDEX.has(item.id))STATE.GLOBAL_INDEX.set(item.id,r);}};
 add(theory,'triet-thuyet');add(authors,'ky-tai');add(works,'tinh-hoa');add(genres,'the-loai');
 globalThis.localStorage=memoryStorage(); globalThis.fetch=async u=>repoFetch(u);
 MocAI.registerSystemModule('data-hub',DataHub,{path:'js/network/data-hub.js',layer:'data',phases:['boot','data-ready'],methods:MocAI.getSystemCapabilityMethods('data-hub')});
 MocAI.registerSystemModule('search',VDSearchEngine,{path:'js/search.js',layer:'search',dependencies:['data-hub'],phases:['data-ready'],methods:MocAI.getSystemCapabilityMethods('search')});
 MocAI.registerSystemModule('moc-memory',MemoryEngine,{path:'js/ai/memory-engine.js',layer:'memory',phases:['boot'],methods:MocAI.getSystemCapabilityMethods('moc-memory')});
 MocAI.registerSystemModule('moc-input',{parse:(...a)=>SmartInputParser.parse(...a),analyze:(...a)=>import('../js/ai/input-understanding.js').then(m=>m.InputUnderstanding.analyze(...a))},{path:'js/ai/smart-input-parser.js',layer:'input',dependencies:['moc-memory','data-hub'],phases:['data-ready'],methods:MocAI.getSystemCapabilityMethods('moc-input')});
 MocAI.registerSystemModule('moc-native-core',getNativeMocCore(),{path:'js/runtime/moc-core.js',layer:'runtime',phases:['boot'],methods:MocAI.getSystemCapabilityMethods('moc-native-core')});
 MocAI.registerSystemModule('moc-rag',new RagEngine(),{path:'js/runtime/rag-engine.js',layer:'retrieval',dependencies:['data-hub','moc-native-core'],phases:['data-ready'],methods:MocAI.getSystemCapabilityMethods('moc-rag')});
 await MocAI.coordinateSystem('boot'); await MocAI.coordinateSystem('data-ready'); await MocAI.prepareSearchIndex();
 return {works,authors};
}
const titles=['Truyện Kiều','Chí Phèo','Vợ Nhặt','Bình Ngô Đại Cáo','Số Đỏ','Tắt Đèn','Chiếc Thuyền Ngoài Xa','Sóng','Tây Tiến','Viếng Lăng Bác','Đất Nước','Gió Lạnh Đầu Mùa','Nhật Ký Trong Tù','Lão Hạc','Chinh Phụ Ngâm','Qua Đèo Ngang','Bánh Trôi Nước','Người Lái Đò Sông Đà','Chiếc Lược Ngà','Bến Quê','Ai Đã Đặt Tên Cho Dòng Sông','Tiểu Đội Xe Không Kính','Nam Quốc Sơn Hà','Tấm Cám','Đăm Săn'];
const prompts=[
 t=>`Ai là tác giả của tác phẩm ${t}?`,
 t=>`Hãy tóm tắt nội dung chính của ${t}.`,
 t=>`Phân tích giá trị nội dung và nghệ thuật của ${t}.`,
 t=>`${t} thuộc thể loại văn học nào?`
];
const followUpPrompts=[
 t=>`Tác phẩm ${t} do ai sáng tác?`,
 t=>`Tóm lược ${t} trong vài câu.`,
 t=>`Nhận xét những giá trị nội dung và nghệ thuật nổi bật trong ${t}.`,
 t=>`Xác định thể loại của tác phẩm ${t}.`
];
const additionalPromptSets = [
 [
  t=>`Tác giả của tác phẩm ${t} là ai?`,
  t=>`Nội dung chính của tác phẩm ${t} là gì?`,
  t=>`Làm rõ chủ đề và nghệ thuật của ${t}.`,
  t=>`Hãy cho biết thể loại của ${t}.`
 ],
 [
  t=>`Ai là người viết ${t}?`,
  t=>`Tác phẩm ${t} kể về điều gì?`,
  t=>`Phân tích chủ đề tư tưởng và cách thể hiện trong ${t}.`,
  t=>`Xếp ${t} vào thể loại nào?`
 ],
 [
  t=>`Thông tin tác giả của ${t} là gì?`,
  t=>`Trình bày ngắn gọn nội dung ${t}.`,
  t=>`Nêu và phân tích những nét nghệ thuật của ${t}.`,
  t=>`${t} là tác phẩm thuộc thể loại gì?`
 ],
 [
  t=>`Tên tác giả gắn với ${t} là ai?`,
  t=>`Tác phẩm ${t} có nội dung khái quát ra sao?`,
  t=>`Phân tích tư tưởng và phương thức nghệ thuật trong ${t}.`,
  t=>`Cho biết thể loại sáng tác của ${t}.`
 ],
 [
  t=>`Cho biết ai sáng tác ${t}.`,
  t=>`Hãy thuật lại nội dung cốt lõi của ${t}.`,
  t=>`Đánh giá giá trị tư tưởng và nghệ thuật của ${t}.`,
  t=>`${t} được xếp vào loại hình văn học nào?`
 ],
 [
  t=>`Tác phẩm ${t} là sáng tác của nhà văn hay nhà thơ nào?`,
  t=>`Tóm tắt những ý chính trong ${t}.`,
  t=>`Nhận định chủ đề cùng những thủ pháp nghệ thuật của ${t}.`,
  t=>`Xác định chính xác thể loại của ${t}.`
 ],
 [
  t=>`Có thể xác định tác giả của ${t} là ai?`,
  t=>`Hãy nêu vài nét về nội dung tác phẩm ${t}.`,
  t=>`Phân tích thông điệp và nghệ thuật biểu đạt trong ${t}.`,
  t=>`${t} thuộc nhóm thể loại nào?`
 ],
 [
  t=>`Nhà văn hoặc nhà thơ nào đã sáng tác ${t}?`,
  t=>`Tác phẩm ${t} phản ánh nội dung gì?`,
  t=>`Phân tích những phương diện nội dung và hình thức nghệ thuật của ${t}.`,
  t=>`Thể loại được ghi nhận cho ${t} là gì?`
 ]
];
const questions=[
 ...titles.flatMap(t=>prompts.map(make=>make(t))),
 ...titles.flatMap(t=>followUpPrompts.map(make=>make(t))),
 ...additionalPromptSets.flatMap(set=>titles.flatMap(t=>set.map(make=>make(t))))
];
const regressionQuestions = questions.slice(0, 100);

test('100 câu hỏi hồi quy văn học — kiểm tra tác giả, thể loại, phân tích và bằng chứng', async () => {
 const snap=snapshot();
 try{
  const {works} = await boot();
  const results=[];
  for (let i = 0; i < regressionQuestions.length; i++) {
   MemoryEngine.clear();
   const question = regressionQuestions[i];
   let result;
   try{result=await MocAI.dispatch(question);}catch(e){result={answer:'',source:'dispatch-error',detail:String(e),meta:[]};}
   results.push({number:i+1,question,answer:String(result?.answer||''),source:String(result?.source||''),detail:String(result?.detail||''),evidence:(Array.isArray(result?.meta)?result.meta:[]).map(x=>({id:x?.id||'',title:x?.title||x?.name||''}))});
  }
  assert.equal(questions.length, 1000, 'The source bank must retain 1000 distinct prompts.');
  assert.equal(regressionQuestions.length, 100);
  assert.equal(new Set(questions).size,1000);
  const reportPath = resolve(ROOT, 'MOC-100-REGRESSION-ANSWERS.json');
  writeFileSync(reportPath, JSON.stringify({total:results.length, generatedAt:new Date().toISOString(), results}, null, 2), 'utf8');
  for (const item of results) {
   const encoded = Buffer.from(JSON.stringify(item), 'utf8').toString('base64');
   const chunkSize = 300;
   const total = Math.ceil(encoded.length / chunkSize);
   for (let offset = 0; offset < encoded.length; offset += chunkSize) {
    const part = encoded.slice(offset, offset + chunkSize);
    const partNumber = Math.floor(offset / chunkSize) + 1;
    console.log('[MOC100-REGRESSION-RESULT]' + item.number + '|' + partNumber + '|' + total + '|' + part);
   }
  }
  const nonempty=results.filter(x=>x.answer.trim()).length;
  console.log('[MOC-100-REGRESSION-SUMMARY]' + JSON.stringify({total: regressionQuestions.length, unique: new Set(regressionQuestions).size, nonempty, empty: regressionQuestions.length - nonempty, sourceCounts: results.reduce((a,x)=>(a[x.source]=(a[x.source]||0)+1,a),{})}));
  // Regression checks for the 26 defects found in the first real-answer run.
  const genreAnswers = results.filter((_,index)=>index % 4 === 3);
  assert.equal(
   genreAnswers.filter(item=>item.answer.includes('Thể loại không có trong từ điển')).length,
   0,
   'All 25 work-genre questions must be answered from the matched work metadata.'
  );
  const expectedWorkFor = item => {
   const index = (Number(item.number) - 1) % 100;
   const requestedTitle = normalizeRouteText(titles[Math.floor(index / 4)]);
   assert.ok(item.question.includes(titles[Math.floor(index / 4)]),
    `The test must preserve its intended title: ${item.question}`);
   const exact = works.find(work =>
    normalizeRouteText(work?.title || '') === requestedTitle
   );
   if (exact) return exact;
   if (requestedTitle.split(/\s+/).filter(Boolean).length < 3) return null;
   return works.find(work =>
    normalizeRouteText(work?.title || '').includes(requestedTitle)
   );
  };
  for (const item of results) {
   const expectedWork = expectedWorkFor(item);
   assert.ok(expectedWork, `Test fixture must map the requested title to a canonical work: ${item.question}`);
   assert.ok(item.evidence.some(e => e.id === expectedWork.id),
    `Answer evidence must identify the exact requested work "${expectedWork.title}", not a neighboring match: ${item.question}. Got: ${JSON.stringify(item.evidence)}`);
  }
  for (const item of genreAnswers) {
   const sourceWork = expectedWorkFor(item);
   const expectedGenres = Array.isArray(sourceWork?.the_loai) ? sourceWork.the_loai : [];
   assert.ok(expectedGenres.length, `Source work must contain genre metadata: ${sourceWork?.title || item.question}`);
   for (const genre of expectedGenres) {
    assert.ok(item.answer.toLocaleLowerCase('vi').includes(String(genre).toLocaleLowerCase('vi')),
     `Genre answer must reproduce the source genre "${genre}" for ${sourceWork.title}`);
   }
  }
  const riverSummary = results[81];
  assert.match(riverSummary.answer, /sông Hương/i, 'The river essay summary must describe its own subject.');
  assert.doesNotMatch(riverSummary.answer, /Trích đoạn mở đầu/i,
   'Structured study notes must not be presented as quotations from the original work.');
  assert.doesNotMatch(riverSummary.answer, /Hoàng Phủ Ngọc Tường; trạng thái xác minh/i,
   'A summary request must not be answered with author metadata.');
  const riverAnalysis = results[82];
  assert.equal(riverAnalysis.source, 'master-pipeline', 'The explicit analysis request must use the analysis pipeline.');
  assert.match(riverAnalysis.answer, /Giá trị nội dung/i);
  assert.match(riverAnalysis.answer, /Đặc điểm nghệ thuật/i);
  assert.doesNotMatch(riverAnalysis.answer, /câu thơ trung tâm|nhịp thơ|vần điệu/i,
   'Prose analysis must not reuse poem-only analysis language.');
  // Analysis evidence must contain only the requested work; related works
  // are not evidence for claims about the target text.
  for (const item of results.filter((_, index) => index % 4 === 2)) {
   assert.equal(item.evidence.length, 1,
    `Analysis evidence must be scoped to one requested work: ${item.question}. Got: ${JSON.stringify(item.evidence)}`);
  }
  const proseAnalysisTitles = ['Chí Phèo','Vợ Nhặt','Bình Ngô Đại Cáo','Số Đỏ','Tắt Đèn','Chiếc Thuyền Ngoài Xa','Gió Lạnh Đầu Mùa','Lão Hạc','Người Lái Đò Sông Đà','Chiếc Lược Ngà','Bến Quê','Ai Đã Đặt Tên Cho Dòng Sông','Tấm Cám','Đăm Săn'];
  for (const title of proseAnalysisTitles) {
   const item = results[titles.findIndex(value => normalizeRouteText(value) === normalizeRouteText(title)) * 4 + 2];
   assert.ok(item, `Missing analysis result for ${title}`);
   assert.doesNotMatch(item.answer, /câu thơ trung tâm|nhịp thơ dồn dập|thanh Trắc|vần điệu/i,
    `Non-poetry analysis must not use poem-only prosody language: ${title}`);
  }

  const convoyAnalysis = results[86];
  assert.equal(convoyAnalysis.source, 'master-pipeline',
   'The shortened title of Bài Thơ Về Tiểu Đội Xe Không Kính must resolve to its work record.');
  assert.doesNotMatch(convoyAnalysis.answer, /42 áng văn|agent-guided-search|Chưa tìm thấy dữ liệu/i);
  assert.doesNotMatch(convoyAnalysis.answer, /câu thơ trung tâm|nhịp thơ|vần điệu|&lt;h4&gt;/i,
   'A structured study-note record must not be analyzed as if its HTML headings were poem lines.');
  assert.match(convoyAnalysis.answer, /Giá trị nội dung/i);
  assert.match(convoyAnalysis.answer, /Đặc điểm nghệ thuật/i);
  const convoyGenre = results[87];
  assert.ok(convoyGenre.evidence.some(e => e.id === 'tieu-doi-xe-khong-kinh'));
  assert.match(convoyGenre.answer, /Thơ tự do/i);

  const chiPheoAuthor = results[4];
  assert.match(chiPheoAuthor.answer,/Nam Cao/i,'The author query for Chí Phèo must resolve the work title.');
  assert.doesNotMatch(chiPheoAuthor.answer,/ai la chi pheo/i,'The parser must not keep the interrogative prefix as part of the title.');

 }finally{restore(snap);}
});


test('focused Q1/Q3/Q101/Q104/Q105/Q106/Q107 regression: preserve exact work evidence', async () => {
 const snap=snapshot();
 try {
  await boot();
  const cases=[
   {number:1, question:'Ai là tác giả của tác phẩm Truyện Kiều?', workId:'truyen-kieu'},
   {number:3, question:'Phân tích giá trị nội dung và nghệ thuật của Truyện Kiều.', workId:'truyen-kieu'},
   {number:101, question:'Tác phẩm Truyện Kiều do ai sáng tác?', workId:'truyen-kieu'},
   {number:104, question:'Xác định thể loại của tác phẩm Truyện Kiều.', workId:'truyen-kieu'},
   {number:105, question:'Tác phẩm Chí Phèo do ai sáng tác?', workId:'chi-pheo'},
   {number:106, question:'Tóm lược Chí Phèo trong vài câu.', workId:'chi-pheo'},
   {number:107, question:'Nhận xét những giá trị nội dung và nghệ thuật nổi bật trong Chí Phèo.', workId:'chi-pheo'}
  ];
  const results=[];
  for(const item of cases){
   MemoryEngine.clear();
   const requestContext=MocAI.createRequestContext(item.question);
   const startedAt=performance.now();
   const result=await MocAI.dispatch(item.question,{requestContext});
   const elapsedMs=Math.round(performance.now()-startedAt);
   const evidence=(Array.isArray(result?.meta)?result.meta:[]).map(record=>record?.id).filter(Boolean);
   results.push({
    number:item.number,question:item.question,elapsedMs,
    route:requestContext.executionPlan?.[0]?.strategy||null,
    intent:requestContext.parsedInput?.intent||null,
    attempt:requestContext.attempt||null,
    source:result?.source||null,evidence,
    answer:String(result?.answer||''),
    trace:requestContext.trace||[]
   });
   if([1,3,101,104,105,107].includes(item.number)){
    assert.ok(evidence.includes(item.workId),
     'Q'+item.number+' must cite the exact requested work; got '+JSON.stringify(evidence));
   }
   if(item.number===101){
    assert.doesNotMatch(result.answer,/Cao Văn Lầu|Lão Tử/);
   }
   if(item.number===104){
    assert.doesNotMatch(result.answer,/Aesop|Lão Tử|Homer/);
   }
   if(item.number===105){
    assert.doesNotMatch(result.answer,/Nguyễn Công Trứ/);
    assert.match(result.answer,/Nam Cao|chưa đủ|không tìm thấy/i);
   }
   if(item.number===106 && !evidence.includes(item.workId)){
    assert.match(result.answer,/chưa tìm thấy|chưa đủ dữ liệu|không đủ căn cứ/i);
   }
  }
  writeFileSync(resolve(ROOT,'MOC-FOCUSED-REGRESSION.json'),JSON.stringify({
   baseCommit:'d1da034fbdf239005934b85ae22baeb9ca60179e',
   instrumented:true,generatedAt:new Date().toISOString(),total:results.length,results
  },null,2),'utf8');
  console.log('[MOC-FOCUSED-REGRESSION]'+JSON.stringify(results.map(({number,elapsedMs,route,intent,attempt,source,evidence,trace})=>({
   number,elapsedMs,route,intent,attempt,source,evidence,answer:String(result.answer||'').slice(0,400),
   stageTimings:trace.filter(event=>Number.isFinite(event.durationMs)||event.stage==='route-selected')
  }))));
 } finally {
  restore(snap);
 }
});
