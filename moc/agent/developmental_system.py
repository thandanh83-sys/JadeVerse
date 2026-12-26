"""Bounded developmental memory and governance for Mộc; not a consciousness model."""
from __future__ import annotations
import hashlib, json, re, sqlite3
from datetime import datetime, timezone
from typing import Any, Mapping, Sequence

GENESIS = "MOC-DEVELOPMENTAL-GENESIS"
DEFAULT = {
    "version": "moc.personality.v2",
    "identity_id": "moc.single-childlike.v2",
    "self_reference": "Mộc",
    "user_reference": "Bạn",
    "persona_count": 1,
    "core_traits": ["hồn nhiên", "tò mò", "ham học", "chân thành", "tinh nghịch nhẹ", "có trách nhiệm"],
    "development_loop": ["perceive", "understand", "recall", "question", "plan", "retrieve", "verify", "express", "reflect"],
    "voice": "natural",
    "detail": "balanced",
    "directness": "high",
    "caution": "high",
    "warmth": "moderate"
}
IMMUTABLE_IDENTITY_FIELDS = ("identity_id", "self_reference", "user_reference", "persona_count", "core_traits", "development_loop")
ALLOWED = {"voice":{"natural","formal"},"detail":{"concise","balanced","detailed"},"directness":{"moderate","high"},"caution":{"moderate","high"},"warmth":{"low","moderate"}}
REF = re.compile(r"^[A-Za-z0-9_.:/#-]{1,160}$")
def _j(x): return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":"))
def _h(x): return hashlib.sha256(x.encode("utf-8")).hexdigest()
def _now(): return datetime.now(timezone.utc).isoformat(timespec="microseconds").replace("+00:00","Z")

class DevelopmentalSystem:
    """Operational autobiography, explicit style preferences, research plans and gated proposals."""
    def __init__(self, db: sqlite3.Connection):
        self.db=db
        if self.db.row_factory is None: self.db.row_factory=sqlite3.Row
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS moc_life_events(event_id INTEGER PRIMARY KEY AUTOINCREMENT,event_type TEXT NOT NULL,payload_json TEXT NOT NULL,previous_hash TEXT NOT NULL,event_hash TEXT NOT NULL UNIQUE,created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS moc_personality_profile(profile_id INTEGER PRIMARY KEY CHECK(profile_id=1),profile_json TEXT NOT NULL,updated_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS moc_learning_proposals(proposal_id INTEGER PRIMARY KEY AUTOINCREMENT,proposal_json TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected')),reviewer_label TEXT NOT NULL DEFAULT '',review_note_sha256 TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,reviewed_at TEXT NOT NULL DEFAULT '');
        CREATE TRIGGER IF NOT EXISTS moc_life_events_no_update BEFORE UPDATE ON moc_life_events BEGIN SELECT RAISE(ABORT,'MOC_LIFE_EVENTS_APPEND_ONLY'); END;
        CREATE TRIGGER IF NOT EXISTS moc_life_events_no_delete BEFORE DELETE ON moc_life_events BEGIN SELECT RAISE(ABORT,'MOC_LIFE_EVENTS_APPEND_ONLY'); END;
        CREATE TRIGGER IF NOT EXISTS moc_learning_proposals_no_delete BEFORE DELETE ON moc_learning_proposals BEGIN SELECT RAISE(ABORT,'MOC_LEARNING_PROPOSALS_APPEND_ONLY'); END;
        """)
        if not self.db.execute("SELECT 1 FROM moc_personality_profile WHERE profile_id=1").fetchone():
            self.db.execute("INSERT INTO moc_personality_profile VALUES(1,?,?)",(_j(DEFAULT),_now()))
        self.db.commit()
    def _event(self, kind: str, payload: Mapping[str,Any]):
        prev=self.db.execute("SELECT event_hash FROM moc_life_events ORDER BY event_id DESC LIMIT 1").fetchone()
        p=str(prev[0]) if prev else GENESIS; body=_j(dict(payload)); stamp=_now()
        digest=_h(_j({"event_type":kind,"payload_json":body,"previous_hash":p,"created_at":stamp}))
        cur=self.db.execute("INSERT INTO moc_life_events(event_type,payload_json,previous_hash,event_hash,created_at) VALUES(?,?,?,?,?)",(kind,body,p,digest,stamp))
        return int(cur.lastrowid)
    def record_turn(self, query: str, intent: str, decision: str, evidence_ids: Sequence[str], turn_id: int|None=None):
        ids=[x for x in evidence_ids if isinstance(x,str) and REF.fullmatch(x)][:8]
        eid=self._event("turn_metadata",{"turn_id":turn_id if isinstance(turn_id,int) else None,"query_sha256":_h(str(query or "")),"intent":str(intent)[:40],"decision":str(decision)[:80],"evidence_record_ids":ids,"raw_dialogue_stored":False,"literary_evidence":False})
        self.db.commit()
        return {"event_id":eid,"raw_dialogue_stored":False,"literary_evidence":False}
    def personality(self):
        row=self.db.execute("SELECT profile_json FROM moc_personality_profile WHERE profile_id=1").fetchone()
        try: p=json.loads(row[0])
        except (TypeError,ValueError): p=dict(DEFAULT)
        merged = {**DEFAULT, **p}
        # Old profile data may retain style preferences, never a second identity.
        for key in IMMUTABLE_IDENTITY_FIELDS:
            merged[key] = DEFAULT[key]
        if merged.get("voice") not in ALLOWED["voice"]:
            merged["voice"] = DEFAULT["voice"]
        merged["version"] = DEFAULT["version"]
        return {**merged, "adaptation_mode": "task_focus_only", "automatic_personality_drift": False}
    def set_personality(self, changes: Mapping[str,str], *, reviewer: str):
        if not isinstance(changes,Mapping) or not changes or len(changes)>5: raise ValueError("MOC_PERSONALITY_CHANGES_REQUIRED")
        who=str(reviewer or "").strip()
        if not 2<=len(who)<=80: raise ValueError("MOC_PERSONALITY_REVIEWER_REQUIRED")
        p={k:self.personality()[k] for k in DEFAULT if k!="version"}
        for k,v in changes.items():
            if k not in ALLOWED or v not in ALLOWED[k]: raise ValueError("MOC_PERSONALITY_VALUE_INVALID")
            p[k]=v
        p["version"]=DEFAULT["version"]
        self.db.execute("UPDATE moc_personality_profile SET profile_json=?,updated_at=? WHERE profile_id=1",(_j(p),_now()))
        self._event("personality_changed",{"reviewer_label":who,"fields":sorted(changes),"profile_sha256":_h(_j(p))})
        self.db.commit(); return self.personality()
    def research_plan(self, curiosity: Mapping[str,Any]|None, evidence_ids: Sequence[str]=()):
        c=curiosity if isinstance(curiosity,Mapping) else {}
        gaps=[str(x) for x in c.get("knowledge_gaps",[]) if isinstance(x,str)][:5]
        questions=[str(x) for x in c.get("research_questions",[]) if isinstance(x,str)][:5]
        tasks=[{"task_id":f"research-{i+1}","gap":g,"question":questions[i] if i<len(questions) else "Cần thu thập bằng chứng phù hợp.","status":"proposed","requires_human_source_review":True,"source_policy":"local_corpus_or_explicitly_supplied_sources"} for i,g in enumerate(gaps)]
        ids=[x for x in evidence_ids if isinstance(x,str) and REF.fullmatch(x)][:8]
        return {"version":"moc.research-plan.v1","status":"proposed" if tasks else "no_gap_detected","tasks":tasks,"evidence_record_ids_for_context_only":ids,"autonomous_web_search":False,"source_mutation":False,"graph_auto_verification":False,"store_v1_2_mutation":False}
    def propose_learning(self,title: str,observation: str,tests: Sequence[str],rollback: str):
        title=str(title or "").strip(); observation=str(observation or "").strip(); rollback=str(rollback or "").strip()
        refs=[str(x).strip() for x in tests if isinstance(x,str)]
        if not 3<=len(title)<=120 or not 8<=len(observation)<=500: raise ValueError("MOC_LEARNING_PROPOSAL_INVALID")
        if not refs or len(refs)>8 or any(not REF.fullmatch(x) for x in refs): raise ValueError("MOC_LEARNING_TEST_REFERENCES_REQUIRED")
        if not 8<=len(rollback)<=300: raise ValueError("MOC_LEARNING_ROLLBACK_REQUIRED")
        p={"title":title,"observation":observation,"test_references":list(dict.fromkeys(refs)),"rollback":rollback,"adoption_requires_human_review":True,"may_change_source_text":False,"may_change_graph_verification":False,"may_change_store_v1_2":False,"may_train_weights":False}
        cur=self.db.execute("INSERT INTO moc_learning_proposals(proposal_json,status,created_at) VALUES(?,'pending',?)",(_j(p),_now()))
        pid=int(cur.lastrowid); self._event("learning_proposal_created",{"proposal_id":pid,"proposal_sha256":_h(_j(p))}); self.db.commit()
        return {"proposal_id":pid,"status":"pending",**p}
    def review_learning(self,proposal_id: int,decision: str,*,reviewer: str,note: str):
        if decision not in {"approve","reject"}: raise ValueError("MOC_LEARNING_DECISION_INVALID")
        who=str(reviewer or "").strip(); memo=str(note or "").strip()
        if not 2<=len(who)<=80 or not 8<=len(memo)<=500: raise ValueError("MOC_LEARNING_REVIEW_REQUIRED")
        row=self.db.execute("SELECT status FROM moc_learning_proposals WHERE proposal_id=?",(int(proposal_id),)).fetchone()
        if row is None: raise ValueError("MOC_LEARNING_PROPOSAL_NOT_FOUND")
        if row["status"]!="pending": raise ValueError("MOC_LEARNING_PROPOSAL_ALREADY_REVIEWED")
        status="approved" if decision=="approve" else "rejected"; digest=_h(memo)
        self.db.execute("UPDATE moc_learning_proposals SET status=?,reviewer_label=?,review_note_sha256=?,reviewed_at=? WHERE proposal_id=? AND status='pending'",(status,who,digest,_now(),int(proposal_id)))
        self._event("learning_proposal_reviewed",{"proposal_id":int(proposal_id),"decision":status,"reviewer_label":who,"note_sha256":digest}); self.db.commit()
        return {"proposal_id":int(proposal_id),"status":status,"reviewer_identity_authenticated":False,"approval_executes_no_code":True}
    def learning_proposals(self):
        rows=self.db.execute("SELECT proposal_id,proposal_json,status,reviewer_label,created_at,reviewed_at FROM moc_learning_proposals ORDER BY proposal_id DESC LIMIT 50").fetchall()
        out=[]
        for r in rows:
            try: p=json.loads(r["proposal_json"])
            except (TypeError,ValueError): p={}
            out.append({"proposal_id":r["proposal_id"],"status":r["status"],"reviewer_label":r["reviewer_label"],"created_at":r["created_at"],"reviewed_at":r["reviewed_at"],"proposal":p})
        return out
    def record_cognitive_cycle(self, signature: Mapping[str,Any], decision: str, cycles_completed: int):
        """Persist bounded experience features without storing dialogue or claims."""
        if not isinstance(signature, Mapping):
            raise ValueError("MOC_COGNITIVE_SIGNATURE_REQUIRED")
        intent = str(signature.get("intent_pattern") or "")[:32]
        evidence_state = str(signature.get("evidence_state") or "unknown")[:32]
        entity_types = [str(x)[:32] for x in signature.get("entity_types", [])
                        if isinstance(x, str)][:6]
        error_codes = [str(x)[:80] for x in signature.get("prediction_error_codes", [])
                       if isinstance(x, str)][:8]
        facet_count = signature.get("requested_facet_count", 0)
        if not isinstance(facet_count, int) or not 0 <= facet_count <= 32:
            facet_count = 0
        cycles = max(0, min(int(cycles_completed), 3))
        payload = {
            "intent_pattern": intent,
            "evidence_state": evidence_state,
            "entity_types": entity_types,
            "requested_facet_count": facet_count,
            "prediction_error_codes": error_codes,
            "decision": str(decision or "unknown")[:64],
            "cycles_completed": cycles,
            "raw_dialogue_stored": False,
            "answer_text_stored": False,
            "literary_evidence": False,
            "automatic_learning": False,
        }
        event_id = self._event("cognitive_cycle", payload)
        self.db.commit()
        return {"event_id": event_id, "stored_features_only": True,
                "raw_dialogue_stored": False, "automatic_learning": False}

    def audit(self):
        rows=self.db.execute("SELECT * FROM moc_life_events ORDER BY event_id").fetchall(); prev=GENESIS; errors=[]
        for r in rows:
            expected=_h(_j({"event_type":r["event_type"],"payload_json":r["payload_json"],"previous_hash":r["previous_hash"],"created_at":r["created_at"]}))
            if r["previous_hash"]!=prev or r["event_hash"]!=expected: errors.append(r["event_id"])
            prev=r["event_hash"]
        pending=self.db.execute("SELECT COUNT(*) FROM moc_learning_proposals WHERE status='pending'").fetchone()[0]
        cognitive_rows=self.db.execute("SELECT payload_json FROM moc_life_events WHERE event_type='cognitive_cycle' ORDER BY event_id DESC LIMIT 500").fetchall()
        decision_counts={}; error_counts={}
        for item in cognitive_rows:
            try: payload=json.loads(item["payload_json"])
            except (TypeError,ValueError): payload={}
            decision=str(payload.get("decision") or "unknown")
            decision_counts[decision]=decision_counts.get(decision,0)+1
            for code in payload.get("prediction_error_codes",[]) if isinstance(payload.get("prediction_error_codes"),list) else []:
                if isinstance(code,str): error_counts[code]=error_counts.get(code,0)+1
        return {"version":"moc.developmental-system.v1","autobiographical_events":len(rows),"integrity":"valid" if not errors else "tampered","integrity_error_event_ids":errors,"pending_learning_proposals":pending,"personality":self.personality(),"cognitive_experience":{"recorded_cycles":len(cognitive_rows),"decision_counts":decision_counts,"prediction_error_counts":error_counts,"raw_dialogue_stored":False,"automatic_rule_learning":False},"privacy":{"raw_queries_stored":False,"answer_text_stored":False,"conversation_is_literary_evidence":False},"governance":{"human_review_required_for_adoption":True,"reviewer_identity_authenticated":False,"automatic_code_or_corpus_changes":False}}
