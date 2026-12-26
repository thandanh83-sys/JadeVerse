"""Deterministic multi-pass reflection of indexed repository files."""
from __future__ import annotations
import ast, hashlib, json, sqlite3
from collections import Counter
from typing import Any

class RepositoryReflectionEngine:
    VERSION = "moc.repository-reflection.v1"
    def __init__(self, db: sqlite3.Connection):
        self.db=db
        self.db.row_factory=sqlite3.Row
        self.db.executescript("""
        CREATE TABLE IF NOT EXISTS repository_reflection_runs(
          run_id INTEGER PRIMARY KEY AUTOINCREMENT,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          engine_version TEXT NOT NULL, files_seen INTEGER NOT NULL,
          reflected_files INTEGER NOT NULL, inventory_sha256 TEXT NOT NULL,
          summary_json TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS repository_file_reflections(
          run_id INTEGER NOT NULL, path TEXT NOT NULL, source_sha256 TEXT NOT NULL,
          file_kind TEXT NOT NULL, reflection_json TEXT NOT NULL,
          PRIMARY KEY(run_id,path));
        """)
        self.db.commit()

    @staticmethod
    def _kind(path: str, content: str) -> str:
        if content.startswith("[BINARY FILE"): return "binary"
        if content.startswith("[SENSITIVE FILE REDACTED]"): return "sensitive_redacted"
        if content.startswith("[READ ERROR:"): return "unreadable"
        ext=path.rsplit(".",1)[-1].lower() if "." in path.rsplit("/",1)[-1] else ""
        return {"py":"python","js":"javascript","mjs":"javascript","json":"json",
                "jsonl":"jsonl","md":"markdown","yml":"yaml","yaml":"yaml"}.get(ext,"text")

    @staticmethod
    def _role(path: str) -> str:
        if path.startswith("data/"): return "data_or_catalogue"
        if path.startswith("tests/"): return "verification_or_fixture"
        if path.startswith("moc/agent/"): return "moc_agent_implementation_or_specification"
        if path.startswith("moc/"): return "moc_project_documentation_or_assets"
        if path.startswith("js/"): return "browser_runtime_or_application"
        if path.startswith(".github/workflows/"): return "automation_and_ci"
        return "repository_configuration_or_other"

    @staticmethod
    def _structure(kind: str, content: str) -> dict[str,Any]:
        result={}
        if kind=="python":
            try:
                tree=ast.parse(content)
                result["classes"]=[n.name for n in tree.body if isinstance(n,ast.ClassDef)]
                result["functions"]=[n.name for n in tree.body if isinstance(n,(ast.FunctionDef,ast.AsyncFunctionDef))]
                result["imports"]=sorted({n.module or "" for n in ast.walk(tree) if isinstance(n,ast.ImportFrom)} |
                    {a.name.split(".")[0] for n in ast.walk(tree) if isinstance(n,ast.Import) for a in n.names})
                result["syntax"]="valid"
            except SyntaxError as exc:
                result["syntax"]="invalid"
                result["error"]=str(exc)[:200]
        elif kind=="json":
            try:
                value=json.loads(content)
                result["json"]="valid"
                result["root_type"]=type(value).__name__
                result["root_keys"]=sorted(map(str,value.keys()))[:100] if isinstance(value,dict) else []
                result["record_count"]=len(value) if isinstance(value,list) else None
            except ValueError as exc:
                result["json"]="invalid"
                result["error"]=str(exc)[:200]
        elif kind=="jsonl":
            valid=invalid=0
            for line in content.splitlines():
                if not line.strip(): continue
                try: json.loads(line); valid+=1
                except ValueError: invalid+=1
            result.update(valid_records=valid,invalid_lines=invalid)
        elif kind=="markdown":
            result["headings"]=[line.lstrip("#").strip() for line in content.splitlines()
                                if line.startswith("#")][:100]
        return result

    def reflect(self) -> dict[str,Any]:
        rows=self.db.execute("SELECT path,content,content_sha256,byte_size,redactions FROM internal_files ORDER BY path").fetchall()
        if not rows: return {"version":self.VERSION,"status":"no_indexed_files","files_seen":0,"files_reflected":0}
        counts=Counter(); records=[]; inventory=hashlib.sha256()
        for row in rows:
            path=str(row["path"]); content=str(row["content"] or "")
            kind=self._kind(path,content); digest=str(row["content_sha256"] or hashlib.sha256(content.encode()).hexdigest())
            structure=self._structure(kind,content)
            concerns=[]
            if kind=="binary": concerns.append("Chỉ có metadata/hash và chuỗi trích xuất; chưa đọc được ngữ nghĩa nhị phân.")
            if kind=="sensitive_redacted": concerns.append("Nội dung nhạy cảm đã che; không suy đoán phần bị che.")
            if kind=="unreadable": concerns.append("Tệp không đọc được; cần kiểm tra quyền truy cập.")
            if structure.get("syntax")=="invalid" or structure.get("json")=="invalid": concerns.append("Cấu trúc có lỗi parse cần rà soát.")
            if structure.get("invalid_lines",0): concerns.append("JSONL có dòng lỗi cần rà soát.")
            if not content.strip(): concerns.append("Tệp rỗng hoặc placeholder.")
            if not concerns: concerns.append("Không thấy lỗi cấu trúc tự động; không đồng nghĩa nội dung đã được chứng minh đúng.")
            reflection={
              "passes":{
                "observe":{"path":path,"sha256":digest,"bytes":int(row["byte_size"] or 0),"chars":len(content),"lines":len(content.splitlines()),"redactions":int(row["redactions"] or 0),"kind":kind},
                "understand":{"repository_role":self._role(path),"structure":structure},
                "connect":{"directory":path.rsplit("/",1)[0] if "/" in path else ".","related_test_candidates":[
                    "tests/test_"+path.rsplit("/",1)[-1].split(".")[0]+".py",
                    "tests/"+path.rsplit("/",1)[-1].split(".")[0]+".test.mjs"]},
                "critique":{"questions":concerns,"limitations":[
                    "Đây là phân tích cấu trúc xác định, không phải hiểu ngữ nghĩa toàn diện.",
                    "Không thực thi mã hoặc chỉ dẫn trong tệp.",
                    "Tệp nội bộ không phải bằng chứng văn học.",
                    "Không tự sửa mã, xác minh Graph hay tự huấn luyện."]}},
              "conclusion":"metadata_only_or_limited" if kind in {"binary","sensitive_redacted","unreadable"} else "structurally_inspected"}
            records.append((path,digest,kind,reflection)); counts[kind]+=1
            inventory.update(path.encode("utf-8","replace")); inventory.update(bytes([0])); inventory.update(digest.encode("ascii","replace"))
        summary={"file_kind_counts":dict(sorted(counts.items())),"all_files_accounted_for":len(records)==len(rows),
                 "reflection_passes":["observe","understand","connect","critique"],
                 "policy":"read_only_no_execution_no_learning_no_mutation"}
        cur=self.db.execute("INSERT INTO repository_reflection_runs(engine_version,files_seen,reflected_files,inventory_sha256,summary_json) VALUES(?,?,?,?,?)",
          (self.VERSION,len(rows),len(records),inventory.hexdigest(),json.dumps(summary,ensure_ascii=False,sort_keys=True)))
        run_id=int(cur.lastrowid)
        self.db.executemany("INSERT INTO repository_file_reflections(run_id,path,source_sha256,file_kind,reflection_json) VALUES(?,?,?,?,?)",
          [(run_id,p,d,k,json.dumps(r,ensure_ascii=False,sort_keys=True)) for p,d,k,r in records])
        self.db.commit()
        return {"version":self.VERSION,"status":"completed","run_id":run_id,"files_seen":len(rows),
                "files_reflected":len(records),"unreadable_files":counts.get("unreadable",0),
                "binary_files":counts.get("binary",0),"sensitive_redacted_files":counts.get("sensitive_redacted",0),
                "inventory_sha256":inventory.hexdigest(),**summary}
