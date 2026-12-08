import test from 'node:test';
import assert from 'node:assert/strict';
import { MocAI } from '../js/ai/moc-master.js';

function createEventTarget() {
    const listeners = new Map();
    return {
        addEventListener(type, listener) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type).add(listener);
        },
        removeEventListener(type, listener) {
            listeners.get(type)?.delete(listener);
        },
        dispatch(type) {
            for (const listener of [...(listeners.get(type) || [])]) listener({ type });
        },
        count(type) {
            return listeners.get(type)?.size || 0;
        },
        total() {
            return [...listeners.values()].reduce((sum, group) => sum + group.size, 0);
        }
    };
}

test('Mộc theo dõi trạng thái online/offline, visibility và page lifecycle một cách thụ động', () => {
    MocAI.stopBackgroundSupport();
    const windowTarget = createEventTarget();
    const documentTarget = createEventTarget();
    const navigatorTarget = { onLine: true };
    documentTarget.visibilityState = 'visible';

    const started = MocAI.startBackgroundSupport({ windowTarget, documentTarget, navigatorTarget });
    assert.equal(started.ok, true);
    assert.equal(started.started, true);
    assert.equal(started.online, true);
    assert.equal(started.visibility, 'visible');
    assert.equal(started.lifecycle, 'active');

    const listenerCount = windowTarget.total() + documentTarget.total();
    const duplicateStart = MocAI.startBackgroundSupport({ windowTarget, documentTarget, navigatorTarget });
    assert.equal(duplicateStart.alreadyStarted, true);
    assert.equal(windowTarget.total() + documentTarget.total(), listenerCount);

    navigatorTarget.onLine = false;
    windowTarget.dispatch('offline');
    assert.equal(MocAI.getBackgroundSupportStatus().online, false);

    navigatorTarget.onLine = true;
    windowTarget.dispatch('online');
    assert.equal(MocAI.getBackgroundSupportStatus().online, true);

    documentTarget.visibilityState = 'hidden';
    documentTarget.dispatch('visibilitychange');
    assert.equal(MocAI.getBackgroundSupportStatus().visibility, 'hidden');

    windowTarget.dispatch('pagehide');
    assert.equal(MocAI.getBackgroundSupportStatus().lifecycle, 'suspended');
    windowTarget.dispatch('pageshow');
    assert.equal(MocAI.getBackgroundSupportStatus().lifecycle, 'active');

    const stopped = MocAI.stopBackgroundSupport();
    assert.equal(stopped.started, false);
    assert.equal(stopped.lifecycle, 'stopped');
    assert.equal(windowTarget.total() + documentTarget.total(), 0);
});

test('Mộc không giả định có trình duyệt khi không được cung cấp lifecycle adapters', () => {
    MocAI.stopBackgroundSupport();
    const result = MocAI.startBackgroundSupport({
        windowTarget: null,
        documentTarget: null,
        navigatorTarget: null
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'browser-lifecycle-events-unavailable');
    assert.equal(MocAI.getBackgroundSupportStatus().started, false);
});
