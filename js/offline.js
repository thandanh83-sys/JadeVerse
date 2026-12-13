/**
 * ==========================================================
 * NGỌC THANH - OFFLINE MODULE (js/offline.js)
 * Vị trí: js/offline.js
 * Version: 0.0.0 (Offline Delta Strategy + Safe Clear)
 * ==========================================================
 * TRIẾT LÝ:
 * - KHÔNG tải toàn bộ hàng ngàn file (tránh đầybộ nhớ).
 * - Chỉ tải "Kho lõi" (Core Data): Index, Từ điển, Lý thuyết.
 * - Áp dụng Delta Update: Chỉ tải file có mã hash thay đổi.
 * - Tự động nạp han-viet.json vào IndexedDB để giải phóng RAM.
 * - [v0.0.0] Hàm clearOfflineData xóa sạch Tủ Sách nhưng GIỮ LẠI
 *   cài đặt cá nhân (Theme, Draft).
 * ==========================================================
 */

import { APP_DATA } from './config.js';
import { DictionaryDB } from './network/dictionary-db.js';

// ==========================================================
// PHẦN 1: STATE & CẤU HÌNH
// ==========================================================
let isDownloading = false;
let isCancelled = false;

const CACHE_NAME = 'jadeverse-core-v0.0.3';
const VERSION_URL = './data/manifests/data-version.json';
const APP_BASE_URL = new URL('../', import.meta.url);

function normalizeLocalAssetPath(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    const raw = value.trim();
    if (raw !== value || raw.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
    let decodedPath;
    try {
        decodedPath = decodeURIComponent(raw.split(/[?#]/, 1)[0]);
    } catch {
        return null;
    }
    const backslash = String.fromCharCode(92);
    if (decodedPath.startsWith('/') || decodedPath.includes(backslash)
        || decodedPath.split('/').some(segment => segment === '..')) return null;
    try {
        const url = new URL(raw, APP_BASE_URL);
        if (url.origin !== APP_BASE_URL.origin || !url.pathname.startsWith(APP_BASE_URL.pathname)) return null;
        return raw;
    } catch {
        return null;
    }
}

export function isSafeOfflineAssetUrl(value) {
    return normalizeLocalAssetPath(value) !== null;
}
const LOCAL_VERSION_KEY = 'vandao_core_version';

const CONFIG = Object.freeze({
    BATCH_SIZE: 5,
    RETRY_PER_FILE: 2,
    RETRY_DELAY: 500,
    YIELD_DELAY: 50,
    TIMEOUT: 8000
});

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function calculateGitBlobSha1(response) {
    if (!globalThis.crypto?.subtle || typeof TextEncoder === 'undefined') {
        throw new Error('Không thể xác minh SHA-1 của dữ liệu trong môi trường này.');
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const header = new TextEncoder().encode(`blob ${bytes.byteLength}\0`);
    const payload = new Uint8Array(header.byteLength + bytes.byteLength);
    payload.set(header, 0);
    payload.set(bytes, header.byteLength);
    const digest = await globalThis.crypto.subtle.digest('SHA-1', payload);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function fetchWithRetry(url, attempts = CONFIG.RETRY_PER_FILE, options = {}) {
    for (let i = 0; i <= attempts; i++) {
        let timer = null;
        try {
            const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
            if (controller) timer = setTimeout(() => controller.abort(), CONFIG.TIMEOUT);
            const res = await fetch(url, { ...options, ...(controller ? { signal: controller.signal } : {}) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res;
        } catch (err) {
            if (i === attempts) return null;
            await sleep(CONFIG.RETRY_DELAY * (i + 1));
        } finally {
            if (timer !== null) clearTimeout(timer);
        }
    }
    return null;
}

// ==========================================================
// PHẦN 2: STORAGE CHECK & CLEAR (SAFE CLEAR - v0.0.0)
// ==========================================================
export async function checkStorageSize() {
    const storageText = document.getElementById('settings-storage-text');
    if (!navigator.storage || !navigator.storage.estimate) {
        if (storageText) storageText.textContent = "Không hỗ trợ";
        return null;
    }

    try {
        const estimate = await navigator.storage.estimate();
        const usedMB = (estimate.usage / (1024 * 1024)).toFixed(2);
        const percent = ((estimate.usage / estimate.quota) * 100).toFixed(1);

        if (storageText) {
            storageText.textContent = `Đã dùng: ${usedMB} MB (${percent}%)`;
            storageText.title = `Tổng dung lượng khả dụng: ${(estimate.quota / (1024 * 1024)).toFixed(0)} MB`;
        }
        return { used: estimate.usage, quota: estimate.quota };
    } catch (err) {
        return null;
    }
}

/**
 * XÓA TỦ SÁCH OFFLINE (Safe Clear)
 *
 * Chỉ xóa kho dữ liệu do người dùng tải về (jadeverse-core-*), từ điển
 * IndexedDB và dấu phiên bản. Giữ cache static/html/data/runtime của
 * Service Worker để ứng dụng vẫn có thể mở và vận hành khi mất mạng.
 *
 * Nếu IndexedDB không xóa được, không xóa cache và không báo thành công.
 */
export async function clearOfflineData() {
    if (typeof window === 'undefined' || !('caches' in window)) {
        console.warn("[OFFLINE] Trình duyệt không hỗ trợ Cache API.");
        return false;
    }

    try {
        // Xóa từ điển trước. Nếu giao dịch IndexedDB lỗi, giữ nguyên cache
        // và version marker để tránh trạng thái xóa dở nhưng báo thành công.
        const dictCount = await DictionaryDB.count();
        await DictionaryDB.clear();
        console.log(`[OFFLINE] Đã xóa IndexedDB (${dictCount} từ Hán Việt).`);

        // Chỉ xóa cache dữ liệu người dùng tải về; giữ cache ứng dụng của SW.
        const cacheNames = await caches.keys();
        const offlineCaches = cacheNames.filter(name => name.startsWith('jadeverse-core-'));
        if (offlineCaches.length > 0) {
            await Promise.all(offlineCaches.map(name => caches.delete(name)));
            console.log(`[OFFLINE] Đã xóa ${offlineCaches.length} cache dữ liệu:`, offlineCaches);
        }

        // Chỉ xóa dấu phiên bản sau khi IndexedDB và cache đã xử lý thành công.
        localStorage.removeItem(LOCAL_VERSION_KEY);
        console.log("[OFFLINE] Đã xóa dấu vết Version.");

        await checkStorageSize();
        return true;
    } catch (error) {
        console.error("[OFFLINE] Lỗi khi xóa dữ liệu Offline:", error);
        return false;
    }
}

// ==========================================================
// PHẦN 3: DELTA UPDATE LOGIC (CHỈ TẢI FILE THAY ĐỔI)
// ==========================================================
async function getFilesToDownload() {
    const res = await fetchWithRetry(VERSION_URL, CONFIG.RETRY_PER_FILE, { cache: 'no-store' });
    if (!res) throw new Error('Không thể tải data-version.json sau các lần thử.');
    if (!res.ok) throw new Error('Không thể tải data-version.json');
    const serverManifest = await res.json();
    if (!serverManifest || !serverManifest.files || typeof serverManifest.files !== 'object' || Array.isArray(serverManifest.files)
        || serverManifest.hashAlgorithm !== 'git-blob-sha1') {
        throw new Error('Manifest dữ liệu không hợp lệ hoặc dùng thuật toán hash không được hỗ trợ.');
    }

    let localManifest = { files: {} };
    try {
        const saved = localStorage.getItem(LOCAL_VERSION_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed && parsed.files && typeof parsed.files === 'object' && !Array.isArray(parsed.files)) {
                localManifest = parsed;
            }
        }
    } catch (e) {}

    const queue = [];
    const invalidPaths = [];
    const invalidHashes = [];
    const cache = await caches.open(CACHE_NAME);

    for (const [url, hash] of Object.entries(serverManifest.files)) {
        if (typeof hash !== 'string' || !/^[a-f0-9]{40}$/i.test(hash)) {
            invalidHashes.push(String(url).slice(0, 120));
            continue;
        }
        const safeUrl = normalizeLocalAssetPath(url);
        if (!safeUrl) {
            invalidPaths.push(String(url).slice(0, 120));
            continue;
        }
        const localHash = localManifest.files[url];
        // Cache API keys must be canonical same-origin URLs. Fetch accepts
        // relative paths, but normalizing here avoids browser-dependent cache
        // writes and ensures match()/put() use the identical key.
        const cacheUrl = new URL(safeUrl, APP_BASE_URL).href;
        const cachedResponse = await cache.match(cacheUrl);
        let cacheEntryVerified = false;
        if (cachedResponse?.ok && hash === localHash) {
            try {
                cacheEntryVerified = await calculateGitBlobSha1(cachedResponse.clone()) === hash;
            } catch {
                cacheEntryVerified = false;
            }
        }
        if (hash !== localHash || !cacheEntryVerified) queue.push({ url: cacheUrl, hash });
    }

    if (invalidPaths.length || invalidHashes.length) {
        const details = [
            ...(invalidPaths.length ? [`đường dẫn: ${invalidPaths.join(', ')}`] : []),
            ...(invalidHashes.length ? [`hash: ${invalidHashes.join(', ')}`] : [])
        ];
        throw new Error(`Manifest chứa dữ liệu không hợp lệ (${details.join('; ')}).`);
    }
    return { queue, serverManifest };
}

// ==========================================================
// PHẦN 4: DOWNLOAD ALL (CHỈ TẢI KHO LÕI + CACHE THỦ CÔNG)
// ==========================================================
export async function downloadAllOffline(progressCallback) {
    if (isDownloading) return { success: false, message: 'Đang tải dữ liệu...' };

    isDownloading = true;
    isCancelled = false;

    try {
        const { queue, serverManifest } = await getFilesToDownload();
        const totalFiles = queue.length;

        if (totalFiles === 0) {
            localStorage.setItem(LOCAL_VERSION_KEY, JSON.stringify(serverManifest));
            return {
                success: true,
                status: 'up-to-date',
                total: 0,
                completed: 0,
                failed: 0,
                message: 'Dữ liệu đã là mới nhất.'
            };
        }

        const cache = await caches.open(CACHE_NAME);
        let completedFiles = 0;
        let failedFiles = 0;

        for (let i = 0; i < totalFiles; i += CONFIG.BATCH_SIZE) {
            if (isCancelled) break;

            const batch = queue.slice(i, i + CONFIG.BATCH_SIZE);
            let batchSuccess = 0;

            const batchResults = await Promise.allSettled(
                batch.map(async (item) => {
                    const res = await fetchWithRetry(item.url, CONFIG.RETRY_PER_FILE);
                    if (!res || !res.ok) throw new Error(`Không tải được ${item.url}`);
                    const actualHash = await calculateGitBlobSha1(res.clone());
                    if (actualHash !== item.hash) {
                        throw new Error(`Sai SHA-1 Git blob cho ${item.url}: mong đợi ${item.hash}, nhận ${actualHash}`);
                    }
                    await cache.put(item.url, res.clone());

                    // XỬ LÝ ĐẶC BIỆT CHO TỪ ĐIỂN HÁN VIỆT
                    if (item.url.includes('han-viet.json')) {
                        try {
                            const jsonData = await res.clone().json();
                            const flatData = jsonData.hanViet || jsonData;
                            await DictionaryDB.importData(flatData);
                            console.log('[OFFLINE] Đã nạp từ điển Hán Việt vào IndexedDB.');
                        } catch (e) {
                            console.error('[OFFLINE] Lỗi nạp Hán Việt vào DB:', e);
                            // The version marker must remain unchanged when the
                            // dictionary cache is not actually usable. Otherwise
                            // the same hash would be skipped on the next download.
                            throw new Error('Không thể nhập từ điển Hán Việt vào IndexedDB.', { cause: e });
                        }
                    }

                    batchSuccess++;
                    return item;
                })
            );
            failedFiles += batchResults.filter(result => result.status === 'rejected').length;

            completedFiles += batchSuccess;
            const processedFiles = Math.min(i + batch.length, totalFiles);
            const percent = Math.round((processedFiles / totalFiles) * 100);

            if (typeof progressCallback === 'function') {
                try {
                    progressCallback(percent, completedFiles, totalFiles, failedFiles);
                } catch (callbackError) {
                    console.warn('[OFFLINE] Callback tiến trình bị lỗi:', callbackError);
                }
            }

            await sleep(CONFIG.YIELD_DELAY);
        }

        if (failedFiles === 0 && !isCancelled) {
            localStorage.setItem(LOCAL_VERSION_KEY, JSON.stringify(serverManifest));
        }

        const status = isCancelled ? 'cancelled' : (failedFiles > 0 ? (completedFiles > 0 ? 'partial' : 'failed') : 'completed');
        return {
            success: status === 'completed',
            status,
            total: totalFiles,
            completed: completedFiles,
            failed: failedFiles,
            message: status === 'completed'
                ? `Hoàn tất ${completedFiles} file mới.`
                : status === 'cancelled'
                    ? `Đã hủy. Hoàn thành ${completedFiles}/${totalFiles}; lỗi ${failedFiles} file.`
                    : `Tải chưa hoàn tất: ${completedFiles}/${totalFiles} thành công, ${failedFiles} lỗi.`
        };

    } catch (error) {
        return { success: false, message: `Lỗi: ${error.message}` };
    } finally {
        isDownloading = false;
        isCancelled = false;
        await checkStorageSize();
    }
}

export function cancelDownload() {
    if (isDownloading) isCancelled = true;
}

export function isDownloadingNow() {
    return isDownloading;
}
