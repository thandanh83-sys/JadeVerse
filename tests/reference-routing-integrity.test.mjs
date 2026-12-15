import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const read=p=>JSON.parse(readFileSync(resolve(process.cwd(),p),'utf8'));
test('work catalogue routes only through exact IDs and verified paths',()=>{
 const works=read('data/van/tac-pham/danh-muc.json');
 const ids=new Set();
 for(const work of works){
  assert.ok(work.id&&!ids.has(work.id), 'duplicate work ID '+work.id); ids.add(work.id);
  assert.ok(Array.isArray(work.genreIds));
  if(work.referenceStatus==='blocked'){
   assert.equal(work.categoryId,null); assert.deepEqual(work.genreIds,[]); assert.equal(work.contentFile,undefined);
  }else{
   assert.ok(work.categoryId&&work.categoryId===work.loai_hinh);
  }
  if(work.textRecordFile){const textRecord=read('data/'+work.textRecordFile);assert.equal(textRecord.id,work.id);assert.equal(textRecord.title,work.title);}
  if(work.contentFile){
   const path=work.contentFile.startsWith('data/')?work.contentFile:'data/'+work.contentFile;
   const original=read(path); assert.equal(original.id,work.id); assert.equal(original.title,work.title);
  }
 }
});
test('author reverse links point to exact work IDs and file paths',()=>{
 const works=read('data/van/tac-pham/danh-muc.json'), authors=read('data/van/tac-gia/danh-muc.json');
 const profiles=new Map(authors.map(a=>[a.id,read('data/'+a.file)]));
 const relations=[['authorId','works'],['traditionalAttributionId','attributedWorks'],['attributionCandidateId','unverifiedAttributions'],['authorSubjectId','collections'],['collectiveAuthorId','collectiveWorks']];
 for(const work of works) for(const [field,section] of relations){
  const aid=work[field]; if(!aid) continue;
  const link=profiles.get(aid)?.[section]?.find(x=>x.id===work.id);
  assert.ok(link,aid+'.'+section+' missing '+work.id);
  assert.equal(link.file,work.file);
  assert.equal(link.catalogFile,'data/van/tac-pham/danh-muc.json');
  assert.equal(link.textRecordFile||null,work.textRecordFile||null);
  assert.equal(link.contentFile||null,work.contentFile||null);
 }
});
