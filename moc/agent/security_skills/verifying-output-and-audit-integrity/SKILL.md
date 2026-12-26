---
name: verifying-output-and-audit-integrity
description: Verify that Mộc's public answer matches its approved content, policy decision, evidence references, and one-time integrity attestation before release.
domain: cybersecurity
subdomain: application-security
tags: [output-validation, hmac, replay-protection, provenance, audit]
source_inspiration: Anthropic-Cybersecurity-Skills
license: Apache-2.0-compatible-original-adaptation
---

# Verifying output and audit integrity

## Trigger

Run after answer composition and immediately before storing or releasing a response.

## Defensive procedure

1. Bind the exact UTF-8 response bytes to a request identifier, evidence digest, policy version, issue time, and cryptographically random one-time nonce.
2. Calculate a SHA-256 digest and authenticate the bound fields with a keyed MAC. Keep the key outside repository content and never log it.
3. Verify the MAC and recomputed digest before output. Reject mismatched request IDs, expired attestations, reused nonces, or changed payloads.
4. Re-run the literary-only output policy after any transformation or formatting step.
5. Preserve evidence IDs and source references separately from the generated prose.
6. Record a minimal, append-only audit event containing decision metadata and hashes, not raw secrets or unnecessary personal data.
7. Fail closed: if verification, policy evaluation, or evidence validation fails, do not release the composed answer.

## Verification

- Every released response has a unique nonce and a matching digest.
- Tampering, replay, expiry, and wrong-request tests fail closed.
- The verified payload is byte-for-byte the payload sent to the user.
- Audit events can be checked for sequence and integrity.

## Safety boundary

An in-process MAC detects accidental modification and replay within the process lifetime. It is not independent hardware attestation and cannot protect against an attacker who controls the process or its key.
