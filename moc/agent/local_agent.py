"""A standalone, deterministic, model-free Mộc agent.

Standard-library only: local SQLite memory, bounded lexical retrieval,
rule-based planning, and one-shot evidence-based text composition.
No model weights, GPU, external API, or remote inference.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import unicodedata
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import Any


def normalize(text: str) -> str:
    value = str(text or "").lower().replace("đ", "d")
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", value)).strip()


def tokens(text: str) -> list[str]:
    ignored = {"va", "la", "cua", "cho", "trong", "mot", "nhung", "cac",
               "toi", "ban", "gi", "nao", "hay", "ve", "voi", "tu"}
    return [t for t in normalize(text).split() if len(t) > 1 and t not in ignored]


@dataclass
class AgentResult:
    answer: str
    intent: str
    evidence_ids: list[str]
    source_urls: list[str]
    confidence: float
    turn_id: int | None = None
    mode: str = "native-rule-agent"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class LocalStore:
    def __init__(self, db_path: str | Path):
        self.path = Path(db_path).expanduser()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(self.path))
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=NORMAL")
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS knowledge (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT,
                poem_number TEXT, body TEXT, text_status TEXT, source_url TEXT,
                source_edition TEXT, rights_note TEXT, raw_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS turns (
                id INTEGER PRIMARY KEY AUTOINCREMENT, query TEXT NOT NULL,
                answer TEXT NOT NULL, intent TEXT NOT NULL, evidence_ids TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT, turn_id INTEGER,
                rating TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS preferences (
                key TEXT PRIMARY KEY, value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
        """)
        self.db.commit()

    def ingest_jsonl(self, path: str | Path) -> dict[str, int]:
        source = Path(path)
        if not source.is_file():
            raise FileNotFoundError(f"Không tìm thấy corpus: {source}")
        count = 0
        seen: set[str] = set()
        with source.open("r", encoding="utf-8") as handle:
            for line_no, line in enumerate(handle, 1):
                if not line.strip():
                    continue
                item = json.loads(line)
                item_id = str(item.get("id") or "").strip()
                title = str(item.get("title") or "").strip()
                if not item_id or not title:
                    raise ValueError(f"Thiếu id/title tại dòng {line_no}")
                if item_id in seen:
                    raise ValueError(f"ID trùng trong corpus: {item_id}")
                seen.add(item_id)
                body_value = item.get("text", [])
                body = "\n".join(str(x) for x in body_value) if isinstance(body_value, list) else str(body_value or "")
                self.db.execute("""
                    INSERT INTO knowledge
                    (id,title,author,poem_number,body,text_status,source_url,source_edition,rights_note,raw_json)
                    VALUES (?,?,?,?,?,?,?,?,?,?)
                    ON CONFLICT(id) DO UPDATE SET
                      title=excluded.title, author=excluded.author,
                      poem_number=excluded.poem_number, body=excluded.body,
                      text_status=excluded.text_status, source_url=excluded.source_url,
                      source_edition=excluded.source_edition, rights_note=excluded.rights_note,
                      raw_json=excluded.raw_json
                """, (item_id, title, str(item.get("author") or ""),
                      str(item.get("number") or ""), body, str(item.get("textStatus") or ""),
                      str(item.get("sourceUrl") or ""), str(item.get("sourceEdition") or ""),
                      str(item.get("rightsNote") or ""), json.dumps(item, ensure_ascii=False)))
                count += 1
        self.db.commit()
        stored = self.db.execute("SELECT COUNT(*) FROM knowledge").fetchone()[0]
        return {"records_read": count, "unique_ids": len(seen), "records_in_store": stored}

    def search(self, query: str, limit: int = 5) -> list[sqlite3.Row]:
        query_norm = normalize(query)
        query_tokens = set(tokens(query))
        if not query_norm:
            return []
        rows = self.db.execute("SELECT * FROM knowledge").fetchall()
        ranked: list[tuple[float, sqlite3.Row]] = []
        for row in rows:
            title_norm = normalize(row["title"])
            id_norm = normalize(row["id"].replace("-", " "))
            body_norm = normalize(row["body"] or "")
            author_norm = normalize(row["author"] or "")
            score = 0.0
            if query_norm == title_norm or query_norm == id_norm:
                score += 100.0
            elif title_norm and (title_norm in query_norm or query_norm in title_norm):
                score += 35.0
            if author_norm and author_norm in query_norm:
                score += 12.0
            score += 7.0 * len(query_tokens & set(tokens(row["title"])))
            score += 1.0 * len(query_tokens & set(tokens(body_norm)))
            if score:
                ranked.append((score, row))
        ranked.sort(key=lambda pair: (-pair[0], pair[1]["id"]))
        return [row for _, row in ranked[:limit]]

    def remember_turn(self, query: str, result: AgentResult) -> int:
        cursor = self.db.execute(
            "INSERT INTO turns(query,answer,intent,evidence_ids) VALUES(?,?,?,?)",
            (query, result.answer, result.intent, json.dumps(result.evidence_ids, ensure_ascii=False)))
        self.db.commit()
        return int(cursor.lastrowid)

    def latest_turn_id(self) -> int | None:
        row = self.db.execute("SELECT id FROM turns ORDER BY id DESC LIMIT 1").fetchone()
        return int(row["id"]) if row else None

    def add_feedback(self, turn_id: int | None, rating: str, note: str = "") -> None:
        if rating not in {"good", "bad", "neutral"}:
            raise ValueError("rating phải là good, bad hoặc neutral")
        if turn_id is not None:
            exists = self.db.execute("SELECT 1 FROM turns WHERE id=?", (turn_id,)).fetchone()
            if not exists:
                raise ValueError(f"Không tìm thấy lượt hội thoại: {turn_id}")
        self.db.execute("INSERT INTO feedback(turn_id,rating,note) VALUES(?,?,?)",
                        (turn_id, rating, note[:1000]))
        self.db.commit()

    def set_preference(self, key: str, value: str) -> None:
        self.db.execute("""INSERT INTO preferences(key,value) VALUES(?,?)
            ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=CURRENT_TIMESTAMP""",
            (key[:100], value[:1000]))
        self.db.commit()

    def stats(self) -> dict[str, int]:
        return {
            "knowledge_records": self.db.execute("SELECT COUNT(*) FROM knowledge").fetchone()[0],
            "conversation_turns": self.db.execute("SELECT COUNT(*) FROM turns").fetchone()[0],
            "feedback_records": self.db.execute("SELECT COUNT(*) FROM feedback").fetchone()[0],
            "preferences": self.db.execute("SELECT COUNT(*) FROM preferences").fetchone()[0],
        }

    def close(self) -> None:
        self.db.close()


class IntentEngine:
    @staticmethod
    def classify(query: str) -> str:
        q = normalize(query)
        if any(x in q for x in ("phan tich", "cam nhan", "binh giang", "y nghia")):
            return "analysis"
        if any(x in q for x in ("tom tat", "noi dung chinh", "dai y")):
            return "summary"
        if any(x in q for x in ("so sanh", "doi chieu", "khac nhau")):
            return "comparison"
        if any(x in q for x in ("liet ke", "danh sach", "co bao nhieu")):
            return "list"
        return "lookup"


class TextComposer:
    """Template-and-evidence generation, deliberately not an LLM."""

    @staticmethod
    def compose(query: str, intent: str, records: list[sqlite3.Row]) -> AgentResult:
        if not records:
            return AgentResult(
                answer="Mộc chưa tìm thấy bản ghi phù hợp trong kho tri thức local. "
                       "Điều này không chứng minh thông tin không tồn tại; cần bổ sung dữ liệu hoặc diễn đạt rõ tên đối tượng.",
                intent=intent, evidence_ids=[], source_urls=[], confidence=0.0)
        best = records[0]
        ids = [r["id"] for r in records]
        urls = list(dict.fromkeys(r["source_url"] for r in records if r["source_url"]))
        status = best["text_status"] or "unknown"
        if intent == "list":
            lines = [f"- {r['poem_number'] + '. ' if r['poem_number'] else ''}{r['title']} (ID: {r['id']})"
                     for r in records]
            answer = "Các bản ghi phù hợp trong kho tri thức:\n" + "\n".join(lines)
        elif intent == "comparison":
            if len(records) < 2:
                answer = (f"Mộc tìm thấy {best['title']}, nhưng chỉ có một bản ghi phù hợp. "
                          "Chưa đủ hai đối tượng có bằng chứng để thực hiện so sánh.")
            else:
                left, right = records[0], records[1]
                fields = (
                    ("Tác giả/quy thuộc", "author"),
                    ("Số thứ tự", "poem_number"),
                    ("Trạng thái văn bản", "text_status"),
                )
                lines = [f"So sánh hai bản ghi trong kho tri thức:",
                         f"1. {left['title']} (ID: {left['id']})",
                         f"2. {right['title']} (ID: {right['id']})"]
                for label, field in fields:
                    a = left[field] or "Chưa ghi"
                    b = right[field] or "Chưa ghi"
                    lines.append(f"- {label}: {a} | {b}")
                lines.append(
                    "- Toàn văn: "
                    + ("Có" if left["body"] else "Chưa có")
                    + " | "
                    + ("Có" if right["body"] else "Chưa có")
                )
                answer = "\n".join(lines)
        elif intent == "analysis":
            answer = (f"Mộc tìm thấy tác phẩm **{best['title']}**. "
                      "Kho hiện cung cấp văn bản và metadata nguồn, nhưng chưa có đủ dữ liệu phân tích "
                      "được kiểm chứng để kết luận về nội dung hay nghệ thuật. "
                      "Cần phân tích văn bản và đối chiếu nguồn trước khi đưa ra nhận định.")
        elif intent == "summary":
            answer = (f"**{best['title']}**\n\n"
                      f"Tác giả/quy thuộc trong dữ liệu: {best['author'] or 'Chưa ghi rõ'}.\n"
                      f"Trạng thái văn bản: {status}.\n"
                      "Kho hiện chưa có bản tóm tắt đã kiểm chứng riêng cho tác phẩm này; "
                      "Mộc không tự tạo nội dung tóm tắt khi chưa phân tích đủ văn bản.")
        else:
            lines = [
                f"**{best['title']}**",
                f"ID: {best['id']}" + (f" · Số thứ tự: {best['poem_number']}" if best["poem_number"] else ""),
                f"Tác giả/quy thuộc: {best['author'] or 'Chưa ghi rõ'}",
                f"Trạng thái văn bản: {status}",
            ]
            if best["body"]:
                lines.extend(["", "**Văn bản đang lưu:**", best["body"]])
            else:
                lines.append("Chưa có toàn văn trong bản ghi.")
            if status.startswith("incomplete"):
                lines.append("\nLưu ý: nguồn có chỗ khuyết; Mộc giữ nguyên dấu khuyết và không tự phục dựng.")
            answer = "\n".join(lines)
        return AgentResult(answer=answer, intent=intent, evidence_ids=ids,
                           source_urls=urls, confidence=0.95 if best["body"] else 0.65)


class MocLocalAgent:
    def __init__(self, db_path: str | Path | None = None):
        default_db = Path.home() / ".moc" / "agent-memory.sqlite3"
        self.store = LocalStore(db_path or os.environ.get("MOC_AGENT_DB", default_db))

    def ingest(self, corpus_path: str | Path) -> dict[str, int]:
        return self.store.ingest_jsonl(corpus_path)

    def ask(self, query: str) -> AgentResult:
        query = str(query or "").strip()
        if not query:
            raise ValueError("Câu hỏi không được để trống")
        intent = IntentEngine.classify(query)
        records = self.store.search(query, limit=5)
        result = TextComposer.compose(query, intent, records)
        result.turn_id = self.store.remember_turn(query, result)
        return result

    def feedback(self, turn_id: int | None, rating: str, note: str = "") -> None:
        self.store.add_feedback(turn_id, rating, note)

    def feedback_latest(self, rating: str, note: str = "") -> int:
        turn_id = self.store.latest_turn_id()
        if turn_id is None:
            raise ValueError("Chưa có lượt hội thoại để đánh giá")
        self.store.add_feedback(turn_id, rating, note)
        return turn_id

    def stats(self) -> dict[str, int]:
        return self.store.stats()

    def close(self) -> None:
        self.store.close()
