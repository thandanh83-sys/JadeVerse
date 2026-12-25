---
name: protecting-secrets-and-sensitive-data
description: Prevent credentials, private keys, personal data, and internal configuration from entering prompts, logs, public answers, or source control.
domain: cybersecurity
subdomain: data-protection
tags: [secret-management, redaction, privacy, data-minimization]
source_inspiration: Anthropic-Cybersecurity-Skills
license: Apache-2.0-compatible-original-adaptation
---

# Protecting secrets and sensitive data

## Trigger

Apply to repository review, logging, memory persistence, answer generation, configuration, and any handling of credentials or sensitive records.

## Defensive procedure

1. Keep secrets out of source files, sample data, prompts, test fixtures, and logs. Use the deployment platform's secret store.
2. Grant each secret the narrowest scope and shortest practical lifetime. Rotate credentials after suspected exposure.
3. Scan changes and repository history for likely credentials before accepting a change.
4. Redact secret values at ingestion and output boundaries. Preserve only the minimum metadata needed to investigate an event.
5. Never include private keys, access tokens, passwords, session cookies, or full connection strings in model context or user-visible errors.
6. Restrict memory and audit data to the minimum required; define retention and deletion behavior.
7. If a secret is detected, stop further disclosure, identify the affected credential class and scope, rotate/revoke it through its owner, and review access logs.
8. Do not print the discovered value in reports. Identify only the file, rule, and redacted fingerprint.

## Verification

- Repository and CI checks report no unapproved secret findings.
- Logs and answer output contain no raw credentials.
- Secrets are supplied at runtime and are absent from committed configuration.
- Exposure response records rotation and access review without copying the secret.

## Safety boundary

This skill is defensive secret hygiene. It must never retrieve, reveal, test, or use credentials belonging to another person or system.
