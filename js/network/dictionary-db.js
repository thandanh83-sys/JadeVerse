import { normalizeRouteText } from '../utils.js';

/**
 * ==========================================================
 * NGỌC THANH — DICTIONARY DATABASE (IndexedDB Engine)
 * Vị trí: js/network/dictionary-db.js
 * Version: 0.0.0 (Validated Import & Transaction Safety)
 * ==========================================================
 * TRIẾT LÝ:
 * - Lưu trữ từ điển lớn (Hán Việt) vào IndexedDB để giải phóng RAM.
 * - Cung cấp API tìm kiếm bất đồng bộ trên chỉ mục normalized.
 * - Mọi thao tác ghi/xóa phải báo lỗi rõ ràng; không để Promise treo.
 * ==========================================================
 */

const DB_NAME = 'vandao_dictionary_db';
const DB_VERSION = 1;
const STORE_NAME = 'han_viet';

let openingDatabase = null;

function transactionFailure(tx, fallbackMessage) {
    return tx?.error || new Error(fallbackMessage);
}

export const DictionaryDB = {
    db: null,

    async init() {
        if (this.db) return this.db;
        if (openingDatabase) return openingDatabase;
        if (typeof indexedDB === 'undefined') {
            throw new Error('Trình duyệt không hỗ trợ IndexedDB.');
        }

        openingDatabase = new Promise((resolve, reject) => {
            let settled = false;
            const fail = error => {
                if (settled) return;
                settled = true;
                reject(error instanceof Error ? error : new Error('Không thể mở cơ sở dữ liệu từ điển.'));
            };

            try {
                const request = indexedDB.open(DB_NAME, DB_VERSION);

                request.onerror = event => fail(event?.target?.error || request.error);
                request.onblocked = () => fail(new Error('Yêu cầu mở IndexedDB bị chặn bởi kết nối khác.'));

                request.onupgradeneeded = event => {
                    const db = event.target.result;
                    if (!db.objectStoreNames.contains(STORE_NAME)) {
                        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                        store.createIndex('normalized', 'normalized', { unique: false });
                    }
                };

                request.onsuccess = event => {
                    const db = event.target.result;
                    if (!db) {
                        fail(new Error('IndexedDB không trả về kết nối hợp lệ.'));
                        return;
                    }

                    this.db = db;
                    db.onversionchange = () => {
                        db.close();
                        if (this.db === db) this.db = null;
                    };

                    if (!settled) {
                        settled = true;
                        resolve(db);
                    }
                };
            } catch (error) {
                fail(error);
            }
        });

        try {
            return await openingDatabase;
        } finally {
            openingDatabase = null;
        }
    },

    async importData(dataObject) {
        if (!dataObject || typeof dataObject !== 'object' || Array.isArray(dataObject)) {
            throw new TypeError('Dữ liệu từ điển phải là một object.');
        }

        const entries = Object.entries(dataObject);
        for (const [keyword, info] of entries) {
            if (!keyword.trim() || !info || typeof info !== 'object' || Array.isArray(info)) {
                throw new TypeError(`Bản ghi từ điển không hợp lệ: "${keyword}".`);
            }
        }

        const db = await this.init();
        return new Promise((resolve, reject) => {
            let settled = false;
            const finishError = error => {
                if (settled) return;
                settled = true;
                reject(error instanceof Error ? error : new Error('Không thể nhập dữ liệu từ điển.'));
            };

            let tx;
            try {
                tx = db.transaction(STORE_NAME, 'readwrite');
                const store = tx.objectStore(STORE_NAME);
                store.clear();

                let count = 0;
                for (const [keyword, info] of entries) {
                    const normalized = normalizeRouteText(
                        typeof info.normalized === 'string' && info.normalized.trim()
                            ? info.normalized
                            : keyword
                    );
                    const record = {
                        id: `han_viet_${keyword}`,
                        keyword,
                        normalized,
                        mean: typeof info.mean === 'string' ? info.mean : '',
                        vol: typeof info.vol === 'string' ? info.vol : '',
                        sec: typeof info.sec === 'string' ? info.sec : ''
                    };
                    store.put(record);
                    count++;
                }

                tx.oncomplete = () => {
                    if (settled) return;
                    settled = true;
                    resolve(count);
                };
                tx.onerror = () => finishError(transactionFailure(tx, 'Lỗi giao dịch khi nhập từ điển.'));
                tx.onabort = () => finishError(transactionFailure(tx, 'Giao dịch nhập từ điển đã bị hủy.'));
            } catch (error) {
                try { tx?.abort(); } catch (_) {}
                finishError(error);
            }
        });
    },

    async getExact(normalizedKeyword) {
        if (typeof normalizedKeyword !== 'string' || !normalizedKeyword.trim()) return null;
        const normalizedQuery = normalizeRouteText(normalizedKeyword);
        if (!normalizedQuery) return null;
        const db = await this.init();
        return new Promise((resolve, reject) => {
            let tx;
            try {
                tx = db.transaction(STORE_NAME, 'readonly');
                const index = tx.objectStore(STORE_NAME).index('normalized');
                const request = index.getAll(normalizedQuery);

                request.onsuccess = () => {
                    const matches = Array.isArray(request.result) ? request.result : [];
                    if (matches.length > 0) {
                        resolve(matches[0]);
                        return;
                    }

                    // Older IndexedDB entries may contain accent-preserving
                    // normalized values from releases before normalizeRouteText.
                    const cursorRequest = tx.objectStore(STORE_NAME).openCursor();
                    cursorRequest.onsuccess = event => {
                        const cursor = event?.target?.result;
                        if (!cursor) {
                            resolve(null);
                            return;
                        }
                        const item = cursor.value;
                        const stored = normalizeRouteText(item?.normalized || item?.keyword || '');
                        if (stored === normalizedQuery) {
                            resolve(item);
                            return;
                        }
                        cursor.continue();
                    };
                    cursorRequest.onerror = event => reject(event?.target?.error || cursorRequest.error || transactionFailure(tx, 'Không thể tra từ điển.'));
                };
                request.onerror = event => reject(event?.target?.error || request.error || transactionFailure(tx, 'Không thể tra từ điển.'));
                tx.onabort = event => reject(event?.target?.error || transactionFailure(tx, 'Giao dịch tra từ điển đã bị hủy.'));
            } catch (error) {
                reject(error);
            }
        });
    },

    async searchPartial(queryNormalized, limit = 5) {
        if (typeof queryNormalized !== 'string' || !queryNormalized.trim()) return [];
        if (Number.isFinite(limit) && limit <= 0) return [];
        const safeLimit = Number.isFinite(limit)
            ? Math.max(1, Math.min(50, Math.floor(limit)))
            : 5;
        const query = normalizeRouteText(queryNormalized);
        if (!query) return [];
        const db = await this.init();

        return new Promise((resolve, reject) => {
            let tx;
            try {
                tx = db.transaction(STORE_NAME, 'readonly');
                const store = tx.objectStore(STORE_NAME);
                const results = [];
                const request = store.openCursor();

                request.onsuccess = event => {
                    const cursor = event?.target?.result;
                    if (!cursor || results.length >= safeLimit) {
                        resolve(results);
                        return;
                    }

                    const item = cursor.value;
                    const normalized = normalizeRouteText(item?.normalized || item?.keyword || '');
                    if (normalized && (normalized.includes(query) || query.includes(normalized))) {
                        results.push(item);
                    }
                    cursor.continue();
                };
                request.onerror = event => reject(event?.target?.error || request.error || transactionFailure(tx, 'Không thể tìm trong từ điển.'));
                tx.onabort = event => reject(event?.target?.error || transactionFailure(tx, 'Giao dịch tìm từ điển đã bị hủy.'));
            } catch (error) {
                reject(error);
            }
        });
    },

    async count() {
        const db = await this.init();
        return new Promise((resolve, reject) => {
            let tx;
            try {
                tx = db.transaction(STORE_NAME, 'readonly');
                const request = tx.objectStore(STORE_NAME).count();
                request.onsuccess = () => resolve(Number.isFinite(request.result) ? request.result : 0);
                request.onerror = event => reject(event?.target?.error || request.error || transactionFailure(tx, 'Không thể đếm dữ liệu từ điển.'));
                tx.onabort = event => reject(event?.target?.error || transactionFailure(tx, 'Giao dịch đếm từ điển đã bị hủy.'));
            } catch (error) {
                reject(error);
            }
        });
    },

    async clear() {
        const db = await this.init();
        return new Promise((resolve, reject) => {
            let tx;
            try {
                tx = db.transaction(STORE_NAME, 'readwrite');
                tx.objectStore(STORE_NAME).clear();
                tx.oncomplete = () => resolve();
                tx.onerror = event => reject(event?.target?.error || transactionFailure(tx, 'Không thể xóa dữ liệu từ điển.'));
                tx.onabort = event => reject(event?.target?.error || transactionFailure(tx, 'Giao dịch xóa từ điển đã bị hủy.'));
            } catch (error) {
                reject(error);
            }
        });
    }
};
