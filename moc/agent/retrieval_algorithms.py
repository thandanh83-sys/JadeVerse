"""Corpus-level lexical retrieval algorithms; text primitives are shared from text_algorithms."""
from __future__ import annotations
import math
from collections import Counter
from typing import Mapping, Sequence
from .text_algorithms import tokenize, cosine_similarity

def tfidf_vectors(documents: Sequence[str]) -> list[dict[str, float]]:
    """Build smoothed TF-IDF vectors using this supplied corpus."""
    counts=[Counter(tokenize(doc)) for doc in documents]
    document_frequency=Counter()
    for row in counts: document_frequency.update(row.keys())
    size=len(documents); vectors=[]
    for row in counts:
        vector={}
        for token,count in row.items():
            idf=math.log((1+size)/(1+document_frequency[token]))+1.0
            vector[token]=(1.0+math.log(count))*idf
        vectors.append(vector)
    return vectors

def bm25f(query: str, documents: Sequence[Mapping[str, str]], *,
          fields: Mapping[str, float] | None = None,
          k1: float = 1.5, b: float = 0.75) -> list[tuple[str, float]]:
    """BM25F over explicit fields; every document must provide a stable id."""
    if not math.isfinite(k1) or k1<=0 or not math.isfinite(b) or not 0<=b<=1:
        raise ValueError("k1 must be positive and b must be in [0,1]")
    terms=list(dict.fromkeys(tokenize(query)))
    if not terms or not documents: return []
    weights=dict(fields or {"title":3.0,"author":2.0,"body":1.0})
    if any(not math.isfinite(float(w)) or float(w)<0 for w in weights.values()):
        raise ValueError("field weights must be finite and non-negative")
    prepared=[]; lengths={field:[] for field in weights}; df=Counter()
    for document in documents:
        if "id" not in document: raise ValueError("every document requires an id")
        counts_by_field={}; present=set()
        for field in weights:
            counts=Counter(tokenize(str(document.get(field,""))))
            counts_by_field[field]=counts
            lengths[field].append(sum(counts.values()))
            present.update(counts)
        df.update(present)
        prepared.append((str(document["id"]),counts_by_field))
    averages={field:(sum(values)/len(values) if values else 0.0)
              for field,values in lengths.items()}
    total=len(prepared); results=[]
    for doc_id,counts_by_field in prepared:
        score=0.0
        for term in terms:
            weighted_tf=0.0
            for field,weight in weights.items():
                average=averages[field]
                length=sum(counts_by_field[field].values())
                normalization=1.0-b+b*length/average if average else 1.0
                weighted_tf+=float(weight)*counts_by_field[field][term]/normalization
            if weighted_tf:
                idf=math.log(1.0+(total-df[term]+0.5)/(df[term]+0.5))
                score+=idf*weighted_tf*(k1+1.0)/(weighted_tf+k1)
        results.append((doc_id,score))
    return sorted(results,key=lambda item:(-item[1],item[0]))
