# Mộc agent audit request

This file intentionally triggers the bounded Gemini + Groq read-only audit workflow on this branch.

Task:
- Audit the current Mộc implementation across core engine, runtime, memory, knowledge, agents, tool gateway, security, UI/bootstrap, tests, and CI.
- Inspect source evidence only; cite exact paths and relevant symbols/behavior.
- Identify concrete defects, missing integration, security risks, broken assumptions, and test gaps.
- Prioritize findings by severity and dependency.
- Gemini and Groq must remain read-only: do not propose executing patches or modifying repository state.
- Cross-review the other agent's findings and explicitly distinguish verified facts from hypotheses.
- ChatGPT Web remains the sole code editor and final verifier.

This request does not authorize changes to the default branch, merges, or deployment.
