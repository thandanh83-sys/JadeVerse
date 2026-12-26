"""Local, read-only tool gateway for Mộc's verified literary corpus.

The gateway deliberately exposes no network, filesystem-write, shell, or
arbitrary-code tools. Every literary record read is bound to both its source
ID and repository-relative source path.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any, Mapping

from .security import ToolInvocationPolicy


class ToolGateway:
    """Deny-by-default dispatcher for the two approved local read tools."""

    MAX_QUERY_CHARS = 500
    MAX_RESULTS = 8

    def __init__(self, agent: Any, policy: Any = None):
        self.agent = agent
        self.policy = policy or ToolInvocationPolicy()

    @staticmethod
    def _source_identity(record: Mapping[str, Any]) -> dict[str, str] | None:
        raw_value = record.get("raw_json")
        try:
            raw = json.loads(raw_value) if isinstance(raw_value, str) else dict(raw_value or {})
        except (TypeError, ValueError, json.JSONDecodeError):
            return None
        source_path = str(raw.get("_moc_source_path") or "").replace("\\", "/").strip()
        source_id = str(raw.get("_moc_source_id") or "").strip()
        repo_path = str(raw.get("_moc_repo_path") or "").replace("\\", "/").strip()
        identity_mode = str(raw.get("_moc_identity_mode") or "")
        record_id = str(record.get("id") or "")
        identity_matches = (
            record_id == source_path + "#" + source_id
            or (identity_mode == "source_id_with_path" and record_id == source_id)
        )
        if (
            not source_path
            or not source_id
            or source_path.startswith("/")
            or any(part in {"", ".", ".."} for part in source_path.split("/"))
            or "/" in source_id
            or "\\" in source_id
            or "#" in source_id
            or repo_path != "data/" + source_path
            or not identity_matches
        ):
            return None
        return {
            "source_id": source_id,
            "source_path": source_path,
            "repo_path": repo_path,
        }

    @staticmethod
    def _error(code: str, message: str) -> dict[str, Any]:
        return {"status": "error", "error": {"code": code, "message": message}}

    def list_tools(self) -> list[dict[str, Any]]:
        return [
            {
                "name": "search_literary_corpus",
                "impact": "read",
                "description": "Search the local literary corpus and return verified ID/path evidence.",
                "input_schema": {
                    "type": "object",
                    "required": ["query"],
                    "properties": {
                        "query": {"type": "string", "maxLength": self.MAX_QUERY_CHARS},
                        "limit": {"type": "integer", "minimum": 1, "maximum": self.MAX_RESULTS},
                    },
                    "additionalProperties": False,
                },
            },
            {
                "name": "read_literary_record",
                "impact": "read",
                "description": "Read one local literary record using its exact source ID and source path.",
                "input_schema": {
                    "type": "object",
                    "required": ["source_id", "source_path"],
                    "properties": {
                        "source_id": {"type": "string"},
                        "source_path": {"type": "string"},
                    },
                    "additionalProperties": False,
                },
            },
        ]

    def invoke(
        self, tool_name: str, arguments: Mapping[str, Any], impact: str = "read"
    ) -> dict[str, Any]:
        if tool_name not in {"search_literary_corpus", "read_literary_record"}:
            return self._error("unknown_tool", "Tool is not registered.")
        if not self.policy.authorize(tool_name, impact):
            return self._error("tool_not_authorized", "Only approved read-only tools are permitted.")
        if not isinstance(arguments, Mapping):
            return self._error("invalid_arguments", "Tool arguments must be an object.")

        if tool_name == "search_literary_corpus":
            allowed = {"query", "limit"}
            if set(arguments) - allowed or "query" not in arguments:
                return self._error("invalid_arguments", "Expected query and optional limit only.")
            query = arguments.get("query")
            if not isinstance(query, str) or not query.strip() or len(query) > self.MAX_QUERY_CHARS:
                return self._error("invalid_query", "Query must contain 1–500 characters.")
            limit = arguments.get("limit", self.MAX_RESULTS)
            if isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= self.MAX_RESULTS:
                return self._error("invalid_limit", "Limit must be an integer from 1 to 8.")
            try:
                result = self.agent.unified_search(query.strip())
            except Exception:
                return self._error("search_failed", "Local literary search failed.")
            hits = result.get("literary_evidence", []) if isinstance(result, Mapping) else []
            records: list[dict[str, Any]] = []
            literary_evidence: list[dict[str, Any]] = []
            identity_rejections: list[dict[str, str]] = []
            for hit in hits if isinstance(hits, list) else []:
                if not isinstance(hit, Mapping) or not isinstance(hit.get("record"), Mapping):
                    continue
                record = dict(hit["record"])
                identity = self._source_identity(record)
                if identity is None:
                    raw_value = record.get("raw_json")
                    digest = hashlib.sha256(
                        str(raw_value or "").encode("utf-8", errors="replace")
                    ).hexdigest()
                    identity_rejections.append({
                        "id": str(record.get("id") or ""),
                        "digest": digest,
                    })
                    continue
                records.append({
                    "id": str(record.get("id") or ""),
                    "title": str(record.get("title") or ""),
                    "author": str(record.get("author") or ""),
                    **identity,
                    "score": hit.get("score"),
                    "tier": hit.get("tier"),
                    "attribution_status": hit.get("attribution_status"),
                    "answer_qualification": hit.get("answer_qualification"),
                })
                verified_hit = dict(hit)
                verified_hit["record"] = record
                verified_hit.update(identity)
                literary_evidence.append(verified_hit)
                if len(records) >= limit:
                    break
            return {
                "status": "success",
                "tool": tool_name,
                "data": {
                    "count": len(records),
                    "results": records,
                    "literary_evidence": literary_evidence,
                    "identity_rejections": identity_rejections,
                    "ranking_policy": result.get("ranking_policy") if isinstance(result, Mapping) else None,
                    "graph_status": result.get("graph_status") if isinstance(result, Mapping) else None,
                    "graph_message": result.get("graph_message") if isinstance(result, Mapping) else None,
                    "diagnostics": result.get("diagnostics", {}) if isinstance(result, Mapping) else {},
                },
            }

        allowed = {"source_id", "source_path"}
        if set(arguments) != allowed:
            return self._error("invalid_arguments", "Both source_id and source_path are required.")
        source_id = arguments.get("source_id")
        source_path = arguments.get("source_path")
        if not isinstance(source_id, str) or not source_id.strip():
            return self._error("invalid_source_id", "source_id must be a non-empty string.")
        if not isinstance(source_path, str) or not source_path.strip():
            return self._error("invalid_source_path", "source_path must be a non-empty string.")
        source_id = source_id.strip()
        source_path = source_path.strip().replace("\\", "/")
        if (
            source_path.startswith("/")
            or any(part in {"", ".", ".."} for part in source_path.split("/"))
            or "/" in source_id
            or "\\" in source_id
            or "#" in source_id
        ):
            return self._error("invalid_source_identity", "Source ID/path is not a safe canonical identity.")
        canonical_id = source_path + "#" + source_id
        try:
            row = self.agent.store.db.execute(
                "SELECT id,title,author,body,text_status,raw_json,record_kind "
                "FROM knowledge WHERE id=?",
                (canonical_id,),
            ).fetchone()
        except Exception:
            return self._error("record_read_failed", "Local record store could not be read.")
        if row is None:
            return self._error("record_not_found", "No record matches the exact source ID and path.")
        record = dict(row)
        identity = self._source_identity(record)
        if identity is None:
            return self._error("source_identity_mismatch", "Stored record ID and source provenance do not agree.")
        try:
            raw = json.loads(record.get("raw_json") or "{}")
        except (TypeError, ValueError, json.JSONDecodeError):
            raw = {}
        return {
            "status": "success",
            "tool": tool_name,
            "data": {
                "id": record["id"],
                "title": record.get("title") or "",
                "author": record.get("author") or "",
                "body": record.get("body") or "",
                "text_status": record.get("text_status") or "",
                "record_kind": record.get("record_kind") or "",
                **identity,
                "attribution_status": (
                    raw.get("authorshipStatus")
                    or raw.get("attributionStatus")
                    or raw.get("_moc_authorship_status")
                    or "not_specified"
                ),
                "content_sha256": (
                    raw.get("_moc_content_sha256")
                    or raw.get("content_sha256")
                    or raw.get("sourceContentSha256")
                ),
                "source_excerpt_sha256": (
                    raw.get("_moc_source_excerpt_sha256")
                    or raw.get("source_excerpt_sha256")
                ),
            },
        }
