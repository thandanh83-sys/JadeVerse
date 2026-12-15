#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Synchronize exact ID-based work, author, category and original-text links."""
import json,re,unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent; DATA=ROOT/"data"
W=DATA/"van/tac-pham/danh-muc.json"; A=DATA/"van/tac-gia/danh-muc.json"
C=DATA/"van/the-loai/danh-muc.json"; G=DATA/"van/the-loai/tu-dien-the-loai.json"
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
 p.resolve().relative_to(DATA.resolve()); return p
def main():
 works,authors,cats,genres=map(read,(W,A,C,G)); author_ids={x["id"] for x in authors}; cat_ids={x["id"] for x in cats}
 genre_by={}
 for g in genres:
  k=norm(g["name"])
  if k in genre_by: raise ValueError("Duplicate normalized genre name "+g["name"])
  genre_by[k]=g
 originals={}
 for p in (DATA/"van/tac-pham/van-ban").rglob("*.json"):
  if p.is_symlink(): raise ValueError(f"Symlink {p}")
  x=read(p)
  if isinstance(x,dict) and isinstance(x.get("id"),str): originals.setdefault(x["id"],[]).append((p.relative_to(DATA).as_posix(),x))
 expected={a["id"]:{s:[] for s,_ in REL.values()} for a in authors}; seen=set()
 for w in works:
  wid=w.get("id")
  if not isinstance(wid,str) or wid in seen: raise ValueError(f"Duplicate/invalid work ID {wid!r}")
  seen.add(wid); detail_path=resolve(w.get("file"),"van/tac-pham/danh-gia/"); detail=read(detail_path)
  if detail.get("id")!=wid or detail.get("title")!=w.get("title"): raise ValueError(f"Assessment ID/title mismatch {wid}")
  category=w.get("categoryId") or w.get("loai_hinh") or detail.get("loai_hinh")
  if category not in cat_ids or category!=detail.get("loai_hinh"): raise ValueError(f"Category ID mismatch {wid}")
  labels=detail.get("the_loai",[]); labels=[labels] if isinstance(labels,str) else labels
  if not isinstance(labels,list): raise ValueError(f"Invalid genre labels {wid}")
  gids=[]
  for label in labels:
   g=genre_by.get(norm(label))
   if g:
    if g.get("parent")==category and g["id"] not in gids: gids.append(g["id"])
  candidates=originals.get(wid,[]); exact=[(p,x) for p,x in candidates if x.get("title")==w.get("title")]
  if len(exact)>1 or (candidates and not exact): raise ValueError(f"Original-text ID/title mismatch {wid}")
  if exact and exact[0][0].split("/")[3]!=category: raise ValueError(f"Original-text category path mismatch {wid}")
  content=exact[0][0] if exact and exact[0][0].split('/')[3]==category else None
  w["categoryId"]=category; w["genreIds"]=gids
  if content: w["contentFile"]=content
  else: w.pop("contentFile",None)
  if detail.get("categoryId")!=category or detail.get("genreIds")!=gids:
   detail["categoryId"]=category; detail["genreIds"]=gids; write(detail_path,detail)
  for field,(section,status) in REL.items():
   aid=w.get(field)
   if aid is None: continue
   if aid not in author_ids: raise ValueError(f"{wid}.{field} unknown author ID {aid!r}")
   link={"id":wid,"title":w["title"],"recordStatus":status,"relationField":field,"file":w["file"],"catalogFile":"van/tac-pham/danh-muc.json","categoryId":category,"genreIds":gids}
   if content: link["contentFile"]=content
   expected[aid][section].append(link)
 for a in authors:
  aid=a["id"]; p=resolve(a.get("file"),"van/tac-gia/"); profile=read(p)
  if profile.get("id")!=aid: raise ValueError(f"Author profile ID mismatch {aid}")
  changed=False
  for section,items in expected[aid].items():
   old=profile.get(section,[])
   if not isinstance(old,list): raise ValueError(f"{aid}.{section} must be an array")
   keep=[x for x in old if isinstance(x,dict) and isinstance(x.get("id"),str) and x["id"] not in seen]
   new=keep+sorted(items,key=lambda x:x["id"])
   if new!=old: profile[section]=new; changed=True
  counts={"scope":"data/van/tac-pham/danh-muc.json","singleAuthor":sum(x.get("authorId")==aid for x in works),"disputedAttributions":sum(x.get("traditionalAttributionId")==aid for x in works),"unverifiedAttributions":sum(x.get("attributionCandidateId")==aid for x in works),"authorCollections":sum(x.get("authorSubjectId")==aid for x in works),"collectiveWorks":sum(x.get("collectiveAuthorId")==aid for x in works)}
  if profile.get("catalogRelationCounts")!=counts: profile["catalogRelationCounts"]=counts; changed=True
  if changed: write(p,profile)
 write(W,works); print(f"Synced exact references: {len(works)} works, {len(authors)} authors.")
if __name__=="__main__": main()
