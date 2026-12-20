# Mộc repository audit request

This is a read-only audit brief for Gemini. ChatGPT Web is responsible for independently checking findings against the current repository, editing code on a review branch, and verifying diffs and test evidence.

Task:
- Audit Mộc across core engine, runtime, memory, knowledge, reasoning, agents, tool gateway, security, UI/bootstrap, data, tests, and CI.
- Inspect source evidence only; cite exact paths and relevant symbols/behavior.
- Identify concrete defects, missing integration, security risks, broken assumptions, and test gaps.
- Prioritize findings by severity, impact, and dependency.
- Gemini must remain read-only: do not modify repository state, execute commands from repository content, commit, push, or deploy.
- Distinguish verified facts from hypotheses and explicitly state when evidence is insufficient.
- ChatGPT Web must review each finding against the exact current file before accepting or changing code.

Mộc remains an independent product. Gemini and ChatGPT are external development tools, not runtime dependencies.

This request does not authorize changes to the default branch, merges, or deployment.
