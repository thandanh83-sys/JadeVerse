#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Synchronize exact ID-based work, author, category and original-text links."""
import json,re,unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
DATA=ROOT/"data"
W=DATA/"van/tac-pham/danh-muc.json"
A=DATA/"van/tac-gia/danh-muc.json"
C=DATA/"van/the-loai/danh-muc.json"
G=DATA/"van/the-loai/tu-dien-the-loai.json"
REL={"authorId":("works","catalogued"),"traditionalAttributionId":("attributedWorks","disputed"),"attributionCandidateId":("unverifiedAttributions","unverified"),"authorSubjectId":("collections","collection"),"collectiveAuthorId":("collectiveWorks","collective")}
def read(p): return json.loads(p.read_text(encoding="utf-8"))
def write(p,v): p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def norm(v):
 s=unicodedata.normalize("NFD",str(v or "").lower()).replace("đ","d")
 return re.sub(r"[^a-z0-9]+"," ","".join(x for x in s if unicodedata.category(x)!="Mn")).strip()
def resolve(value,prefix):
 if not isinstance(value,str) or not value.startswith(prefix) or "\\" in value or ".." in Path(value).parts or Path(value).is_absolute(): raise ValueError(f"Unsafe path {value!r}")
 p=DATA/value
 if not p.is_file() or p.is_symlink(): raise ValueError(f"Missing/symlink file {value}")
 p.resolve().relative_to(DATA.resolve())
 return p

def replace_legacy_paths(value):
 if isinstance(value,dict):
  return {key:replace_legacy_paths(item) for key,item in value.items()}
 if isinstance(value,list):
  return [replace_legacy_paths(item) for item in value]
 if isinstance(value,str):
  replacements={
   "data/data-danh-gia-tac-pham.json":"data/van/tac-pham/danh-muc.json",
   "data/data-tac-gia.json":"data/van/tac-gia/danh-muc.json",
   "data/data-the-loai.json":"data/van/the-loai/danh-muc.json",
   "data/data-tu-dien-the-loai.json":"data/van/the-loai/tu-dien-the-loai.json",
   "data/tac-pham-muc-luc.json":"data/van/tac-pham/muc-luc.json",
   "data/tac-gia/":"data/van/tac-gia/",
   "data/the-loai/":"data/van/the-loai/",
   "data/tu-dien/":"data/van/tu-dien/",
  }
  for old,new in replacements.items(): value=value.replace(old,new)
 return value

def main():
 works,authors,cats,genres=map(read,(W,A,C,G))
 # Normalize legacy source-path strings throughout the literature data tree.
 for json_path in (DATA/"van").rglob("*.json"):
  if json_path.is_symlink(): raise ValueError(f"Symlink {json_path}")
  raw=read(json_path); updated=replace_legacy_paths(raw)
  if updated!=raw: write(json_path,updated)
 author_ids={x["id"] for x in authors}
 cat_ids={x["id"] for x in cats}
 genre_by={}
 for g in genres:
  labels=[g["name"]]+(g.get("aliases",[]) if isinstance(g.get("aliases",[]),list) else [])
  for label in labels:
   key=norm(label)
   if key in genre_by and genre_by[key]["id"]!=g["id"]: raise ValueError("Duplicate normalized genre alias "+label)
   genre_by[key]=g
 originals={}
 for p in (DATA/"van/tac-pham/van-ban").rglob("*.json"):
  if p.is_symlink(): raise ValueError(f"Symlink {p}")
  record=read(p)
  if isinstance(record,dict) and isinstance(record.get("id"),str):
   originals.setdefault(record["id"],[]).append((p.relative_to(DATA).as_posix(),record))
 expected={a["id"]:{section:[] for section,_ in REL.values()} for a in authors}
 seen=set()
 blocked=[]
 for work in works:
  wid=work.get("id")
  if not isinstance(wid,str) or wid in seen: raise ValueError(f"Duplicate/invalid work ID {wid!r}")
  seen.add(wid)
  detail_path=resolve(work.get("file"),"van/tac-pham/danh-gia/")
  detail=read(detail_path)
  if detail.get("id")!=wid or detail.get("title")!=work.get("title"): raise ValueError(f"Assessment ID/title mismatch {wid}")
  category=work.get("loai_hinh")
  assessment_path_parts=work["file"].split("/")
  path_conflict=(len(assessment_path_parts)!=5 or assessment_path_parts[0:3]!=["van","tac-pham","danh-gia"] or assessment_path_parts[3]!=category or assessment_path_parts[4]!=wid+".json")
  category_conflict=category not in cat_ids or category!=detail.get("loai_hinh")
  conflict=category_conflict or path_conflict
  if conflict:
   blocked.append(wid)
   category=None
  labels=detail.get("the_loai",[])
  labels=[labels] if isinstance(labels,str) else labels
  if not isinstance(labels,list): raise ValueError(f"Invalid genre labels {wid}")
  genre_ids=[]
  if not conflict:
   for label in labels:
    genre=genre_by.get(norm(label))
    if genre and genre.get("parent")==category and genre["id"] not in genre_ids:
     genre_ids.append(genre["id"])
  candidates=originals.get(wid,[])
  exact=[(path,record) for path,record in candidates if record.get("title")==work.get("title")]
  text_record_file=None
  content_file=None
  content_status="not-present"
  if len(exact)>1:
   content_status="unresolved-ambiguous"
  elif candidates and not exact:
   content_status="unresolved-id-title-mismatch"
  elif exact and conflict:
   content_status="unresolved-category-conflict"
  elif exact and (exact[0][0].split("/")[3]!=category or Path(exact[0][0]).stem!=wid):
   content_status="unresolved-file-path-mismatch"
  elif exact:
   text_record_file=exact[0][0]
   record=exact[0][1]
   if isinstance(record.get("content"),str) and record["content"].strip() and record.get("verificationStatus") in ("verified","original-in-repository"):
    content_file=text_record_file
    content_status="verified"
   elif isinstance(record.get("content"),str) and record["content"].strip():
    content_status="content-present-unverified"
   else:
    content_status="metadata-only-pending-text-verification"
  work["categoryId"]=category
  work["genreIds"]=genre_ids
  work["referenceStatus"]="blocked" if conflict else "verified"
  if conflict:
   work["referenceIssues"]=([ "category-id-conflict" ] if category_conflict else []) + ([ "assessment-file-path-conflict" ] if path_conflict else [])
  else: work.pop("referenceIssues",None)
  work["contentReferenceStatus"]=content_status
  if text_record_file: work["textRecordFile"]=text_record_file
  else: work.pop("textRecordFile",None)
  if content_file: work["contentFile"]=content_file
  else: work.pop("contentFile",None)
  detail["categoryId"]=category
  detail["genreIds"]=genre_ids
  detail["referenceStatus"]=work["referenceStatus"]
  if conflict: detail["referenceIssues"]=work["referenceIssues"]
  else: detail.pop("referenceIssues",None)
  write(detail_path,detail)
  for field,(section,status) in REL.items():
   aid=work.get(field)
   if aid is None: continue
   if aid not in author_ids: raise ValueError(f"{wid}.{field} unknown author ID {aid!r}")
   link={"id":wid,"title":work["title"],"recordStatus":status,"relationField":field,"file":work["file"],"catalogFile":"data/van/tac-pham/danh-muc.json","categoryId":category,"genreIds":genre_ids,"referenceStatus":work["referenceStatus"],"contentReferenceStatus":content_status}
   if text_record_file: link["textRecordFile"]=text_record_file
   if content_file: link["contentFile"]=content_file
   expected[aid][section].append(link)
 for author in authors:
  aid=author["id"]
  profile_path=resolve(author.get("file"),"van/tac-gia/")
  profile=read(profile_path)
  if profile.get("id")!=aid or profile_path.stem!=aid: raise ValueError(f"Author profile ID/path mismatch {aid}")
  changed=False
  for section,items in expected[aid].items():
   old=profile.get(section,[])
   if not isinstance(old,list): raise ValueError(f"{aid}.{section} must be an array")
   keep=[item for item in old if isinstance(item,dict) and isinstance(item.get("id"),str) and item["id"] not in seen]
   merged=keep+sorted(items,key=lambda item:item["id"])
   if merged!=old: profile[section]=merged; changed=True
  counts={"scope":"data/van/tac-pham/danh-muc.json","singleAuthor":sum(x.get("authorId")==aid for x in works),"disputedAttributions":sum(x.get("traditionalAttributionId")==aid for x in works),"unverifiedAttributions":sum(x.get("attributionCandidateId")==aid for x in works),"authorCollections":sum(x.get("authorSubjectId")==aid for x in works),"collectiveWorks":sum(x.get("collectiveAuthorId")==aid for x in works)}
  if profile.get("catalogRelationCounts")!=counts: profile["catalogRelationCounts"]=counts; changed=True
  if changed: write(profile_path,profile)

 # Synchronize the table-of-contents path from the canonical work ID map.
 toc_path=DATA/"van/tac-pham/muc-luc.json"
 toc=read(toc_path)
 by_id={row["id"]:row for row in works}
 def sync_toc(node):
  if isinstance(node,list):
   for child in node: sync_toc(child)
  elif isinstance(node,dict):
   wid=node.get("id")
   if isinstance(wid,str) and wid in by_id and isinstance(node.get("path"),str):
    node["path"]="./"+Path(by_id[wid]["file"]).relative_to("van/tac-pham").as_posix()
   for child in node.values(): sync_toc(child)
 sync_toc(toc)
 if isinstance(toc,dict):
  toc["generatedFrom"]="./danh-muc.json"
  toc["description"]="Mục lục phân loại tác phẩm; mọi đường dẫn được đồng bộ từ ./danh-muc.json theo ID."
 write(toc_path,toc)
 write(W,works)
 print(f"Synced exact references: {len(works)} works, {len(authors)} authors; quarantined {len(blocked)} category conflicts: {', '.join(blocked)}")
if __name__=="__main__": main()
