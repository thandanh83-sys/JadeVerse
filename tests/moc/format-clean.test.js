import test from 'node:test';
import assert from 'node:assert/strict';
import { ask, extractText, loadQuestions } from './_helpers.mjs';

const questions = loadQuestions();
const forbidden = /&lt;|&gt;|&quot;|&amp;|&#39;|\.\.(?!\.)/;

for (const question of questions) {
  test(`${question.id}: answer contains no escaped HTML entities or doubled periods`, async () => {
    const outcome = await ask(question.question);
    assert.equal(outcome.ok, true,
      `${question.id} dispatch failed: ${JSON.stringify(outcome.error)}`);

    const text = extractText(outcome.result);
    const match = text.match(forbidden);
    assert.equal(match, null,
      `${question.id} contains forbidden sequence "${match?.[0]}": ${text.slice(0, 400)}`);
  });
}
