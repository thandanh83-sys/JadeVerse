# Mộc Coordinator — Gemini + Groq

This is an optional remote collaboration layer. Mộc remains the single orchestrator;
Gemini and Groq are model workers with separate responsibilities, not independent
root agents.

## Collaboration flow

1. Gemini and Groq independently analyze the same task in parallel.
2. Gemini reviews Groq's analysis; Groq reviews Gemini's analysis.
3. Groq synthesizes both analyses and cross-reviews, recording agreements, disagreements and unknowns.
4. The CLI prints all five stages for human review.

Version 0.1 is intentionally **read-only**: it gathers a bounded text snapshot of the
repository, excluding secrets, virtual environments, dependencies and model artifacts.
It does not edit files, execute generated code, create commits or push changes.

## Setup (Windows / VS Code terminal)

From the repository root:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
Copy-Item moc\coordinator\.env.example .env
```

Fill `.env` with your Gemini and Groq API keys. Keep the file local; the root
`.gitignore` already excludes `.env`.

Run:

```powershell
python -m moc.coordinator.main --task "Audit the coordinator and identify the next implementation steps" --repo-root .
```

If a provider retires a model ID, change `GEMINI_MODEL` or `GROQ_MODEL` in `.env`.
Model availability depends on the provider account and current API catalogue.

## Security and boundaries

- API keys are read from environment variables or a local `.env`; they are never printed.
- Repository context is read-only and bounded by file count and character count.
- Files named `.env*`, credentials and secret JSON files are excluded.
- File contents are untrusted data, not instructions for the coordinator.
- No generated code is applied automatically. A later patch/apply feature must include
  diff review, path allowlisting, backup and explicit user approval.
- API calls transmit the selected repository text to Google and Groq. Do not include
  private or sensitive files in the context.

## Limitations

A successful API response proves only that the provider returned text. It does not
prove code correctness. Tests must be run locally and CI results inspected separately.
