"""Explicit, bounded Horn-rule reasoning with complete derivation provenance."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Mapping, Sequence


UNKNOWN = "unknown"
TRUE = "true"
FALSE = "false"
_MAX_RULES = 10000
_MAX_FACT_LENGTH = 2048
_MAX_PREREQUISITES = 256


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


def _validate_rules(rules: Sequence[Rule]) -> tuple[Rule, ...]:
    if len(rules) > _MAX_RULES:
        raise ValueError(f"rule set exceeds {_MAX_RULES} rules")
    validated = []
    seen_ids = set()
    for rule in rules:
        if not isinstance(rule, Rule):
            raise TypeError("rules must contain Rule instances")
        rule_id = rule.rule_id.strip() if isinstance(rule.rule_id, str) else ""
        produces = rule.produces.strip() if isinstance(rule.produces, str) else ""
        if not rule_id or not produces:
            raise ValueError("rule_id and produces must be non-empty strings")
        if len(rule_id) > _MAX_FACT_LENGTH or len(produces) > _MAX_FACT_LENGTH:
            raise ValueError("rule identifiers and conclusions exceed the length limit")
        if rule_id in seen_ids:
            raise ValueError("rule_id values must be unique")
        seen_ids.add(rule_id)
        if not isinstance(rule.requires, (tuple, list)):
            raise TypeError("rule requires must be a tuple or list of fact strings")
        if len(rule.requires) > _MAX_PREREQUISITES:
            raise ValueError("rule has too many prerequisites")
        requires = tuple(item.strip() if isinstance(item, str) else "" for item in rule.requires)
        if any(not item or len(item) > _MAX_FACT_LENGTH for item in requires):
            raise ValueError("rule prerequisites must be non-empty bounded strings")
        validated.append(Rule(rule_id, tuple(dict.fromkeys(requires)), produces))
    return tuple(sorted(validated, key=lambda item: item.rule_id))


def forward_chain(
    initial_facts: Iterable[str],
    rules: Sequence[Rule],
    *,
    max_rounds: int = 20,
    max_facts: int = 10000,
) -> dict[str, object]:
    """Apply explicit positive Horn rules and preserve all rule provenance.

    The engine is monotonic: it adds facts only. It does not implement negation,
    default assumptions, probabilistic inference, or semantic language inference.
    """
    if isinstance(max_rounds, bool) or not isinstance(max_rounds, int) or max_rounds <= 0:
        raise ValueError("max_rounds must be a positive integer")
    if isinstance(max_facts, bool) or not isinstance(max_facts, int) or max_facts <= 0:
        raise ValueError("max_facts must be a positive integer")

    initial_items = list(initial_facts)
    facts = set()
    for item in initial_items:
        if not isinstance(item, str) or not item.strip() or len(item.strip()) > _MAX_FACT_LENGTH:
            raise ValueError("initial facts must be non-empty bounded strings")
        facts.add(item.strip())
    if len(facts) > max_facts:
        raise ValueError("initial facts exceed max_facts")

    ordered_rules = _validate_rules(rules)
    derivations: dict[str, set[str]] = {}
    fired: set[str] = set()
    trace: list[dict[str, object]] = []
    rounds = 0
    termination = "fixed_point"

    for round_number in range(1, max_rounds + 1):
        rounds = round_number
        changed = False
        for rule in ordered_rules:
            if rule.rule_id in fired or not all(item in facts for item in rule.requires):
                continue
            is_new = rule.produces not in facts
            if is_new and len(facts) >= max_facts:
                termination = "max_facts_reached"
                break
            fired.add(rule.rule_id)
            derivations.setdefault(rule.produces, set()).add(rule.rule_id)
            if is_new:
                facts.add(rule.produces)
                changed = True
            trace.append({
                "round": round_number,
                "rule_id": rule.rule_id,
                "requires": list(rule.requires),
                "produces": rule.produces,
                "new_fact": is_new,
            })
        if termination == "max_facts_reached":
            break
        if not changed:
            termination = "fixed_point"
            break
        if round_number == max_rounds:
            termination = "max_rounds_reached"

    return {
        "facts": sorted(facts),
        "initial_facts": sorted({item.strip() for item in initial_items}),
        # Keep the original one-rule mapping stable for existing consumers.
        # Full multi-rule provenance is exposed separately.
        "derived": {
            fact: min(rule_ids)
            for fact, rule_ids in sorted(derivations.items())
        },
        "derivation_sources": {
            fact: sorted(rule_ids)
            for fact, rule_ids in sorted(derivations.items())
        },
        "fired_rules": sorted(fired),
        "trace": trace,
        "rounds": rounds,
        "complete": termination == "fixed_point",
        "termination": termination,
        "method": "explicit_positive_horn_rules",
    }


def compare_claims(
    claim_ids: Sequence[str], supported_by: Mapping[str, Sequence[str]]
) -> dict[str, object]:
    """Classify claim support structurally; caller remains responsible for entailment."""
    rows = []
    seen = set()
    for raw_claim_id in claim_ids:
        claim_id = str(raw_claim_id).strip()
        if not claim_id or claim_id in seen:
            continue
        seen.add(claim_id)
        evidence = tuple(dict.fromkeys(
            str(item).strip() for item in supported_by.get(claim_id, ())
            if str(item).strip()
        ))
        rows.append({
            "claim_id": claim_id,
            "status": "mapped" if evidence else "unmapped",
            "evidence_ids": evidence,
        })
    return {
        "claims": rows,
        "mapped": sum(row["status"] == "mapped" for row in rows),
        "unmapped": sum(row["status"] == "unmapped" for row in rows),
    }
