"""Stable contracts shared by independent Mộc cognitive cores."""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Any, Mapping


def stable_digest(value: Any) -> str:
    """Hash JSON-compatible input deterministically; reject NaN and infinity."""
    encoded = json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":"),
        allow_nan=False,
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


@dataclass(frozen=True)
class CoreResult:
    core_id: str
    core_version: str
    capability: str
    input_digest: str
    output: Mapping[str, Any]
    calibrated: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "core_id": self.core_id,
            "core_version": self.core_version,
            "capability": self.capability,
            "input_digest": self.input_digest,
            "output": dict(self.output),
            "calibrated": self.calibrated,
        }
