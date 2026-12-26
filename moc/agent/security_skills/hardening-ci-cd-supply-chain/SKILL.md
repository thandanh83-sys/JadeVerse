---
name: hardening-ci-cd-supply-chain
description: Review repository automation, dependencies, build permissions, and release artifacts for integrity and least-privilege weaknesses.
domain: cybersecurity
subdomain: devsecops
tags: [github-actions, dependency-security, sbom, artifact-integrity, ci-cd]
source_inspiration: Anthropic-Cybersecurity-Skills
license: Apache-2.0-compatible-original-adaptation
---

# Hardening CI/CD and software supply chain

## Trigger

Run for changes to workflow files, dependency manifests and lockfiles, build scripts, release configuration, or artifact publication.

## Defensive procedure

1. Inventory workflow triggers, jobs, third-party actions, permissions, secrets, and artifact destinations.
2. Grant the workflow only the minimum token permissions required by each job.
3. Pin third-party actions to immutable commit SHAs and review updates before changing pins.
4. Avoid interpolating untrusted event fields directly into shell scripts; pass values through validated environment variables and quote them.
5. Separate untrusted pull-request validation from privileged release and deployment jobs.
6. Pin dependencies, review lockfile changes, check known vulnerabilities, and identify unexpected packages or maintainers.
7. Generate or inspect an SBOM for release artifacts and record component versions and licenses.
8. Build from reviewed source, produce a digest, and verify the digest/signature before publication or deployment.
9. Retain CI logs and provenance metadata without exposing secrets.

## Verification

- Workflow permissions are explicit and minimal.
- No untrusted input is evaluated as shell code.
- Dependencies are pinned and reviewed.
- Build artifact digest and provenance match the release record.
- CI fails when required integrity checks fail.

## Safety boundary

This skill covers defensive review of Mộc's own repository and build pipeline. It does not provide instructions to compromise CI systems or tamper with third-party build infrastructure.
