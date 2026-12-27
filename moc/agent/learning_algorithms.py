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

def expected_calibration_error(probabilities, outcomes, *, bins=10):
    if len(probabilities)!=len(outcomes) or not probabilities:
        raise ValueError("probabilities and outcomes need equal non-zero length")
    if isinstance(bins,bool) or not isinstance(bins,int) or bins<=0:
        raise ValueError("bins must be positive")
    buckets=[[] for _ in range(bins)]
    for raw, outcome in zip(probabilities,outcomes):
        p=float(raw)
        if not math.isfinite(p) or not 0<=p<=1 or outcome not in (0,1):
            raise ValueError("invalid probability or binary outcome")
        buckets[min(bins-1,int(p*bins))].append((p,outcome))
    total=len(probabilities)
    return sum(len(bucket)/total*abs(
        sum(p for p,_ in bucket)/len(bucket)-sum(y for _,y in bucket)/len(bucket)
    ) for bucket in buckets if bucket)

def deterministic_split(items, *, test_fraction=0.2, salt="moc-split-v1"):
    fraction=float(test_fraction)
    if not math.isfinite(fraction) or not 0<fraction<1:
        raise ValueError("test_fraction must be between 0 and 1")
    train,test=[],[]; threshold=int(fraction*(1<<256))
    for item in items:
        digest=hashlib.sha256((salt+"\\0"+str(item)).encode("utf-8")).digest()
        (test if int.from_bytes(digest,"big")<threshold else train).append(str(item))
    return train,test

def population_stability_index(reference, current, *, bins=10, epsilon=1e-6):
    if not reference or not current or isinstance(bins,bool) or not isinstance(bins,int) or bins<=0:
        raise ValueError("non-empty samples and positive bins are required")
    if not math.isfinite(epsilon) or epsilon<=0: raise ValueError("epsilon must be positive")
    def proportions(values):
        counts=[0]*bins
        for raw in values:
            value=float(raw)
            if not math.isfinite(value) or not 0<=value<=1:
                raise ValueError("PSI inputs must be in [0,1]")
            counts[min(bins-1,int(value*bins))]+=1
        return [(n+epsilon)/(len(values)+epsilon*bins) for n in counts]
    expected,actual=proportions(reference),proportions(current)
    return sum((a-e)*math.log(a/e) for e,a in zip(expected,actual))

def feedback_rate(successes, failures):
    if any(isinstance(v,bool) or not isinstance(v,int) or v<0 for v in (successes,failures)):
        raise ValueError("counts must be non-negative integers")
    total=successes+failures
    return successes/total if total else 0.0
