#!/usr/bin/env node
// Run: node scripts/baseline.mjs
// Output: baseline-d1da034.json (or baseline-<current-sha>.json if on another commit).
// This script records behavior only. It deliberately adds no timeout or watchdog.
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask, extractText, loadQuestions, repositoryRoot } from '../tests/moc/_helpers.mjs';

const ROOT = repositoryRoot();
const EXPECTED_COMMIT = 'd1da034fbdf239005934b85ae22baeb9ca60179e';

function currentCommit() {
  try {
    return execSync('git rev-parse HEAD', {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'ignore']
    }).toString().trim();
  } catch {
    return 'unknown';
  }
}

function containsExpected(text, expected) {
  const actual = String(text ?? '').toLocaleLowerCase('vi');
  return String(expected ?? '').toLocaleLowerCase('vi')
    .split(/\s+/).filter(Boolean).every(word => actual.includes(word));
}

async function main() {
  const commit = currentCommit();
  const commitMatches = commit.startsWith(EXPECTED_COMMIT.slice(0, 7));

  if (!commitMatches) {
    process.stderr.write(
      `WARNING: current commit ${commit.slice(0, 7)} differs from target ${EXPECTED_COMMIT.slice(0, 7)}. Do not compare this report with the d1da034 baseline.\n`
    );
  }

  const questions = loadQuestions();
  const results = [];

  for (const question of questions) {
    process.stderr.write(`[${question.id}] running... `);
    const outcome = await ask(question.question);
    const answer = outcome.ok ? extractText(outcome.result) : '';
    const expectedTerms = question.expected_author
      ? [question.expected_author]
      : (question.expected_contains || []);
    const expectedHit = outcome.ok && expectedTerms.length > 0
      ? expectedTerms.every(term => containsExpected(answer, term))
      : false;

    const record = {
      id: question.id,
      question: question.question,
      ok: outcome.ok,
      elapsed_ms: Math.round(outcome.elapsed),
      route: outcome.ok
        ? (outcome.result?.route ?? outcome.result?.source ?? null)
        : null,
      source: outcome.ok ? outcome.result?.source ?? null : null,
      attempt: outcome.requestContext?.attempt ?? null,
      stages: Array.isArray(outcome.requestContext?.trace)
        ? outcome.requestContext.trace
        : [],
      evidence_ids: outcome.ok && Array.isArray(outcome.result?.meta)
        ? outcome.result.meta.map(item => item?.id).filter(Boolean)
        : [],
      expected_hit: expectedHit,
      answer: outcome.ok ? answer : null,
      error: outcome.ok ? null : outcome.error,
      known_issue: question.known_issue
    };

    results.push(record);
    process.stderr.write(
      `${record.elapsed_ms}ms ${record.ok ? 'OK' : 'ERROR'}; expected_hit=${record.expected_hit}\n`
    );
  }

  const elapsed = results.map(result => result.elapsed_ms);
  const report = {
    meta: {
      generated_at: new Date().toISOString(),
      commit,
      expected_commit: EXPECTED_COMMIT,
      commit_matches: commitMatches,
      node_version: process.version,
      mode: 'baseline-only; no production timeout or watchdog added'
    },
    summary: {
      total: results.length,
      ok: results.filter(result => result.ok).length,
      failed: results.filter(result => !result.ok).length,
      expected_hit: results.filter(result => result.expected_hit).length,
      fastest_ms: elapsed.length ? Math.min(...elapsed) : null,
      slowest_ms: elapsed.length ? Math.max(...elapsed) : null
    },
    results
  };

  const filename = `baseline-${commitMatches ? 'd1da034' : commit.slice(0, 7)}.json`;
  const outputPath = join(ROOT, filename);
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  console.log(`Baseline written: ${outputPath}`);
  console.log(`Commit: ${commit}; successful calls: ${report.summary.ok}/${report.summary.total}`);
  console.log(`Expected matches: ${report.summary.expected_hit}/${report.summary.total}`);
  console.log(`Elapsed: ${report.summary.fastest_ms}ms - ${report.summary.slowest_ms}ms`);
}

main().catch(error => {
  console.error('Baseline script failed:', error);
  process.exitCode = 1;
});
