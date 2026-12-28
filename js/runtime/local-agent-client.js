/** Optional loopback client for the Python Mộc runtime. */
const ENDPOINT = 'http://127.0.0.1:8765';
const NEGATIVE_CACHE_MS = 5000;
const SESSION_TIMEOUT_MS = 700;
let token = null;
let unavailableUntil = 0;
let pendingSession = null;

async function getSession() {
    if (token) return token;
    if (Date.now() < unavailableUntil) return null;
    if (pendingSession) return pendingSession;
    pendingSession = (async () => {
        // Session negotiation is shared by concurrent asks. Do not bind this
        // shared request to the first caller's AbortSignal: cancelling that
        // caller must not cancel every other request waiting for the token.
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);
        try {
            const response = await fetch(ENDPOINT + '/v1/session', {
                method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store',
                headers: { Accept: 'application/json' }, signal: controller.signal
            });
            if (!response.ok) throw new Error('LOCAL_AGENT_UNAVAILABLE');
            const payload = await response.json();
            if (payload?.version !== 'moc.local-session.v1' ||
                typeof payload.token !== 'string' || payload.token.length < 32) {
                throw new Error('LOCAL_AGENT_INVALID_SESSION');
            }
            token = payload.token;
            unavailableUntil = 0;
            return token;
        } catch {
            token = null;
            unavailableUntil = Date.now() + NEGATIVE_CACHE_MS;
            return null;
        } finally {
            clearTimeout(timeout);
            pendingSession = null;
        }
    })();
    return pendingSession;
}

function localAgentOptedIn() {
    if (globalThis.navigator?.onLine === false) return false;
    if (globalThis.MOC_LOCAL_AGENT_ENABLED === true) return true;
    const search = globalThis.location?.search;
    return typeof search === 'string' &&
        new URLSearchParams(search).get('mocLocalAgent') === '1';
}

export const LocalAgentClient = Object.freeze({
    async ask(query, { signal, inputContract } = {}) {
        if (!localAgentOptedIn()) return null;
        if (typeof query !== 'string' || !query.trim() || Array.from(query).length > 5000) return null;
        if (!inputContract || inputContract.version !== 'moc.input.v2' ||
            inputContract.original_query !== query) return null;
        const session = await getSession();
        if (!session || signal?.aborted) return null;
        try {
            const response = await fetch(ENDPOINT + '/v1/ask', {
                method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + session
                },
                body: JSON.stringify({ input_contract: inputContract }), signal
            });
            if (!response.ok) {
                token = null;
                unavailableUntil = Date.now() + NEGATIVE_CACHE_MS;
                return null;
            }
            const payload = await response.json();
            if (payload?.version !== 'moc.local-response.v1' ||
                !payload.result || typeof payload.result.answer !== 'string') return null;
            return {
                ...payload.result,
                source: 'moc-python-local-agent',
                meta: [],
                datahubStatus: 'local-agent',
                datahubFailures: [],
                evidenceContract: null
            };
        } catch (error) {
            // A cancelled caller is not proof that the local service is down.
            // Preserve the shared session so the next request can proceed.
            if (signal?.aborted || error?.name === 'AbortError') return null;
            token = null;
            unavailableUntil = Date.now() + NEGATIVE_CACHE_MS;
            return null;
        }
    },
    reset() {
        token = null;
        unavailableUntil = 0;
        pendingSession = null;
    }
});
