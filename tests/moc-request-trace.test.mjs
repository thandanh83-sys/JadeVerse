import test from 'node:test';
import assert from 'node:assert/strict';
import {
    recordMocTrace,
    publishMocRequestTrace,
    getLastMocRequestTrace
} from '../js/ai/request-trace.js';

test('Mộc request trace records monotonic timing and route metadata without prompt content', () => {
    const requestContext = {
        id: 'trace-fixture-1',
        stage: 'planning',
        attempt: 2,
        traceStartedAt: performance.now(),
        traceLastAt: null,
        parsedInput: { intent: 'factoid' },
        executionPlan: [{ strategy: 'capability-guided' }],
        trace: []
    };

    recordMocTrace(requestContext, 'request', 'started');
    recordMocTrace(requestContext, 'pipeline', 'completed', {
        durationMs: 12,
        route: 'factoid',
        source: 'literature',
        evidenceCount: 1,
        prompt: 'must-not-be-recorded'
    });

    const trace = getLastMocRequestTrace();
    assert.equal(trace.requestId, 'trace-fixture-1');
    assert.equal(trace.attempt, 2);
    assert.equal(trace.route, 'capability-guided');
    assert.equal(trace.intent, 'factoid');
    assert.equal(trace.events.length, 2);
    assert.ok(trace.events.every(event => event.elapsedMs >= 0 && event.deltaMs >= 0));
    assert.equal(trace.events[1].durationMs, 12);
    assert.equal(trace.events[1].source, 'literature');
    assert.equal(Object.hasOwn(trace.events[1], 'prompt'), false);
});

test('trace publishing is opt-in and callback failures never break request handling', () => {
    const requestContext = {
        id: 'trace-fixture-2',
        stage: 'completed',
        traceStartedAt: performance.now(),
        traceLastAt: null,
        trace: []
    };
    recordMocTrace(requestContext, 'dispatch', 'completed');

    assert.doesNotThrow(() => publishMocRequestTrace(requestContext, () => {
        throw new Error('diagnostic callback failure');
    }));
    assert.equal(getLastMocRequestTrace().requestId, 'trace-fixture-2');
});


test('trace snapshots persist locally without storing prompt or answer text', () => {
    const originalWindow = globalThis.window;
    const values = new Map();
    globalThis.window = {
        localStorage: {
            getItem: key => values.get(key) ?? null,
            setItem: (key, value) => values.set(key, String(value))
        }
    };
    try {
        const requestContext = {
            id: 'trace-storage-fixture',
            stage: 'running',
            traceStartedAt: performance.now(),
            traceLastAt: null,
            trace: []
        };
        recordMocTrace(requestContext, 'rag-datahub-search', 'started');
        const stored = JSON.parse(values.get('MOC_LAST_REQUEST_TRACE'));
        assert.equal(stored.requestId, 'trace-storage-fixture');
        assert.ok(stored.events.some(event => event.stage === 'rag-datahub-search'));
        assert.equal(JSON.stringify(stored).includes('raw prompt'), false);
        assert.equal(JSON.stringify(stored).includes('answer text'), false);
    } finally {
        if (originalWindow === undefined) delete globalThis.window;
        else globalThis.window = originalWindow;
    }
});
