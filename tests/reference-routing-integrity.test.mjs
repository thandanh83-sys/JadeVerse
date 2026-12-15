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
  if(work.referenceStatus!=='blocked'){
   assert.equal(work.file, `van/tac-pham/danh-gia/${work.categoryId}/${work.id}.json`);
  }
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
  assert.equal(link.relationField,field);
  assert.equal(link.catalogFile,'data/van/tac-pham/danh-muc.json');
  assert.equal(link.categoryId??null,work.categoryId??null);
  assert.deepEqual(link.genreIds||[],work.genreIds||[]);
  assert.equal(link.textRecordFile||null,work.textRecordFile||null);
  assert.equal(link.contentFile||null,work.contentFile||null);
 }
});


test('text metadata is never mistaken for verified original content',()=>{
 const works=read('data/van/tac-pham/danh-muc.json');
 for(const work of works){
  if(work.textRecordFile){
   const textRecord=read('data/'+work.textRecordFile);
   assert.equal(textRecord.id,work.id);
   assert.equal(textRecord.title,work.title);
   assert.equal(work.textRecordFile.split('/')[3],work.categoryId);
  }
  if(work.contentFile){
   const original=read('data/'+work.contentFile);
   assert.equal(work.contentReferenceStatus,'verified');
   assert.equal(typeof original.content,'string');
   assert.ok(original.content.trim().length>0);
   assert.ok(['verified','original-in-repository'].includes(original.verificationStatus));
  }else if(work.textRecordFile){
   assert.notEqual(work.contentReferenceStatus,'verified');
  }
  if(work.referenceStatus==='blocked'){
   assert.equal(work.categoryId,null);
   assert.deepEqual(work.genreIds,[]);
   assert.equal(work.textRecordFile,undefined);
   assert.equal(work.contentFile,undefined);
  }
 }
});


test('author catalog paths and reverse links resolve to one exact author/work record',()=>{
 const works=read('data/van/tac-pham/danh-muc.json');
 const authors=read('data/van/tac-gia/danh-muc.json');
 const workById=new Map(works.map(work=>[work.id,work]));
 const sections={
  authorId:'works',
  traditionalAttributionId:'attributedWorks',
  attributionCandidateId:'unverifiedAttributions',
  authorSubjectId:'collections',
  collectiveAuthorId:'collectiveWorks'
 };
 const seenAuthors=new Set();
 for(const row of authors){
  assert.ok(row.id&&!seenAuthors.has(row.id),'duplicate author ID '+row.id);
  seenAuthors.add(row.id);
  assert.equal(row.file,`van/tac-gia/${row.id}.json`);
  const profile=read('data/'+row.file);
  assert.equal(profile.id,row.id);
  assert.equal(profile.title,row.title);
  for(const [field,section] of Object.entries(sections)){
   const links=profile[section]||[];
   assert.ok(Array.isArray(links),row.id+'.'+section+' must be an array');
   const seenWorks=new Set();
   for(const link of links){
    assert.ok(link&&typeof link==='object');
    assert.ok(typeof link.id==='string'&&link.id.trim(),row.id+'.'+section+' missing work ID');
    assert.ok(!seenWorks.has(link.id),row.id+'.'+section+' duplicate '+link.id);
    seenWorks.add(link.id);
    // Profile-only bibliography mentions are not routable catalogue links.
    if(link.recordStatus==='profile-only'){
     assert.equal(link.file,undefined,row.id+'.'+section+' profile-only mention must not claim a file');
     assert.equal(link.relationField,undefined,row.id+'.'+section+' profile-only mention must not claim a relation');
     continue;
    }
    const work=workById.get(link.id);
    assert.ok(work,row.id+'.'+section+' dangling catalogued work ID '+link.id);
    assert.equal(work[field],row.id,row.id+'.'+section+' foreign-key mismatch '+link.id);
    assert.equal(link.file,work.file);
    assert.equal(link.relationField,field);
    assert.equal(link.catalogFile,'data/van/tac-pham/danh-muc.json');
    assert.equal(link.categoryId??null,work.categoryId??null);
    assert.deepEqual(link.genreIds||[],work.genreIds||[]);
    assert.equal(link.textRecordFile||null,work.textRecordFile||null);
    assert.equal(link.contentFile||null,work.contentFile||null);
   }
  }
 }
});

test('runtime refuses metadata fallbacks and unverified original text',()=>{
 const source=readFileSync(resolve(process.cwd(),'js/network/data-hub.js'),'utf8');
 assert.match(source,/Không thể xác minh tệp chi tiết/);
 assert.match(source,/return null;/);
 assert.doesNotMatch(source,/meta\.data \|\| fallback\?\.data/);
 assert.match(source,/contentReferenceStatus !== 'verified'/);
 assert.match(source,/hasExactAuthorReverseLink/);
});
