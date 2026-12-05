/**
 * Cầu nối giao tiếp với Mộc Worker (Tích hợp Heartbeat)
 */
export class MocAI {
    constructor() {
        this.worker = null;
        this.ready = false;
        this._nextId = 1;
        this._pending = new Map();
        this._initPromise = null;
        this._heartbeatInterval = null;
    }

    init(onProgress) {
        if (this.ready) return Promise.resolve(true);
        if (this._initPromise) return this._initPromise;

        this.worker = new Worker(new URL('./llm.worker.js', import.meta.url), {
            type: 'module',
            name: 'moc-worker'
        });

        this.worker.onmessage = (event) => this._handleMessage(event.data);
        this.worker.onerror = (err) => console.error('[MỘC WORKER LỖI]', err);

        this._initPromise = this._request('init', {}, { onProgress })
            .then(() => {
                this.ready = true;
                this._startHeartbeat(); // Bắt đầu nhịp tim
                return true;
            })
            .finally(() => {
                this._initPromise = null;
            });

        return this._initPromise;
    }

    _startHeartbeat() {
        if (this._heartbeatInterval) clearInterval(this._heartbeatInterval);
        // Gửi tín hiệu mỗi 20s để giữ Worker không bị kill
        this._heartbeatInterval = setInterval(() => {
            if (this.worker && this.ready) {
                this.worker.postMessage({ type: 'keep-alive' });
            }
        }, 20000);
    }

    generate(instruction, onToken) {
        if (!this.ready) return Promise.reject(new Error('Mộc chưa sẵn sàng.'));
        return this._request('generate', { instruction }, { onToken });
    }

    _request(type, payload, callbacks = {}) {
        const id = this._nextId++;
        return new Promise((resolve, reject) => {
            this._pending.set(id, { resolve, reject, ...callbacks });
            this.worker.postMessage({ id, type, payload });
        });
    }

    _handleMessage(msg) {
        const { id, type, payload } = msg;
        
        if (type === 'pong') return; // Bỏ qua phản hồi nhịp tim

        const pending = this._pending.get(id);
        if (!pending) return;

        if (type === 'progress') {
            if (pending.onProgress) pending.onProgress(payload);
            return;
        }

        if (type === 'token') {
            if (pending.onToken) pending.onToken(payload.piece);
            return;
        }

        this._pending.delete(id);
        if (type === 'ready') pending.resolve(true);
        else if (type === 'done') pending.resolve(payload.text);
        else if (type === 'error') pending.reject(new Error(payload.message));
    }
}

let sharedMocInstance = null;
export function getSharedMocAI() {
    if (!sharedMocInstance) sharedMocInstance = new MocAI();
    return sharedMocInstance;
}
