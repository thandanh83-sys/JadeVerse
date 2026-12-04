import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const json = async p => JSON.parse(await readFile(new URL("../" + p, import.meta.url), "utf8"));
const normalize = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();

test("active catalogue counts and identifiers are stable", async () => {
 const [a,w,g]=await Promise.all([json("data/data-tac-gia.json"),json("data/data-tac-pham.json"),json("data/data-tu-dien-the-loai.json")]);
 assert.equal(a.length,81);assert.equal(w.length,110);assert.equal(g.length,20);
 for(const rows of [a,w,g])assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
 for(const rows of [a,w])assert.equal(new Set(rows.map(x=>normalize(x.title))).size,rows.length);
});
test("every active author and work detail file matches its index",async()=>{
 const [a,w,af,wf]=await Promise.all([json("data/data-tac-gia.json"),json("data/data-tac-pham.json"),readdir(new URL("../data/tac-gia/",import.meta.url)),readdir(new URL("../data/tac-pham/",import.meta.url))]);
 const aset=new Set(af.filter(x=>x.endsWith(".json")).map(x=>x.slice(0,-5))),wset=new Set(wf.filter(x=>x.endsWith(".json")).map(x=>x.slice(0,-5)));
 assert.deepEqual(a.filter(x=>!aset.has(x.id)),[]);assert.deepEqual(w.filter(x=>!wset.has(x.id)),[]);
 assert.deepEqual([...aset].filter(id=>!a.some(x=>x.id===id)),[]);assert.deepEqual([...wset].filter(id=>!w.some(x=>x.id===id)),[]);
 for(const row of a){const d=await json("data/tac-gia/"+row.id+".json");assert.equal(d.id,row.id);assert.equal(d.title,row.title);assert.equal(d.nationality,row.nationality,row.id);}
 for(const row of w){const d=await json("data/tac-pham/"+row.id+".json");assert.equal(d.id,row.id);assert.equal(d.title,row.title);assert.equal(d.author,row.author,row.id);}
});
test("genre links resolve only to the corresponding record collections",async()=>{
 const [g,c,a,w,t]=await Promise.all([json("data/data-tu-dien-the-loai.json"),json("data/data-the-loai.json"),json("data/data-tac-gia.json"),json("data/data-tac-pham.json"),json("data/data-ly-thuyet.json")]);
 const as=new Set(a.map(x=>x.id)),ws=new Set(w.map(x=>x.id)),ts=new Set(t.map(x=>x.id));
 for(const x of g){assert.ok(c[x.parent],x.id);for(const id of x.related||[])assert.ok(ws.has(id),x.id+":"+id);for(const id of x.relatedAuthors||[])assert.ok(as.has(id),x.id+":"+id);for(const id of x.relatedTheory||[])assert.ok(ts.has(id),x.id+":"+id);}
});
test("manifest totals and PWA shortcut counts match current catalogues",async()=>{
 const [m,a,w,g,t,p]=await Promise.all([json("data/manifests/index.json"),json("data/manifests/node-ky-tai.json"),json("data/manifests/node-tinh-hoa.json"),json("data/manifests/node-the-loai.json"),json("data/manifests/node-triet-thuyet.json"),json("manifest.json")]);
 assert.equal(m.metadata.totalRecords,229);assert.equal(a.recordCount,81);assert.equal(w.recordCount,110);assert.equal(g.recordCount,20);assert.equal(t.recordCount,18);
 assert.equal(p.shortcuts[0].description,"Tra cứu danh mục 110 tác phẩm văn học");assert.ok(p.shortcuts[1].description.includes("81 tác giả"));
});
test("offline data revision tokens are valid Git blob IDs for current bytes",async()=>{
 const m=await json("data/manifests/data-version.json");assert.equal(m.hashAlgorithm,"git-blob-sha1");
 assert.ok(m.files["./data/data-tac-gia.json"]);assert.ok(m.files["./data/data-tac-pham.json"]);
 for(const [path,expected] of Object.entries(m.files)){const bytes=await readFile(new URL("../"+path.replace(/^\.\//,""),import.meta.url));const header=Buffer.from("blob "+bytes.length+"\0");const actual=createHash("sha1").update(Buffer.concat([header,bytes])).digest("hex");assert.equal(actual,expected,path);}
});
test("unverified work records are archived and excluded from active index",async()=>{
 const w=await json("data/data-tac-pham.json"),active=new Set(w.map(x=>x.id)),files=(await readdir(new URL("../data/tac-pham-chua-xac-minh/",import.meta.url))).filter(x=>x.endsWith(".json")).sort();
 assert.deepEqual(files,["cay-lua-con-dao.json","thoi-xa.json","to-lam.json","trai-tim-dung-cam.json"]);
 for(const f of files){const d=await json("data/tac-pham-chua-xac-minh/"+f);assert.equal(d.reviewStatus,"needs-source");assert.equal(d.activeInCatalogue,false);assert.ok(!active.has(d.id));}
});
test("random quote renderer skips quote records marked as needing source review",async()=>{
 const [q,main]=await Promise.all([json("data/data-danh-ngon.json"),readFile(new URL("../js/main.js",import.meta.url),"utf8")]);
 assert.ok(q.filter(x=>x.verificationStatus==="needs-source").length>=10);
 assert.match(main,/filter\(quote\s*=>\s*quote\s*&&\s*quote\.verificationStatus\s*!==\s*'needs-source'\)/);
 assert.ok(q.some(x=>x.author==="Will Durant"&&x.verificationStatus==="translated-paraphrase"));
});
test("all contemplative dimensions have three questions and precache is complete",async()=>{
 const [p,s]=await Promise.all([json("data/contemplative-prompts.json"),json("data/manifests/static-assets.json")]);
 for(const [k,v] of Object.entries(p)){if(k.startsWith("_"))continue;assert.equal(v.questions.length,3,k);}
 assert.ok(s.json_data.includes("./data/contemplative-prompts.json"));
});
