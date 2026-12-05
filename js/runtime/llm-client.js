/**
 * Cầu nối Mộc Worker — Cơ chế "Latest Wins" (Hủy yêu cầu cũ, chỉ chạy cái mới)
 */
export class MocAI {
    constructor() {
        this.worker = null;
        this.ready = false;
        this._nextId = 1;
        this._pending = new Map();
        this._initPromise = null;
        this._heartbeatInterval = null;
        this._currentGenId = 0; // ID của generation mới nhất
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
                this._startHeartbeat();
                return true;
            })
            .finally(() => {
                this._initPromise = null;
            });

        return this._initPromise;
    }

    _startHeartbeat() {
        if (this._heartbeatInterval) clearInterval(this._heartbeatInterval);
        this._heartbeatInterval = setInterval(() => {
            if (this.worker && this.ready) {
                this.worker.postMessage({ type: 'keep-alive' });
            }
        }, 20000);
    }

    /**
     * Generate với cơ chế "Latest Wins":
     * - Mỗi lần gọi tăng genId
     * - Yêu cầu cũ tự động bị worker dừng
     * - Token từ yêu cầu cũ bị bỏ qua (không chạy onToken)
     * @returns {Promise<string|null>} Chữ đầy đủ, hoặc null nếu bị hủy
     */
    generate(instruction, onToken) {
        if (!this.ready) return Promise.reject(new Error('Mộc chưa sẵn sàng.'));
        
        // Tăng generation ID — yêu cầu cũ sẽ tự động bị đánh dấu hủy
        const myGenId = ++this._currentGenId;
        
        // Wrapper onToken — chỉ nhận token nếu vẫn là gen mới nhất
        const safeOnToken = (piece) => {
            if (this._currentGenId === myGenId && onToken) {
                onToken(piece);
            }
        };
        
        return this._request(
            'generate', 
            { instruction, genId: myGenId }, 
            { onToken: safeOnToken, genId: myGenId }
        ).catch(err => {
            if (err.code === 'MOC_CANCELLED') {
                return null; // Bị hủy → trả null
            }
            throw err;
        });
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
        
        if (type === 'pong') return;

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
        
        if (type === 'ready') {
            pending.resolve(true);
        } else if (type === 'done') {
            pending.resolve(payload.text);
        } else if (type === 'error') {
            const err = new Error(payload.message || 'Lỗi không xác định');
            err.code = payload.code || 'MOC_RUNTIME_ERROR';
            pending.reject(err);
        }
    }
}

let sharedMocInstance = null;
export function getSharedMocAI() {
    if (!sharedMocInstance) sharedMocInstance = new MocAI();
    return sharedMocInstance;
}
