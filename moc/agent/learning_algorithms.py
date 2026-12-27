"""Deterministic evaluation and feedback-analysis algorithms for Mộc."""
from __future__ import annotations
import hashlib, math

def classification_metrics(labels, predictions):
    if len(labels) != len(predictions) or not labels:
        raise ValueError("labels and predictions need equal non-zero length")
    if any(v not in (0, 1) for v in list(labels) + list(predictions)):
        raise ValueError("binary values must be 0 or 1")
    tp=sum(y==1 and p==1 for y,p in zip(labels,predictions))
    tn=sum(y==0 and p==0 for y,p in zip(labels,predictions))
    fp=sum(y==0 and p==1 for y,p in zip(labels,predictions))
    fn=sum(y==1 and p==0 for y,p in zip(labels,predictions))
    precision=tp/(tp+fp) if tp+fp else 0.0
    recall=tp/(tp+fn) if tp+fn else 0.0
    f1=2*precision*recall/(precision+recall) if precision+recall else 0.0
    return {"count":len(labels),"tp":tp,"tn":tn,"fp":fp,"fn":fn,
            "accuracy":(tp+tn)/len(labels),"precision":precision,"recall":recall,"f1":f1}
