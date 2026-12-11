import test from 'node:test';
import assert from 'node:assert/strict';
import { ask, extractText, loadQuestions } from './_helpers.mjs';

const questions = loadQuestions();
const byId = id => questions.find(question => question.id === id);

test('Q101: author of Truyện Kiều must be Nguyễn Du or an explicit refusal', async () => {
  const question = byId('Q101');
  const outcome = await ask(question.question);
  assert.equal(outcome.ok, true, `Q101 dispatch failed: ${JSON.stringify(outcome.error)}`);

  const text = extractText(outcome.result);
  assert.doesNotMatch(text, /Cao Văn Lầu|Lão Tử|Aesop|Homer|Nguyễn Công Trứ/i,
    `Q101 returned a conflicting author: ${text.slice(0, 300)}`);
  assert.ok(/Nguyễn Du/i.test(text) || outcome.result?.source === 'refused'
    || /chưa đủ dữ liệu|không tìm thấy/i.test(text),
  `Q101 must answer Nguyễn Du or refuse explicitly: ${text.slice(0, 300)}`);
});

test('Q104: Truyện Kiều genre must match its work record', async () => {
  const question = byId('Q104');
  const outcome = await ask(question.question);
  assert.equal(outcome.ok, true, `Q104 dispatch failed: ${JSON.stringify(outcome.error)}`);

  const text = extractText(outcome.result);
  assert.doesNotMatch(text, /Aesop|Lão Tử|Homer/i,
    `Q104 returned unrelated authors: ${text.slice(0, 300)}`);
  assert.match(text, /Truyện thơ Nôm/i, `Q104 missing genre Truyện thơ Nôm: ${text.slice(0, 300)}`);
  assert.match(text, /Lục bát/i, `Q104 missing genre Lục bát: ${text.slice(0, 300)}`);
});

test('Q105: author of Chí Phèo must be Nam Cao or an explicit refusal', async () => {
  const question = byId('Q105');
  const outcome = await ask(question.question);
  assert.equal(outcome.ok, true, `Q105 dispatch failed: ${JSON.stringify(outcome.error)}`);

  const text = extractText(outcome.result);
  assert.doesNotMatch(text, /Nguyễn Công Trứ/i,
    `Q105 returned the wrong author: ${text.slice(0, 300)}`);
  const correct = /Nam Cao/i.test(text);
  const refused = outcome.result?.source === 'refused'
    || /chưa đủ dữ liệu|không tìm thấy/i.test(text);
  assert.ok(correct || refused,
    `Q105 must answer Nam Cao or refuse explicitly: ${text.slice(0, 300)}`);
});
