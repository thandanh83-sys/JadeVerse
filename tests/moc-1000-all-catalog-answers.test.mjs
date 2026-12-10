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

function authorName(record) {
 return String(record?.title || record?.name || '').replace(/^Chân Dung Tác Giả:\s*/i,'').trim();
}
function interleave(authors, works) {
 const out=[];
 for(let i=0;i<Math.max(authors.length,works.length);i++){
  if(authors[i]) out.push({type:'author',record:authors[i],name:authorName(authors[i])});
  if(works[i]) out.push({type:'work',record:works[i],name:String(works[i].title||works[i].name||'').trim()});
 }
 return out.filter(x=>x.record?.id&&x.name);
}
const authorTemplates = [
 name=>`Trong kho Văn Hiến, hồ sơ về ${name} ghi nhận những thông tin khái quát nào?`,
 name=>`Theo hồ sơ hiện có, ${name} gắn với quốc gia hoặc nền văn học nào?`,
 name=>`Thời kỳ hoạt động của ${name} được ghi nhận ra sao, và niên đại có điểm nào cần thận trọng?`,
 name=>`Phong cách sáng tác của ${name} có những đặc trưng gì theo dữ liệu lưu trữ?`,
 name=>`Những chủ đề, thể loại hoặc lĩnh vực nào gắn với ${name} trong hồ sơ?`,
 name=>`Những tác phẩm nào trong danh mục Văn Hiến đang được ghi nhận là gắn với ${name}?`
];
const workTemplates = [
 name=>`Trong danh mục Văn Hiến, ai được ghi là tác giả hoặc chủ thể sáng tác của ${name}?`,
 name=>`Hồ sơ ${name} mô tả nội dung hoặc đối tượng phản ánh như thế nào?`,
 name=>`Thể loại và loại hình của ${name} được ghi nhận cụ thể ra sao?`,
 name=>`Những chủ đề và từ khóa nào gắn với ${name} trong dữ liệu?`,
 name=>`Niên đại, bối cảnh thời kỳ và ngôn ngữ của ${name} được ghi nhận thế nào?`,
 name=>`Khi giới thiệu ${name}, những dữ kiện thư mục nào cần nêu và thông tin nào chưa đủ căn cứ để kết luận?`
];
const catalogEntities = interleave(
 readJson('data/data-tac-gia.json'),
 readJson('data/data-tac-pham.json')
);
const catalogQuestions = catalogEntities.flatMap((entity,index)=>{
 const templates=entity.type==='author'?authorTemplates:workTemplates;
 const prompts=templates.slice(0,5).map(make=>make(entity.name));
 if(index<120) prompts.push(templates[5](entity.name));
 return prompts.map((question,variant)=>({
  question,
  targetId:entity.record.id,
  targetName:entity.name,
  targetType:entity.type,
  variant:variant+1
 }));
});
test('1000 câu hỏi đa dạng trên toàn bộ hồ sơ tác giả và tác phẩm — MocAI.dispatch',async()=>{
 const snap=snapshot();
 try{
  const {works,authors}=await boot();
  const questions=catalogQuestions;
  assert.equal(authors.length,82,'The benchmark must include every author profile in the current catalog.');
  assert.equal(works.length,94,'The benchmark must include every work record in the current catalog.');
  assert.equal(catalogEntities.length,176,'Every author and work record must be represented.');
  assert.equal(questions.length,1000,'Generate exactly 1000 catalog-wide questions.');
  assert.equal(new Set(questions.map(x=>x.question)).size,1000,'All 1000 questions must be distinct.');
  const resolutionMismatches = questions.filter(item => DataHub.resolveIdFromQuery(item.question)?.id !== item.targetId);
  assert.equal(
   resolutionMismatches.length,
   0,
   'Every complete natural-language question must resolve to its exact catalog target: ' +
    resolutionMismatches.slice(0,12).map(item => item.question + ' => ' + (DataHub.resolveIdFromQuery(item.question)?.id || 'unresolved') + ' (expected ' + item.targetId + ')').join(' | ')
  );
  const targetIds=new Set(questions.map(x=>x.targetId));
  assert.equal(targetIds.size,176,'Every catalog record must receive questions.');
  const results=[];
  for(let i=0;i<questions.length;i++){
   MemoryEngine.clear();
   const item=questions[i];
   let result;
   try{result=await MocAI.dispatch(item.question);}
   catch(error){result={answer:'',source:'dispatch-error',detail:String(error),meta:[]};}
   results.push({
    number:i+1,
    question:item.question,
    targetId:item.targetId,
    targetName:item.targetName,
    targetType:item.targetType,
    variant:item.variant,
    answer:String(result?.answer||''),
    source:String(result?.source||''),
    detail:String(result?.detail||''),
    evidence:(Array.isArray(result?.meta)?result.meta:[]).map(x=>({id:x?.id||'',title:x?.title||x?.name||''}))
   });
  }
  const nonempty=results.filter(x=>x.answer.trim()).length;
  const matchedEvidence=results.filter(x=>x.evidence.some(e=>e.id===x.targetId)).length;
  const sourceCounts=results.reduce((counts,item)=>(counts[item.source||'unknown']=(counts[item.source||'unknown']||0)+1,counts),{});
  const byType=['author','work'].map(type=>{
   const items=results.filter(x=>x.targetType===type);
   return {type,questions:items.length,nonempty:items.filter(x=>x.answer.trim()).length,matchedEvidence:items.filter(x=>x.evidence.some(e=>e.id===x.targetId)).length};
  });
  const summary={
   total:results.length,
   uniqueQuestions:new Set(results.map(x=>x.question)).size,
   authorProfiles:authors.length,
   workRecords:works.length,
   coveredRecords:targetIds.size,
   nonempty,
   empty:results.length-nonempty,
   matchedEvidence,
   evidenceMismatch:results.length-matchedEvidence,
   sourceCounts,
   byType
  };
  const reportPath=resolve(ROOT,'MOC-1000-ALL-CATALOG-ANSWERS.json');
  writeFileSync(reportPath,JSON.stringify({summary,generatedAt:new Date().toISOString(),results},null,2),'utf8');
  for(const item of results){
   const encoded=Buffer.from(JSON.stringify(item),'utf8').toString('base64');
   const chunkSize=300;
   const total=Math.ceil(encoded.length/chunkSize);
   for(let offset=0;offset<encoded.length;offset+=chunkSize){
    const part=encoded.slice(offset,offset+chunkSize);
    console.log('[MOCCATALOG1000-RESULT]'+item.number+'|'+(Math.floor(offset/chunkSize)+1)+'|'+total+'|'+part);
   }
  }
  console.log('[MOC-CATALOG-1000-SUMMARY]'+JSON.stringify(summary));
  assert.equal(matchedEvidence,1000,'Every answer must cite its exact target record; inspect the report for mismatches.');
  assert.equal(nonempty,1000,'All 1000 dispatches must return a non-empty answer; inspect report for answer quality.');
 }finally{restore(snap);}
});
