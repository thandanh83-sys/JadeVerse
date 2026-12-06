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
        this._currentGenId = 0; // Bộ đếm ID generation duy nhất.
        this._generationQueue = [];
        this._activeGeneration = null;
        this._latestGenerationByContext = new Map();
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
     * Sinh văn bản theo context.
     * - Cùng context: Latest Wins, yêu cầu mới thay yêu cầu cũ.
     * - Khác context: xếp hàng, không hủy generation đang chạy.
     * - Một Worker/Wllama engine chỉ chạy một generation tại một thời điểm.
    /**
     * SỬA: Nhận thêm systemPrompt để inject style
     * @param {string} instruction - Prompt người dùng
     * @param {function} onToken - Callback token
     * @param {string} context - 'rag' | 'fate' | 'default' (tránh xung đột)
     * @param {string} systemPrompt - System prompt tùy chỉnh (từ moc-style.js)
    */
    generate(instruction, onToken, context = 'default', systemPrompt = null) {
        if (!this.ready) return Promise.reject(new Error('Mộc chưa sẵn sàng.'));
    
        const myGenId = ++this._currentGenId;
        const safeOnToken = (piece) => {
            if (this._currentGenId === myGenId && onToken) onToken(piece);
        };
    
        return this._request(
            'generate', 
            { instruction, genId: myGenId, systemPrompt },  // ← Gửi systemPrompt
            { onToken: safeOnToken, genId: myGenId }
        ).catch(err => {
            if (err.code === 'MOC_CANCELLED') return null;
            throw err;
        });
    }

        // Hủy các yêu cầu cùng context còn đang chờ; context khác được giữ nguyên.
        for (let index = this._generationQueue.length - 1; index >= 0; index--) {
            const queued = this._generationQueue[index];
            if (queued.context !== contextKey) continue;
            this._generationQueue.splice(index, 1);
            queued.cancelled = true;
            queued.resolve(null);
        }

        // Chỉ gửi tín hiệu hủy nếu generation đang chạy thuộc cùng context.
        const active = this._activeGeneration;
        if (active && active.context === contextKey) {
            active.cancelled = true;
            try {
                this.worker?.postMessage({
                    type: 'cancel',
                    payload: { genId: active.genId, context: active.context }
                });
            } catch (error) {
                console.warn('[MỘC] Không gửi được tín hiệu hủy generation:', error);
            }
        }

        return new Promise((resolve, reject) => {
            this._generationQueue.push({
                instruction,
                onToken,
                context: contextKey,
                genId,
                resolve,
                reject,
                cancelled: false
            });
            this._pumpGenerationQueue();
        });
    }

    _pumpGenerationQueue() {
        if (!this.ready || !this.worker || this._activeGeneration) return;

        const job = this._generationQueue.shift();
        if (!job) return;

        if (job.cancelled || this._latestGenerationByContext.get(job.context) !== job.genId) {
            job.resolve(null);
            this._pumpGenerationQueue();
            return;
        }

        this._activeGeneration = job;
        const safeOnToken = (piece) => {
            const isLatestInContext =
                this._latestGenerationByContext.get(job.context) === job.genId;
            if (!job.cancelled && isLatestInContext) job.onToken?.(piece);
        };

        this._request(
            'generate',
            { instruction: job.instruction, genId: job.genId, context: job.context },
            { onToken: safeOnToken, genId: job.genId, context: job.context }
        )
            .then((result) => job.resolve(job.cancelled ? null : result))
            .catch((error) => {
                if (error?.code === 'MOC_CANCELLED') job.resolve(null);
                else job.reject(error);
            })
            .finally(() => {
                if (this._activeGeneration === job) this._activeGeneration = null;
                this._pumpGenerationQueue();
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
