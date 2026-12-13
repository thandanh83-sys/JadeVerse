import test from 'node:test';
import assert from 'node:assert/strict';
import { MocAI } from '../../js/ai/moc-master.js';

// ⚠️ ASSUMPTION: withTimeout will be exported by moc-master.js when timeout
// handling is implemented. It is intentionally absent from baseline d1da034.
let withTimeout = typeof MocAI?.withTimeout === 'function'
  ? MocAI.withTimeout.bind(MocAI)
  : null;

if (!withTimeout) {
  try {
    const module = await import('../../js/ai/moc-master.js');
    if (typeof module.withTimeout === 'function') withTimeout = module.withTimeout;
  } catch {
    // No timeout helper exists in the baseline.
  }
}

const skip = withTimeout
  ? false
  : 'withTimeout chưa tồn tại — timeout chưa được triển khai';

test('withTimeout aborts a cooperative hanging task within its budget', { skip }, async () => {
  const budget = 200;
  const started = performance.now();
  const hangingTask = signal => new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });

  await assert.rejects(
    () => withTimeout(hangingTask, budget, 'mock'),
    error => error?.code === 'TIMEOUT' && error?.step === 'mock'
  );
  assert.ok(performance.now() - started < budget + 150);
});

test('withTimeout forwards a parent abort signal', { skip }, async () => {
  const parent = new AbortController();
  const hangingTask = signal => new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  setTimeout(() => parent.abort(new Error('USER_CANCEL')), 50);

  await assert.rejects(
    () => withTimeout(hangingTask, 5_000, 'mock', parent.signal),
    error => error?.code === 'ABORTED' || /USER_CANCEL/.test(error?.message || '')
  );
});
