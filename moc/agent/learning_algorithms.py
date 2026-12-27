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

def calibration_bins(probabilities, outcomes, *, bins=10):
    """Return reliability-bin counts, mean predictions and observed frequencies."""
    if len(probabilities) != len(outcomes) or not probabilities:
        raise ValueError("probabilities and outcomes need equal non-zero length")
    if isinstance(bins, bool) or not isinstance(bins, int) or bins <= 0:
        raise ValueError("bins must be positive")
    buckets = [[] for _ in range(bins)]
    for raw, outcome in zip(probabilities, outcomes):
        p = float(raw)
        if not math.isfinite(p) or not 0 <= p <= 1 or outcome not in (0, 1):
            raise ValueError("invalid probability or binary outcome")
        buckets[min(bins - 1, int(p * bins))].append((p, outcome))
    return [
        {"bin": index, "count": len(bucket),
         "mean_probability": sum(p for p, _ in bucket) / len(bucket),
         "observed_rate": sum(y for _, y in bucket) / len(bucket)}
        for index, bucket in enumerate(buckets) if bucket
    ]


def ranking_metrics(relevance_by_query, ranked_by_query, *, k=10):
    """Macro-averaged Precision@k, Recall@k, MRR, MAP@k and NDCG@k.

    Relevance values are non-negative numeric grades; any grade above zero is
    relevant for precision/recall/AP. Queries without relevant items are omitted
    from recall, AP and NDCG denominators, but remain in the MRR denominator.
    """
    if isinstance(k, bool) or not isinstance(k, int) or k <= 0:
        raise ValueError("k must be a positive integer")
    if set(relevance_by_query) != set(ranked_by_query):
        raise ValueError("query IDs must match in relevance and rankings")
    if not relevance_by_query:
        raise ValueError("at least one query is required")
    precisions, recalls, reciprocal_ranks, average_precisions, ndcgs = [], [], [], [], []
    for query_id in sorted(relevance_by_query):
        grades = relevance_by_query[query_id]
        ranking = list(dict.fromkeys(ranked_by_query[query_id]))[:k]
        if any(not math.isfinite(float(v)) or float(v) < 0 for v in grades.values()):
            raise ValueError("relevance grades must be finite and non-negative")
        relevant = {doc_id for doc_id, grade in grades.items() if float(grade) > 0}
        hits = [doc_id for doc_id in ranking if doc_id in relevant]
        precisions.append(len(hits) / k)
        first_hit = next((i for i, doc in enumerate(ranking, 1) if doc in relevant), None)
        reciprocal_ranks.append(1.0 / first_hit if first_hit else 0.0)
        if relevant:
            recalls.append(len(hits) / len(relevant))
            hit_count, precision_sum = 0, 0.0
            for rank, doc_id in enumerate(ranking, 1):
                if doc_id in relevant:
                    hit_count += 1
                    precision_sum += hit_count / rank
            average_precisions.append(precision_sum / min(len(relevant), k))
            dcg = sum((2 ** float(grades.get(doc, 0)) - 1) / math.log2(rank + 1)
                      for rank, doc in enumerate(ranking, 1))
            ideal = sorted((float(v) for v in grades.values()), reverse=True)[:k]
            idcg = sum((2 ** grade - 1) / math.log2(rank + 1)
                       for rank, grade in enumerate(ideal, 1))
            ndcgs.append(dcg / idcg if idcg else 0.0)
    return {
        "queries": len(relevance_by_query),
        "precision_at_k": sum(precisions) / len(precisions),
        "recall_at_k": sum(recalls) / len(recalls) if recalls else 0.0,
        "mrr": sum(reciprocal_ranks) / len(reciprocal_ranks),
        "map_at_k": sum(average_precisions) / len(average_precisions) if average_precisions else 0.0,
        "ndcg_at_k": sum(ndcgs) / len(ndcgs) if ndcgs else 0.0,
        "queries_with_relevant_items": len(recalls),
    }
