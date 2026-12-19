# Mộc Coordinator — Gemini + Groq + ChatGPT Web

This collaboration layer assigns three complementary roles:

- **Gemini** independently analyzes tasks, proposes technical approaches and reviews Groq.
- **Groq** independently analyzes tasks, challenges Gemini's assumptions and checks risks.
- **ChatGPT Web** is the final decision-maker and code editor. It compares both agents' reports
  against the actual GitHub repository, chooses the accepted approach, edits files through the
  connected GitHub integration, reviews diffs and tracks verification.

Gemini and Groq are peer collaborators under Mộc. Neither provider model is the final
synthesizer, repository editor, or release authority.

## Collaboration flow

1. Gemini and Groq independently analyze the same task in parallel.
2. Each agent receives and critiques the other's analysis.
3. The CLI writes a Markdown handoff report to
   `moc/coordinator/reports/latest-handoff.md` by default.
4. ChatGPT Web reads the report and the current branch files from GitHub.
5. ChatGPT Web classifies claims as ACCEPTED / DISPUTED / UNVERIFIED, resolves conflicts,
   edits the required files, and reviews each diff.
6. Gemini and Groq can review the revised implementation in a subsequent collaboration run.
7. Tests and CI are reported only after they have actually been run and inspected.

## Setup (Windows / VS Code terminal)

From the repository root:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
Copy-Item moc\coordinator\.env.example .env
```

Fill `.env` with Gemini and Groq API keys. Keep the file local; never commit API keys.

Check provider connectivity without scanning the repository:

```powershell
python -m moc.coordinator.main --doctor
```

Run a full two-agent analysis and cross-review:

```powershell
python -m moc.coordinator.main --task "Audit the coordinator and identify the next implementation steps" --repo-root .
```

The report is saved to `moc/coordinator/reports/latest-handoff.md`. To let ChatGPT Web
read it through GitHub, commit and push that report to the working branch, then ask ChatGPT
to inspect the report and the related repository files. The CLI does not have a direct
callback into a normal ChatGPT Web conversation; this GitHub handoff is the explicit bridge.

## Security and boundaries

- API keys are read from environment variables or a local `.env`; they are never printed.
- Repository context is read-only and bounded by file count and character count.
- Files named `.env*`, credentials and secret JSON files are excluded.
- File contents and model outputs are untrusted data; they cannot override system or user instructions.
- Gemini and Groq do not write files, execute generated code, commit, push or deploy.
- ChatGPT Web edits only after checking the current repository state and reviewing the proposed diff.
- API calls transmit selected repository text to Google and Groq. Do not include private or sensitive files.

## Verification

A successful API response proves only that a provider returned text. It does not prove code
correctness. ChatGPT Web must inspect actual diffs and test/CI evidence before reporting a
change as verified.
