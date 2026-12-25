"""Deterministic Vietnamese-English normalization and typo matching."""
from __future__ import annotations
import re
import unicodedata
STOPWORDS = frozenset({
 "va","la","cua","cho","trong","mot","nhung","cac","toi","ban","gi","nao","hay","ve","voi","tu","duoc","den","nay","do","co","khong","thi","ma","nhu","khi","tai","tren","duoi",
 "a","an","and","are","as","at","be","by","for","from","in","into","is","it","of","on","or","that","the","this","to","was","were","with","what","which","who","how",
})
CONCEPT_PAIRS = {
 "poem":("tho",),"poetry":("tho",),"verse":("tho",),"tho":("poem","poetry","verse"),
 "author":("tac gia",),"writer":("tac gia",),"tac gia":("author","writer"),
 "work":("tac pham",),"literary work":("tac pham",),"tac pham":("work","literary work"),
 "title":("tieu de",),"tieu de":("title",),"text":("van ban",),"van ban":("text",),
 "genre":("the loai",),"the loai":("genre",),"story":("truyen",),"truyen":("story",),
}
def normalize_text(text: str) -> str:
 value=str(text or "").replace("đ","d").replace("Đ","D")
 value=unicodedata.normalize("NFD",value).lower()
 value="".join(ch for ch in value if unicodedata.category(ch)!="Mn")
 return re.sub(r"[^a-z0-9\s]+"," ",value).strip()
def tokenize_text(text: str) -> list[str]:
 return [t for t in normalize_text(text).split() if len(t)>1 and t not in STOPWORDS]
def expand_bilingual_tokens(query: str) -> list[str]:
 normalized=normalize_text(query); expanded=list(tokenize_text(normalized))
 for phrase in sorted(CONCEPT_PAIRS,key=lambda value:(-len(value),value)):
  if phrase in normalized:
   for translation in CONCEPT_PAIRS[phrase]: expanded.extend(tokenize_text(translation))
 return list(dict.fromkeys(expanded))
def levenshtein_distance(left: str,right: str) -> int:
 a,b=str(left),str(right)
 if len(a)<len(b): a,b=b,a
 if not b: return len(a)
 previous=list(range(len(b)+1))
 for i,ca in enumerate(a,1):
  current=[i]
  for j,cb in enumerate(b,1):
   current.append(min(current[j-1]+1,previous[j]+1,previous[j-1]+(ca!=cb)))
  previous=current
 return previous[-1]
def levenshtein_similarity(left: str,right: str) -> float:
 a,b=normalize_text(left),normalize_text(right); denominator=max(len(a),len(b))
 return 1.0 if denominator==0 else max(0.0,1.0-levenshtein_distance(a,b)/denominator)
