---
name: responding-to-security-incidents
description: Guide safe triage, evidence preservation, containment, recovery, and post-incident review for suspected compromise of Mộc or its repository.
domain: cybersecurity
subdomain: incident-response
tags: [incident-response, evidence, containment, recovery, audit]
source_inspiration: Anthropic-Cybersecurity-Skills
license: Apache-2.0-compatible-original-adaptation
---

# Responding to security incidents

## Trigger

Use when integrity checks fail, an unexpected credential is found, an unauthorized change is detected, or Mộc behaves outside its approved policy.

## Defensive procedure

1. Record the detection time, affected component, source reference, relevant hashes, and observed impact.
2. Preserve logs and affected artifacts in a restricted evidence location. Do not overwrite originals or include secrets in the incident report.
3. Classify the event by confidentiality, integrity, and availability impact; distinguish confirmed facts from hypotheses.
4. Contain the affected capability using the smallest safe action. Disable the implicated integration or credential if necessary through its authorized owner.
5. Identify the affected time window, accounts, data, commits, dependencies, and downstream artifacts.
6. Restore only from a known-good reviewed revision or verified backup.
7. Validate recovery with regression tests, integrity checks, and policy tests before re-enabling functionality.
8. Document root cause, response decisions, residual risk, and corrective actions.

## Verification

- Evidence is preserved and traceable.
- Containment does not destroy investigation material.
- Recovery source and artifact digests are verified.
- Regression and security checks pass before service restoration.

## Safety boundary

This is an incident-handling procedure for systems the operator owns or is authorized to administer. It does not authorize retaliation, unauthorized access, or destructive countermeasures.
