"""Experimental storage backend catalog for Mộc.

This module is deliberately dependency-free. It records candidate backends and
their integration boundaries without importing, installing, or activating any
third-party database. SQLite/FTS5 remains the only production backend until an
adapter passes the Mộc storage contract and parity tests.
"""
from __future__ import annotations

from typing import Final

STORAGE_BACKENDS: Final[dict[str, dict[str, object]]] = {
    "sqlite_fts5": {
        "status": "production",
        "kind": "embedded-relational-lexical",
        "role": "canonical-store-and-current-retrieval",
        "automatic": True,
    },
    "lux_db": {
        "status": "experimental-candidate",
        "kind": "database-kv-relational-vector-streams",
        "role": "optional-cache-metadata-vector-experiment",
        "automatic": False,
        "project_url": "https://github.com/lux-db/lux",
    },
    "zapdb": {
        "status": "experimental-candidate",
        "kind": "embedded-key-value",
        "role": "optional-local-kv-experiment",
        "automatic": False,
        "project_url": "https://docs.lux.network/zapdb",
    },
    "lancedb": {
        "status": "experimental-candidate",
        "kind": "embedded-vector",
        "role": "optional-vector-retrieval-experiment",
        "automatic": False,
        "project_url": "https://github.com/lancedb/lancedb",
    },
    "qdrant": {
        "status": "experimental-candidate",
        "kind": "vector-database",
        "role": "optional-vector-retrieval-service",
        "automatic": False,
        "project_url": "https://github.com/qdrant/qdrant",
    },
    "sqlite_vec": {
        "status": "experimental-candidate",
        "kind": "sqlite-vector-extension",
        "role": "optional-vector-retrieval-experiment",
        "automatic": False,
        "project_url": "https://github.com/asg017/sqlite-vec",
    },
    "chroma": {
        "status": "experimental-candidate",
        "kind": "vector-database",
        "role": "optional-vector-retrieval-experiment",
        "automatic": False,
        "project_url": "https://github.com/chroma-core/chroma",
    },
}


def list_storage_backends() -> tuple[dict[str, object], ...]:
    """Return defensive copies in stable insertion order."""
    return tuple(dict(name=name, **metadata) for name, metadata in STORAGE_BACKENDS.items())


def get_storage_backend(name: str) -> dict[str, object] | None:
    """Return a defensive copy of one known backend descriptor."""
    metadata = STORAGE_BACKENDS.get(str(name or "").strip().lower())
    return dict(metadata) if metadata is not None else None
