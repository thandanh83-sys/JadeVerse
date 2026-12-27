"""Small explicit-rule reasoning utilities; no hidden semantic inference."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Mapping, Sequence


UNKNOWN = "unknown"
TRUE = "true"
FALSE = "false"


def three_valued_and(values: Iterable[str]) -> str:
    items = tuple(values)
    if any(value not in {TRUE, FALSE, UNKNOWN} for value in items):
        raise ValueError("values must be true, false, or unknown")
    if FALSE in items:
        return FALSE
    return UNKNOWN if UNKNOWN in items else TRUE


def three_valued_or(values: Iterable[str]) -> str:
    items = tuple(values)
    if any(value not in {TRUE, FALSE, UNKNOWN} for value in items):
        raise ValueError("values must be true, false, or unknown")
    if TRUE in items:
        return TRUE
    return UNKNOWN if UNKNOWN in items else FALSE


@dataclass(frozen=True)
class Rule:
    rule_id: str
    requires: tuple[str, ...]
    produces: str


def forward_chain(
    initial_facts: Iterable[str],
    rules: Sequence[Rule],
    *,
    max_rounds: int = 20,
) -> dict[str, object]:
    """Apply explicit positive Horn rules; return derivations and rule provenance."""
    if max_rounds <= 0:
        raise ValueError("max_rounds must be positive")
    facts = set(str(item) for item in initial_facts)
    derivations: dict[str, str] = {}
    fired: set[str] = set()
    for _ in range(max_rounds):
        changed = False
        for rule in sorted(rules, key=lambda item: item.rule_id):
            if rule.rule_id in fired:
                continue
            if all(required in facts for required in rule.requires):
                fired.add(rule.rule_id)
                if rule.produces not in facts:
                    facts.add(rule.produces)
                    derivations[rule.produces] = rule.rule_id
                    changed = True
        if not changed:
            break
    return {
        "facts": sorted(facts),
        "derived": dict(sorted(derivations.items())),
        "fired_rules": sorted(fired),
        "method": "explicit_positive_horn_rules",
    }


def compare_claims(
    claim_ids: Sequence[str], supported_by: Mapping[str, Sequence[str]]
) -> dict[str, object]:
    """Classify claim support structurally; caller remains responsible for entailment."""
    rows = []
    for claim_id in claim_ids:
        evidence = tuple(dict.fromkeys(str(x) for x in supported_by.get(claim_id, ())))
        rows.append({
            "claim_id": str(claim_id),
            "status": "mapped" if evidence else "unmapped",
            "evidence_ids": evidence,
        })
    return {"claims": rows, "mapped": sum(row["status"] == "mapped" for row in rows),
            "unmapped": sum(row["status"] == "unmapped" for row in rows)}
