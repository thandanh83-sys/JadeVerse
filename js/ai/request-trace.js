/**
 * Request-scoped timing and diagnostics for Mộc.
 *
 * The trace deliberately excludes raw user prompts and retrieved document text.
 * Enable console output with window.VD_MASTER_DEBUG = true.
 */
const MAX_TRACE_EVENTS = 200;
const TRACE_STORAGE_KEY = 'MOC_LAST_REQUEST_TRACE';
let lastRequestTrace = null;

function persistTraceSnapshot(snapshot) {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            // Only timing, route and aggregate evidence metadata are stored.
            // Raw prompts, answers and source text are deliberately excluded.
            window.localStorage.setItem(TRACE_STORAGE_KEY, JSON.stringify(snapshot));
        }
    } catch {
        // Storage can be disabled or full; diagnostics must remain non-blocking.
    }
}

function monotonicNow() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
}

function debugTraceEnabled() {
    try {
        return typeof window !== 'undefined'
            && (window.VD_MASTER_DEBUG === true
                || window.localStorage?.getItem('MOC_TRACE') === '1');
    } catch {
        return typeof window !== 'undefined' && window.VD_MASTER_DEBUG === true;
    }
}

function snapshotTrace(requestContext) {
    if (!requestContext || typeof requestContext !== 'object') return null;
    const events = Array.isArray(requestContext.trace) ? requestContext.trace : [];
    return {
        requestId: String(requestContext.id || ''),
        startedAt: requestContext.traceStartedAtISO || null,
        status: String(requestContext.stage || 'unknown'),
        attempt: Number.isInteger(requestContext.attempt) ? requestContext.attempt : null,
        route: requestContext.executionPlan?.[0]?.strategy || null,
        intent: requestContext.understanding?.intent || requestContext.parsedInput?.intent || null,
        totalMs: Number.isFinite(requestContext.traceStartedAt)
            ? Math.max(0, Math.round(monotonicNow() - requestContext.traceStartedAt))
            : null,
        events: events.map(event => ({ ...event }))
    };
}

/**
 * Append a monotonic timing event without copying prompts or source content.
 * details is restricted to scalar diagnostic fields.
 */
export function recordMocTrace(requestContext, stage, status = 'completed', details = {}) {
    if (!requestContext || typeof requestContext !== 'object') return null;

    const now = monotonicNow();
    if (!Number.isFinite(requestContext.traceStartedAt)) requestContext.traceStartedAt = now;
    const previous = Number.isFinite(requestContext.traceLastAt)
        ? requestContext.traceLastAt
        : requestContext.traceStartedAt;

    const event = {
        stage: String(stage || 'unknown'),
        status: String(status || 'completed'),
        timestamp: new Date().toISOString(),
        elapsedMs: Math.max(0, Math.round(now - requestContext.traceStartedAt)),
        deltaMs: Math.max(0, Math.round(now - previous))
    };

    if (Number.isInteger(requestContext.attempt)) event.attempt = requestContext.attempt;
    const allowed = new Set([
        'durationMs', 'route', 'strategy', 'intent', 'capability', 'source',
        'evidenceCount', 'recordCount', 'candidateCount', 'errorCode'
    ]);
    for (const [key, value] of Object.entries(details || {})) {
        if (!allowed.has(key)) continue;
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) {
            event[key] = value;
        }
    }

    if (!Array.isArray(requestContext.trace)) requestContext.trace = [];
    requestContext.trace.push(event);
    if (requestContext.trace.length > MAX_TRACE_EVENTS) {
        requestContext.trace.splice(1, requestContext.trace.length - MAX_TRACE_EVENTS);
    }
    requestContext.traceLastAt = now;
    lastRequestTrace = snapshotTrace(requestContext);
    persistTraceSnapshot(lastRequestTrace);
    if (debugTraceEnabled() && typeof console !== 'undefined' && typeof console.info === 'function') {
        console.info('[MOC_TRACE_EVENT]', JSON.stringify({
            requestId: requestContext.id || '',
            ...event
        }));
    }
    return event;
}

/** Return the most recently published trace as a detached, read-only-style copy. */
export function getLastMocRequestTrace() {
    return lastRequestTrace ? JSON.parse(JSON.stringify(lastRequestTrace)) : null;
}

/**
 * Publish a completed/failed request trace. Console output is opt-in and never
 * includes the raw prompt, answer, or retrieved records.
 */
export function publishMocRequestTrace(requestContext, onTrace = null) {
    const snapshot = snapshotTrace(requestContext);
    if (!snapshot) return null;
    lastRequestTrace = snapshot;
    persistTraceSnapshot(snapshot);

    if (typeof onTrace === 'function') {
        try { onTrace(JSON.parse(JSON.stringify(snapshot))); }
        catch { /* Diagnostics must never break the answer pipeline. */ }
    }

    if (debugTraceEnabled() && typeof console !== 'undefined' && typeof console.info === 'function') {
        console.info('[MOC_TRACE]', JSON.stringify(snapshot));
    }
    return snapshot;
}
