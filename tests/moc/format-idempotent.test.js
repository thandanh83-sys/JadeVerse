import test from 'node:test';
import assert from 'node:assert/strict';
import { OutputAI } from '../../js/ai/output-ai.js';

// ⚠️ ASSUMPTION: production formatter will be exposed as OutputAI.formatPostProcess
// or as a named formatPostProcess export. Neither interface exists in baseline d1da034.
let formatPostProcess = typeof OutputAI?.formatPostProcess === 'function'
  ? OutputAI.formatPostProcess.bind(OutputAI)
  : null;

if (!formatPostProcess) {
  try {
    const module = await import('../../js/ai/output-ai.js');
    if (typeof module.formatPostProcess === 'function') {
      formatPostProcess = module.formatPostProcess;
    }
  } catch {
    // No standalone formatter export exists in the baseline.
  }
}

const skip = formatPostProcess
  ? false
  : 'formatPostProcess chưa tồn tại — chờ triển khai formatter';

test('format is idempotent for nested HTML entities', { skip }, () => {
  const input = 'Thể loại: &amp;lt;b&amp;gt;Truyện thơ Nôm&amp;lt;/b&amp;gt;';
  const once = formatPostProcess(input);
  const twice = formatPostProcess(once);
  assert.deepEqual(twice, once);
});

test('format is idempotent for doubled punctuation', { skip }, () => {
  const input = 'Trạng thái xác minh chưa rõ..';
  const once = formatPostProcess(input);
  const twice = formatPostProcess(once);
  assert.deepEqual(twice, once);
});

test('format does not invent content', { skip }, () => {
  const input = 'Nguyễn Du là tác giả Truyện Kiều.';
  const output = formatPostProcess(input);
  const text = typeof output === 'string' ? output : output?.text ?? output?.answer ?? '';
  assert.equal(text, input);
});
