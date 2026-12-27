"""Structural evidence validation for Mộc; semantic entailment is deliberately out of scope."""
from __future__ import annotations
import json, re, unicodedata
from collections import defaultdict
from typing import Any, Mapping

def _raw(record):
    try:
        value=record.get("raw_json")
        parsed=json.loads(value) if isinstance(value,str) else dict(value or {})
        return parsed if isinstance(parsed,dict) else {}
    except (TypeError,ValueError,json.JSONDecodeError): return {}

def _norm(value):
    text=unicodedata.normalize("NFD",str(value or "").casefold().replace("đ","d"))
    text="".join(c for c in text if unicodedata.category(c)!="Mn")
    return re.sub(r"[^a-z0-9]+"," ",text).strip()

def _identity(record):
    raw=_raw(record); path=str(raw.get("_moc_source_path") or "").strip().replace("\\","/")
    sid=str(raw.get("_moc_source_id") or "").strip()
    repo=str(raw.get("_moc_repo_path") or "").strip().replace("\\","/")
    rid=str(record.get("id") or "")
    if not path or not sid: status="missing_provenance"
    else:
        id_ok=rid==f"{path}#{sid}" or (raw.get("_moc_identity_mode")=="source_id_with_path" and rid==sid)
        status="verified" if id_ok and repo==f"data/{path}" else "mismatch"
    return {"raw":raw,"source_id":sid or None,"source_path":path or None,
            "repository_path":repo or None,"identity_status":status}

def _rights_present(raw, record=None):
    return any(str(raw.get(k) or "").strip() for k in ("rightsStatus","rights_status","rightsNote","rights_note","license")) or any(
        str((record or {}).get(k) or "").strip() for k in ("rights_status","rights_note","license")
    )

def audit_evidence_contract_v2(contract: Mapping[str,Any], records: list[Mapping[str,Any]]) -> dict[str,Any]:
    errors=[]; warnings=[]
    if not isinstance(contract,Mapping) or contract.get("version")!="moc.evidence.v2":
        errors.append({"code":"unsupported_contract","message":"Expected moc.evidence.v2."}); contract={}
    by_id={str(r.get("id") or ""):r for r in records}
    items=contract.get("items",[]) if isinstance(contract,Mapping) else []
    items=items if isinstance(items,list) else []
    selected=contract.get("selected_ids",[]) if isinstance(contract,Mapping) else []
    selected=selected if isinstance(selected,list) else []
    ids=[str(x.get("canonical_id") or x.get("id") or "") for x in items if isinstance(x,Mapping)]
    if [str(x) for x in selected]!=ids:
        errors.append({"code":"selected_ids_mismatch","message":"selected_ids must match item canonical IDs."})
    for item in items:
        if not isinstance(item,Mapping):
            errors.append({"code":"invalid_item","message":"Evidence item must be an object."}); continue
        rid=str(item.get("canonical_id") or item.get("id") or "")
        record=by_id.get(rid)
        if record is None:
            errors.append({"code":"record_not_selected","message":f"No source record for {rid}."}); continue
        ident=_identity(record); raw=ident["raw"]; body=str(record.get("body") or "")
        if item.get("identity_status")=="verified" and ident["identity_status"]!="verified":
            errors.append({"code":"identity_overclaim","message":f"Identity is not verified for {rid}."})
        for field in ("source_id","source_path","repository_path"):
            if item.get(field) not in (None,"",ident[field]):
                errors.append({"code":"source_reference_mismatch","message":f"{field} differs for {rid}."})
        if item.get("evidence_lane") not in (None,"literary_evidence"):
            errors.append({"code":"wrong_evidence_lane","message":f"Invalid lane for {rid}."})
        ref=str(raw.get("contentReferenceStatus") or raw.get("content_reference_status") or "unknown").strip().lower()
        declared_ref = item.get("content_reference_status")
        if declared_ref not in (None, "", ref):
            errors.append({"code":"content_reference_mismatch","message":f"Content reference status differs for {rid}."})
        if item.get("content_available") is True and not body.strip():
            errors.append({"code":"content_availability_overclaim","message":f"Content is marked available but the source body is empty for {rid}."})
        if item.get("content_verified") is True and not (bool(body.strip()) and ident["identity_status"]=="verified" and ref=="verified"):
            errors.append({"code":"content_verification_overclaim","message":f"Content verification conditions fail for {rid}."})
        raw_rights = str(raw.get("rightsStatus") or raw.get("rights_status") or "").strip().lower()
        if raw_rights:
            if item.get("rights_status") not in (None, raw_rights):
                errors.append({"code":"rights_status_mismatch","message":f"Declared rights status differs for {rid}."})
        elif _rights_present(raw, record):
            if item.get("rights_status") not in (None, "declared", "unknown"):
                errors.append({"code":"rights_status_mismatch","message":f"Rights status does not match the source declaration for {rid}."})
        elif item.get("rights_status") not in (None,"unknown"):
            errors.append({"code":"rights_inference","message":f"Rights status inferred without source metadata for {rid}."})
        if ident["identity_status"]=="missing_provenance":
            warnings.append({"code":"missing_provenance","message":f"Cannot verify source identity for {rid}."})
    return {"version":"moc.evidence-validation.v1","status":"invalid" if errors else ("degraded" if warnings else "valid"),
            "valid":not errors,"errors":errors,"warnings":warnings,"checked_items":len(items),
            "semantic_entailment":"not_proven"}

_ALLOWED_FIELDS={"id","title","author","poem_number","text_status","collection_title","record_kind",
                 "body_presence_or_absence","body.term_occurrence","collectionId","field_absence"}
_ALLOWED_TRANSFORMS={None,"record_content_presence_or_body_measure","all_listed_terms_observed_in_source_body",
                     "collection_link_metadata","explicit_missing_metadata"}

def audit_claim_evidence_contract(contract: Mapping[str,Any], records: list[Mapping[str,Any]]) -> dict[str,Any]:
    errors=[]
    if not isinstance(contract,Mapping) or contract.get("version")!="moc.claim-evidence.v1":
        errors.append({"code":"unsupported_claim_contract","message":"Expected moc.claim-evidence.v1."}); contract={}
    by_id={str(r.get("id") or ""):r for r in records}
    claims=contract.get("claims",[]) if isinstance(contract,Mapping) else []
    claims=claims if isinstance(claims,list) else []
    status_counts={"supported":0,"derived":0,"non_factual":0,"unmapped":0}
    for claim in claims:
        if not isinstance(claim,Mapping):
            errors.append({"code":"invalid_claim","message":"Claim must be an object."}); continue
        status=claim.get("status")
        if status in status_counts:
            status_counts[status]+=1
        supports=claim.get("supports",[])
        supports=supports if isinstance(supports,list) else []
        if status not in {"supported","derived","non_factual","unmapped"}:
            errors.append({"code":"invalid_claim_status","message":"Unknown claim status."})
        if status in {"supported","derived"} and not supports:
            errors.append({"code":"unsupported_claim_upgrade","message":f"{claim.get('claim_id')} has no source support."})
        if status in {"non_factual","unmapped"} and supports:
            errors.append({"code":"unexpected_claim_support","message":f"{claim.get('claim_id')} has unexpected support."})
        if status=="supported" and not any(isinstance(s,Mapping) and s.get("support_kind")=="exact_source" for s in supports):
            errors.append({"code":"supported_without_exact_source","message":f"{claim.get('claim_id')} has no exact support."})
        for support in supports:
            if not isinstance(support,Mapping):
                errors.append({"code":"invalid_support","message":"Support must be an object."}); continue
            rid=str(support.get("record_id") or ""); record=by_id.get(rid)
            if record is None:
                errors.append({"code":"support_record_missing","message":f"Support record {rid} is not selected."}); continue
            ident=_identity(record)
            if support.get("source_path") not in (None,ident["source_path"]):
                errors.append({"code":"support_path_mismatch","message":f"Source path differs for {rid}."})
            fields=support.get("fields",[])
            if not isinstance(fields,list) or any(f not in _ALLOWED_FIELDS for f in fields):
                errors.append({"code":"unknown_source_field","message":f"Unknown source field for {rid}."})
            kind=support.get("support_kind")
            if kind=="exact_source":
                span=support.get("body_span")
                if span is not None:
                    body=str(record.get("body") or "")
                    if not isinstance(span, Mapping):
                        errors.append({"code":"invalid_body_span","message":f"Body span must be an object for {rid}."})
                    else:
                        start,end,value=span.get("start_char"),span.get("end_char"),span.get("text")
                        invalid_index = (
                            isinstance(start, bool) or isinstance(end, bool)
                            or not isinstance(start, int) or not isinstance(end, int)
                        )
                        if invalid_index or not isinstance(value,str) or start<0 or end<start or end>len(body) or body[start:end]!=value:
                            errors.append({"code":"invalid_body_span","message":f"Body span does not match {rid}."})
                elif not fields:
                    errors.append({"code":"empty_exact_support","message":f"Exact support has no pointer for {rid}."})
            elif kind=="derived_from_record":
                if support.get("transformation") not in _ALLOWED_TRANSFORMS or not fields:
                    errors.append({"code":"invalid_derived_support","message":f"Invalid deterministic derivation for {rid}."})
            else: errors.append({"code":"invalid_support_kind","message":"Unknown support kind."})
    factual_count=status_counts["supported"]+status_counts["derived"]+status_counts["unmapped"]
    mapped_count=status_counts["supported"]+status_counts["derived"]
    coverage=round(mapped_count/factual_count,6) if factual_count else None
    return {
        "version":"moc.claim-validation.v1","status":"invalid" if errors else "valid","valid":not errors,
        "errors":errors,"checked_claims":len(claims),"claim_status_counts":status_counts,
        "supported_claim_count":status_counts["supported"],"derived_claim_count":status_counts["derived"],
        "non_factual_claim_count":status_counts["non_factual"],"unmapped_claim_count":status_counts["unmapped"],
        "factual_claim_count":factual_count,"mapped_factual_claim_count":mapped_count,
        "claim_support_coverage":coverage,"semantic_entailment":"not_proven",
    }

def detect_source_conflicts(records: list[Mapping[str,Any]]) -> dict[str,Any]:
    groups=defaultdict(list)
    for record in records:
        ident=_identity(record); raw=ident["raw"]
        # Only explicit stable work identity may associate distinct source records.
        # Otherwise report this source record alone; never label its ID as a work ID.
        work_id=str(raw.get("workId") or raw.get("work_id") or raw.get("canonicalWorkId") or raw.get("canonical_work_id") or "").strip()
        if work_id:
            group_key=("explicit_work_id",work_id)
        else:
            group_key=("source_record_only",str(record.get("id") or ident["source_path"] or "unknown"))
        groups[group_key].append((record,ident))
    conflicts=[]
    def status_value(raw: Mapping[str,Any], *keys: str) -> str:
        values=[str(raw.get(key) or "").strip() for key in keys]
        return " | ".join(value for value in values if value)
    for (grouping_basis,group_value),rows in sorted(groups.items()):
        authors={}; disputed=[]; reference_issues=[]; verification_issues=[]; sources=[]
        for record,ident in rows:
            author=str(record.get("author") or "").strip()
            if author: authors.setdefault(_norm(author),author)
            raw=ident["raw"]
            authorship_status=status_value(
                raw, "authorshipStatus", "authorship_status",
                "attributionStatus", "attribution_status", "_moc_authorship_status",
            )
            reference_status=status_value(raw, "referenceStatus", "reference_status")
            verification_status=status_value(raw, "verificationStatus", "verification_status")
            sources.append({
                "record_id":record.get("id"),
                "source_path":ident["source_path"],
                "author":author or None,
                "authorship_status":authorship_status or None,
                "reference_status":reference_status or None,
                "verification_status":verification_status or None,
            })
            authorship_state=authorship_status.casefold()
            reference_state=reference_status.casefold()
            verification_state=verification_status.casefold()
            if any(x in authorship_state for x in ("disputed","conflict","uncertain")):
                disputed.append({
                    "record_id":record.get("id"),
                    "source_path":ident["source_path"],
                    "authorship_status":authorship_status,
                    "reference_status":reference_status or None,
                    "verification_status":verification_status or None,
                })
            if any(x in reference_state for x in ("disputed","conflict","uncertain")):
                reference_issues.append({"record_id":record.get("id"),"source_path":ident["source_path"],
                                         "reference_status":reference_status})
            if any(x in verification_state for x in ("disputed","conflict","uncertain")):
                verification_issues.append({"record_id":record.get("id"),"source_path":ident["source_path"],
                                             "verification_status":verification_status})
        identity = {
            "work_id": group_value if grouping_basis == "explicit_work_id" else None,
            "record_id": group_value if grouping_basis == "source_record_only" else None,
            "grouping_basis": grouping_basis,
        }
        if grouping_basis == "explicit_work_id" and len(authors)>1:
            conflicts.append({"kind":"author_field_disagreement",**identity,"values":sorted(authors.values(),key=str.casefold),
                              "sources":sources,"resolution":"unresolved_requires_review"})
        for item in disputed:
            conflicts.append({"kind":"disputed_attribution_marker",**identity,"sources":[item],
                              "resolution":"unresolved_requires_review"})
        for item in reference_issues:
            conflicts.append({"kind":"disputed_reference_marker",**identity,"sources":[item],
                              "resolution":"unresolved_requires_review"})
        for item in verification_issues:
            conflicts.append({"kind":"disputed_verification_marker",**identity,"sources":[item],
                              "resolution":"unresolved_requires_review"})
    return {"version":"moc.source-conflicts.v1","status":"review_required" if conflicts else "no_conflict_detected",
            "conflicts":conflicts,"checked_records":len(records),"scope":"retrieved_evidence_records_only",
            "policy":"detect_only_never_select_a_winner"}
