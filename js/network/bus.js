/**
 * ==========================================================
 * NGỌC THANH — NETWORK BUS (VDBus) (js/network/bus.js)
 * Vị trí: js/network/bus.js
 * Version: 0.0.0 (Request Context & Lifecycle Safety)
 * ==========================================================
 * CHỨC NĂNG:
 * - Kết nối các tab/iframe cùng origin.
 * - Publish/Subscribe: Gửi và nhận tin nhắn theo sự kiện.
 * - Request-Response: Gửi câu hỏi và chờ câu trả lời.
 * - Data Sync: Thông báo cho các tab khác biết dữ liệu đã thay đổi.
 *
 * TƯƠNG THÍCH:
 * - Ưu tiên BroadcastChannel.
 * - Fallback localStorage event khi BroadcastChannel không khả dụng.
 * ==========================================================
 */

const CONFIG = Object.freeze({
    CHANNEL_NAME: 'vandao-network-bus',
    STORAGE_KEY: 'vandao_bus_msg',
    DEFAULT_TIMEOUT: 5000,
    MAX_TIMEOUT: 60000,
    MAX_HANDLERS_PER_TYPE: 50
});

export const MESSAGE_TYPES = Object.freeze({
    DATA_UPDATED: 'DATA_UPDATED',
    SETTINGS_CHANGED: 'SETTINGS_CHANGED',
    THEME_CHANGED: 'THEME_CHANGED',
    PING: 'PING',
    PONG: 'PONG'
});

function generateNodeId() {
    const ts = Date.now().toString(36).slice(-4);
    const rand = Math.random().toString(36).slice(2, 8);
    return `node-${ts}-${rand}`;
}

function createBroadcastChannelAdapter() {
    // Cross-tab messaging is a browser feature; Node's global BroadcastChannel
    // must not keep test runners or native CLI processes alive after imports.
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
    try {
        const channel = new BroadcastChannel(CONFIG.CHANNEL_NAME);
        return {
            name: 'BroadcastChannel',
            send: message => channel.postMessage(message),
            onMessage: handler => { channel.onmessage = event => handler(event.data); },
            close: () => channel.close()
        };
    } catch (error) {
        console.warn('[BUS] Không thể tạo BroadcastChannel:', error);
        return null;
    }
}

function createLocalStorageAdapter() {
    if (typeof localStorage === 'undefined' || typeof window === 'undefined'
        || typeof window.addEventListener !== 'function') return null;

    let handler = null;
    const onStorage = event => {
        if (event.key !== CONFIG.STORAGE_KEY || !event.newValue) return;
        try {
            const message = JSON.parse(event.newValue);
            if (handler) handler(message);
        } catch (_) {
            // Ignore malformed messages from storage.
        }
    };

    window.addEventListener('storage', onStorage);
    return {
        name: 'LocalStorage',
        send: message => {
            try {
                localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify({
                    ...message,
                    _ts: Date.now(),
                    _rand: Math.random()
                }));
            } catch (_) {
                // Storage can be disabled or full; the bus remains best-effort.
            }
        },
        onMessage: callback => { handler = callback; },
        close: () => window.removeEventListener('storage', onStorage)
    };
}

const adapter = createBroadcastChannelAdapter() || createLocalStorageAdapter();
const nodeId = generateNodeId();
const handlers = new Map();
const pendingRequests = new Map();
let destroyed = false;

function sendResponse(requestId, data, to) {
    if (!adapter || destroyed || typeof requestId !== 'string' || !requestId.trim()
        || typeof to !== 'string' || !to.trim()) return false;

    try {
        adapter.send({
            type: 'response',
            data,
            from: nodeId,
            to,
            requestId,
            isResponse: true
        });
        return true;
    } catch (error) {
        console.warn('[BUS] Không thể gửi phản hồi:', error);
        return false;
    }
}

if (adapter) {
    adapter.onMessage(message => {
        if (!message || typeof message !== 'object' || Array.isArray(message)) return;

        const { type, data, from, to, requestId, isResponse } = message;
        if (typeof type !== 'string' || !type.trim()) return;
        if (from === nodeId) return;
        if (to && to !== 'all' && to !== nodeId) return;

        if (isResponse && typeof requestId === 'string') {
            const pending = pendingRequests.get(requestId);
            if (pending) {
                clearTimeout(pending.timer);
                pendingRequests.delete(requestId);
                pending.resolve(data);
            }
            return;
        }

        // PING has a built-in response so VDBus.ping() works without every
        // tab having to register a separate PING subscriber.
        if (type === MESSAGE_TYPES.PING && typeof requestId === 'string') {
            sendResponse(requestId, { nodeId, timestamp: Date.now() }, from);
        }

        const list = handlers.get(type) || [];
        const context = Object.freeze({
            requestId: typeof requestId === 'string' ? requestId : null,
            isRequest: typeof requestId === 'string' && requestId.length > 0,
            respond: typeof requestId === 'string'
                ? responseData => sendResponse(requestId, responseData, from)
                : () => false
        });

        [...list].forEach(handler => {
            try {
                handler(data, from, context);
            } catch (error) {
                console.warn(`[BUS] Lỗi xử lý tin "${type}":`, error);
            }
        });
    });
}

export const VDBus = Object.freeze({
    nodeId,

    get adapterName() {
        if (destroyed) return 'closed';
        return adapter ? adapter.name : 'none';
    },

    get isActive() {
        return !!adapter && !destroyed;
    },

    publish(type, data, to = 'all') {
        if (!adapter || destroyed || typeof type !== 'string' || !type.trim()) return false;
        if (typeof to !== 'string' || !to.trim()) return false;
        try {
            adapter.send({ type: type.trim(), data, from: nodeId, to: to.trim() });
            return true;
        } catch (error) {
            console.warn('[BUS] Không thể phát tin nhắn:', error);
            return false;
        }
    },

    /**
     * Handler signature: (data, from, context) => void.
     * context includes requestId, isRequest and respond(responseData).
     * The first two arguments remain backward compatible.
     */
    subscribe(type, handler) {
        if (destroyed || typeof type !== 'string' || !type.trim()
            || typeof handler !== 'function') return () => {};

        const key = type.trim();
        if (!handlers.has(key)) handlers.set(key, []);
        const list = handlers.get(key);

        if (list.length >= CONFIG.MAX_HANDLERS_PER_TYPE) {
            console.warn(`[BUS] Đã đạt giới hạn ${CONFIG.MAX_HANDLERS_PER_TYPE} handler cho "${key}".`);
            return () => {};
        }

        list.push(handler);
        return () => {
            const current = handlers.get(key) || [];
            const remaining = current.filter(callback => callback !== handler);
            if (remaining.length) handlers.set(key, remaining);
            else handlers.delete(key);
        };
    },

    request(type, data, to = 'all', timeoutMs = CONFIG.DEFAULT_TIMEOUT) {
        if (!adapter || destroyed || typeof type !== 'string' || !type.trim()
            || typeof to !== 'string' || !to.trim()) return Promise.resolve(null);

        const timeout = Number.isFinite(timeoutMs)
            ? Math.max(1, Math.min(CONFIG.MAX_TIMEOUT, Math.floor(timeoutMs)))
            : CONFIG.DEFAULT_TIMEOUT;
        const requestId = `${nodeId}-req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

        return new Promise(resolve => {
            const timer = setTimeout(() => {
                pendingRequests.delete(requestId);
                resolve(null);
            }, timeout);

            pendingRequests.set(requestId, { resolve, timer });
            try {
                adapter.send({
                    type: type.trim(),
                    data,
                    from: nodeId,
                    to: to.trim(),
                    requestId
                });
            } catch (error) {
                clearTimeout(timer);
                pendingRequests.delete(requestId);
                console.warn('[BUS] Không thể gửi yêu cầu:', error);
                resolve(null);
            }
        });
    },

    respond(requestId, data, to) {
        return sendResponse(requestId, data, to);
    },

    notifyDataUpdate(id = 'all') {
        return this.publish(MESSAGE_TYPES.DATA_UPDATED, { id });
    },

    async ping() {
        const response = await this.request(
            MESSAGE_TYPES.PING,
            { timestamp: Date.now() },
            'all',
            1000
        );
        return response !== null;
    },

    clearHandlers() {
        handlers.clear();
    },

    destroy() {
        if (destroyed) return;
        destroyed = true;
        handlers.clear();
        pendingRequests.forEach(pending => {
            clearTimeout(pending.timer);
            pending.resolve(null);
        });
        pendingRequests.clear();
        if (adapter) {
            try {
                adapter.close();
            } catch (error) {
                console.warn('[BUS] Lỗi đóng adapter:', error);
            }
        }
    },

    debug() {
        return {
            nodeId,
            adapter: destroyed ? 'closed' : (adapter ? adapter.name : 'none'),
            active: !!adapter && !destroyed,
            handlerTypes: [...handlers.keys()],
            pendingRequests: pendingRequests.size
        };
    }
});

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('beforeunload', () => VDBus.destroy(), { once: true });
}
