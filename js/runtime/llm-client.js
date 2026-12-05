/**
 * Lazy client for the browser-local Mộc model.
 * The module Worker and model are created only after an explicit request.
 */
export class MocAI {
    constructor({
        WorkerClass = globalThis.Worker,
        workerUrl = new URL('./llm.worker.js', import.meta.url)
    } = {}) {
        this.WorkerClass = WorkerClass;
        this.workerUrl = workerUrl;
        this.worker = null;
        this.ready = false;
        this._nextId = 1;
        this._pending = new Map();
        this._initPromise = null;
        this._generationQueue = Promise.resolve();
    }

    init(onProgress) {
        if (this.ready) return Promise.resolve(true);
        if (this._initPromise) return this._initPromise;

        if (typeof this.WorkerClass !== 'function') {
            return Promise.reject(new Error('Trình duyệt này không hỗ trợ Web Worker.'));
        }

        try {
            this.worker = new this.WorkerClass(this.workerUrl, {
                type: 'module',
                name: 'van-hien-moc'
            });
        } catch (error) {
            this.worker = null;
            return Promise.reject(error);
        }

        this.worker.onmessage = event => this._handleMessage(event.data);
        this.worker.onerror = event => {
            const error = new Error(event?.message || 'Mộc Worker gặp lỗi.');
            this._failWorker(error);
        };
        this.worker.onmessageerror = () => {
            this._failWorker(new Error('Không đọc được dữ liệu phản hồi từ Mộc Worker.'));
        };

        const promise = this._request('init', {}, { onProgress })
            .then(() => {
                this.ready = true;
                return true;
            })
            .catch(error => {
                this.ready = false;
                this.worker?.terminate();
                this.worker = null;
                throw error;
            })
            .finally(() => {
                if (this._initPromise === promise) this._initPromise = null;
            });

        this._initPromise = promise;
        return promise;
    }

    /**
     * Generate from one prepared instruction.
     * Backward compatibility: generate(question, contextText, onToken) is accepted;
     * the current RAG contract is generate(instruction, onToken).
     */
    generate(instruction, onTokenOrContext, legacyOnToken) {
        if (!this.ready || !this.worker) {
            return Promise.reject(Object.assign(
                new Error('Mộc chưa sẵn sàng. Hãy khởi tạo mô hình trước.'),
                { code: 'MOC_NOT_READY' }
            ));
        }

        if (typeof instruction !== 'string') {
            return Promise.reject(new TypeError('Yêu cầu của Mộc phải là văn bản.'));
        }
        let finalInstruction = instruction.trim();
        let onToken = typeof onTokenOrContext === 'function'
            ? onTokenOrContext
            : typeof legacyOnToken === 'function' ? legacyOnToken : undefined;

        if (typeof onTokenOrContext === 'string' && onTokenOrContext.trim()) {
            finalInstruction += '\n\nDỮ LIỆU THAM CHIẾU:\n' + onTokenOrContext.trim();
        }

        if (!finalInstruction || finalInstruction.length > 12000) {
            return Promise.reject(new TypeError('Yêu cầu của Mộc phải có nội dung và không vượt quá 12.000 ký tự.'));
        }

        const run = () => this._request(
            'generate',
            { instruction: finalInstruction },
            { onToken }
        );
        const task = this._generationQueue.then(run, run);
        this._generationQueue = task.catch(() => undefined);
        return task;
    }

    _request(type, payload, callbacks = {}) {
        if (!this.worker) return Promise.reject(new Error('Mộc Worker chưa được tạo.'));
        const id = this._nextId++;

        return new Promise((resolve, reject) => {
            this._pending.set(id, {
                resolve,
                reject,
                onProgress: callbacks.onProgress,
                onToken: callbacks.onToken
            });

            try {
                this.worker.postMessage({ id, type, payload });
            } catch (error) {
                this._pending.delete(id);
                reject(error);
            }
        });
    }

    _handleMessage(message) {
        if (!message || typeof message !== 'object' || Array.isArray(message) ||
            !Number.isSafeInteger(message.id)) return;

        const { id, type } = message;
        const pending = this._pending.get(id);
        if (!pending) return;

        const payload = message.payload;
        const rejectProtocol = messageText => {
            this._pending.delete(id);
            pending.reject(Object.assign(new Error(messageText), { code: 'MOC_PROTOCOL_ERROR' }));
        };
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            rejectProtocol('Mộc Worker returned an invalid protocol payload.');
            return;
        }

        if (type === 'progress') {
            try {
                pending.onProgress?.(payload);
            } catch (error) {
                console.warn('[MỘC] Progress callback failed:', error);
            }
            return;
        }

        if (type === 'token') {
            if (typeof payload.piece !== 'string') {
                rejectProtocol('Mộc Worker returned an invalid token event.');
                return;
            }
            try {
                pending.onToken?.(payload.piece);
            } catch (error) {
                // UI callback failures must not cancel the in-flight Worker
                // generation or release the shared queue while the model is busy.
                console.warn('[MỘC] Token callback failed:', error);
            }
            return;
        }

        this._pending.delete(id);
        if (type === 'ready') {
            pending.resolve(true);
        } else if (type === 'done') {
            if (typeof payload.text !== 'string') {
                pending.reject(Object.assign(
                    new Error('Mộc Worker returned an invalid completion event.'),
                    { code: 'MOC_PROTOCOL_ERROR' }
                ));
                return;
            }
            pending.resolve(payload.text);
        } else if (type === 'error') {
            const messageText = typeof payload.message === 'string' && payload.message.trim()
                ? payload.message
                : 'Mộc gặp lỗi khi xử lý.';
            const code = typeof payload.code === 'string' && payload.code.trim()
                ? payload.code
                : 'MOC_RUNTIME_ERROR';
            pending.reject(Object.assign(new Error(messageText), { code }));
        } else {
            pending.reject(Object.assign(
                new Error('Mộc Worker returned an unsupported protocol message.'),
                { code: 'MOC_PROTOCOL_ERROR' }
            ));
        }
    }

    _failWorker(error) {
        this.ready = false;
        for (const pending of this._pending.values()) pending.reject(error);
        this._pending.clear();
        this.worker?.terminate();
        this.worker = null;
        this._initPromise = null;
    }

    dispose() {
        const error = new Error('Mộc đã được đóng.');
        for (const pending of this._pending.values()) pending.reject(error);
        this._pending.clear();
        this.worker?.terminate();
        this.worker = null;
        this.ready = false;
        this._initPromise = null;
    }

    terminate() {
        this.dispose();
    }
}


let sharedMocAI = null;

/**
 * Return the single lazy Mộc client shared by the website's RAG and poem UI.
 * The Worker is still created only when init() is explicitly called.
 */
export function getSharedMocAI() {
    if (!sharedMocAI) sharedMocAI = new MocAI();
    return sharedMocAI;
}
