/**
 * ==========================================================
 * JADEVERSE — SERVICE WORKER
 * Vị trí: sw.js
 * App version: 0.0.2; static cache revision: v0.0.13.
 * ==========================================================
 *
 * TRIẾT LÝ THIẾT KẾ (DESIGN PHILOSOPHY):
 *
 * 1. TĨNH TẠI & TỐI GIẢN (Minimal & Still):
 *    - Không precache ảnh nặng (jpg, png) hay từ điển lớn để tối ưu dung lượng.
 *    - Chỉ cache những gì cốt lõi nhất để trang web tải lên tức thì.
 *    - Cache các tài nguyên tĩnh cần thiết của website.
 *
 * 2. TỰ ĐỘNG DỌN DẸP (Auto-Cleanup):
 *    - Khi activate, tự động xóa sạch mọi cache cũ không thuộc phiên bản hiện tại.
 *    - Đảm bảo không bao giờ bị kẹt file JS/CSS cũ.
 *
 * 3. FAIL-SAFE (Chống sập):
 *    - Dùng Promise.allSettled khi cài đặt.
 *    - Nếu 1 file lỗi 404, các file khác vẫn được cache bình thường.
 *
 * 4. OFFLINE-FIRST (Ưu tiên offline):
 *    - Hỗ trợ tải toàn bộ dữ liệu qua DOWNLOAD_BATCH.
 *    - Có trang Offline HTML dự phòng mang đậm phong cách Bạch Ngọc.
 *
 * 5. KHÔNG CHẤM ĐIỂM:
 *    - Service Worker chỉ quan tâm cache.
 *    - Không có logic chấm điểm, không có xếp hạng.
 *    - Offline HTML mang triết lý JadeVerse: "Vạn vật đều vô thường, chỉ có tâm là ở lại."
 * ==========================================================
 */

'use strict';

// =====================================================================
// I. KHAI BÁO PHIÊN BẢN (BẮT BUỘC ĐỔI MỖI KHI SỬA CODE)
// =====================================================================
const CACHE_VERSION = 'v0.0.14';
const PRECACHE_CONCURRENCY = 8;
// These browser-runtime entry points are required even if a generated manifest
// is stale or omits a nested module. Install must fail closed if any cannot cache.
const CRITICAL_PRECACHE_ASSETS = Object.freeze([
    './index.html',
    './graph3d.html',
    './css/graph3d.css',
    './js/graph3d.js',
    './js/graph3d-ui.js',
    './js/graph3d-moc-data.js',
    './js/config.js',
    './js/ai.js',
    './js/main.js',
    './js/ai/moc-master.js',
    './js/runtime/agentic-rag.js',
    './js/runtime/rag-engine.js',
    './js/network/data-hub.js'
]);

const STATIC_CACHE  = `jadeverse-static-${CACHE_VERSION}`;
const HTML_CACHE    = `jadeverse-html-${CACHE_VERSION}`;
const DATA_CACHE    = `jadeverse-data-${CACHE_VERSION}`;
const RUNTIME_CACHE = `jadeverse-runtime-${CACHE_VERSION}`;
const OFFLINE_CACHE = 'jadeverse-core-v0.0.3';

const NETWORK_TIMEOUT = 4000; // 4 giây
const MANIFEST_URL = './data/manifests/static-assets.json';
const APP_BASE_URL = new URL('./', self.location.href);

function resolveLocalAssetUrl(value) {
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
        if (url.origin !== self.location.origin || !url.pathname.startsWith(APP_BASE_URL.pathname)) return null;
        return url.href;
    } catch {
        return null;
    }
}

// =====================================================================
// II. GIAO DIỆN OFFLINE (Khi mất mạng hoàn toàn) — Bạch Ngọc Style
// =====================================================================
const OFFLINE_HTML = `
<!DOCTYPE html>
<html lang="vi">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>JadeVerse — Tĩnh Tại</title>
    <style>
        body {
            background-color: #f7fcf9;
            color: #112a20;
            font-family: 'Times New Roman', Times, serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            text-align: center;
            background-image: radial-gradient(circle at center, #ffffff 0%, #f7fcf9 100%);
        }
        .container {
            padding: 40px;
            max-width: 500px;
        }
        h1 {
            color: #2e8b57;
            font-size: 2.5rem;
            margin-bottom: 20px;
            font-style: italic;
            font-family: 'Alex Brush', cursive, serif;
            font-weight: 400;
        }
        p {
            color: #4a6b5d;
            font-size: 1.1rem;
            line-height: 1.8;
            margin-bottom: 30px;
            font-style: italic;
        }
        .philosophy {
            margin-top: 40px;
            padding-top: 20px;
            border-top: 1px dashed rgba(46, 139, 87, 0.3);
            font-size: 0.9rem;
            color: #c9a96e;
            font-style: italic;
        }
        button {
            background: transparent;
            border: 1px solid #2e8b57;
            color: #1a5232;
            padding: 10px 24px;
            border-radius: 30px;
            font-family: inherit;
            font-size: 1rem;
            cursor: pointer;
            transition: all 0.3s;
        }
        button:hover {
            background: #2e8b57;
            color: #fff;
            box-shadow: 0 4px 15px rgba(46, 139, 87, 0.3);
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>Vạn vật đều vô thường</h1>
        <p>
            Duyên chưa tụ, mạng chưa thông.<br>
            Nhưng tri thức JadeVerse vẫn luôn ở đây cùng bạn.<br>
            Hãy kiểm tra kết nối và thử lại.
        </p>
        <button onclick="window.location.reload()">Kết nối lại</button>
        <div class="philosophy">
            "Không chấm điểm văn chương.<br>
            Mỗi bài thơ đều có hồn, nét đẹp riêng."
        </div>
    </div>
</body>
</html>
`;

// =====================================================================
// III. DANH SÁCH DỰ PHÒNG (Chỉ dùng khi Manifest bị lỗi 404)
// =====================================================================
// Đây là "lưới an toàn" — nếu static-assets.json không tải được,
// Service Worker vẫn biết các file cốt lõi để cache.
// Danh sách tài nguyên lõi được quản lý trong static-assets.json.
// =====================================================================
const FALLBACK_ASSETS = [
    './',
    './index.html',
    './graph3d.html',
    './manifest.json',
    './css/graph3d.css',

    // ---- CSS ----
    './css/variables.css',
    './css/base.css',
    './css/components.css',
    './css/layouts.css',
    './css/reader.css',
    './css/literature-games.css',

    // ---- JS Core ----
    './js/config.js',
    './js/utils.js',
    './js/search.js',
    './js/render.js',
    './js/router.js',
    './js/offline.js',
    './js/audit.js',
    './js/ask-dao.js',
    './js/main.js',
    './js/graph3d.js',
    './js/graph3d-ui.js',
    './js/graph3d-moc-data.js',
    './js/ai.js',

    // ---- JS AI (Core) ----
    './js/ai/core.js',
    './js/ai/math-utils.js',
    './js/ai/work-policy.js',
    './js/ai/nlp-tools.js',
    './js/ai/input-ai.js',
    './js/ai/moc-master.js',
    './js/ai/ai-ecosystem.js',
    './js/ai/moc-hybrid.js',
    './js/ai/moc-style.js',
    './js/ai/input-understanding.js',
    './js/ai/language-adaptation.js',
    './js/ai/output-ai.js',
    './js/ai/html-sanitizer.js',
    './js/ai/smart-input-parser.js',
    './js/ai/literary-engine.js',
    './js/ai/memory-engine.js',
    './js/ai/identity.js',
    './js/ai/dialogue-engine.js',
    './js/ai/skills-engine.js',

    // ---- Nested task adapters and native skills (offline fallback) ----
    './js/ai/answer-format.js',
    './js/ai/capabilities/tasks/analyze-work.js',
    './js/ai/capabilities/tasks/compare-entities.js',
    './js/ai/capabilities/tasks/define-genre.js',
    './js/ai/capabilities/tasks/define-term.js',
    './js/ai/capabilities/tasks/explain-allusion.js',
    './js/ai/capabilities/tasks/explain-symbol.js',
    './js/ai/capabilities/tasks/explore.js',
    './js/ai/capabilities/tasks/extract-symbols.js',    './js/ai/capabilities/tasks/exact-binomial-probability.js',
    './js/ai/capabilities/tasks/program-architecture.js',
    './js/ai/capabilities/tasks/review-code-diff.js',
    './js/ai/capabilities/tasks/map-code-dependencies.js',
    './js/ai/capabilities/tasks/audit-code-security.js',
    './js/ai/capabilities/tasks/evaluate-expression.js',
    './js/ai/capabilities/tasks/simulate-math.js',
    './js/ai/capabilities/tasks/build-chart.js',
    './js/ai/capabilities/tasks/build-dashboard.js',
    './js/ai/capabilities/tasks/find-author-info.js',
    './js/ai/capabilities/tasks/find-author-of.js',
    './js/ai/capabilities/tasks/find-authors-by-era.js',
    './js/ai/capabilities/tasks/find-authors-by-nationality.js',
    './js/ai/capabilities/tasks/find-authors-by-style.js',
    './js/ai/capabilities/tasks/find-common-thread.js',
    './js/ai/capabilities/tasks/find-related.js',
    './js/ai/capabilities/tasks/find-works-by-era.js',
    './js/ai/capabilities/tasks/fortune.js',
    './js/ai/capabilities/tasks/get-character-info.js',
    './js/ai/capabilities/tasks/get-historical-context.js',
    './js/ai/capabilities/tasks/get-work-info.js',
    './js/ai/capabilities/tasks/index.js',
    './js/ai/capabilities/tasks/list-author-works.js',
    './js/ai/capabilities/tasks/open-depth.js',
    './js/ai/capabilities/tasks/praise-work.js',
    './js/ai/capabilities/tasks/quick-literary-comment.js',
    './js/ai/capabilities/tasks/recommend.js',
    './js/ai/capabilities/tasks/search.js',
    './js/ai/capabilities/tasks/summarize-work.js',
    './js/ai/capabilities/tasks/translate-work.js',
    './js/ai/native-skills/a11y-audit.js',
    './js/ai/native-skills/progress-reporting.js',
    './js/ai/native-skills/workflow-toolkit.js',

    // ---- Contemplative Engine ----
    './js/ai/contemplative-engine.js',

    // ---- Insight Validator ----
    './js/ai/validators/insight-validator.js',

    // ---- JS NLP ----
    './js/ai/nlp/entity-extractor.js',
    './js/ai/nlp/intent-definitions.js',
    './js/ai/nlp/language-signals.js',

    // ---- Mộc capabilities (14) ----
    './js/ai/algorithms/deterministic.js',
    './js/ai/capabilities/index.js',
    './js/ai/capabilities/semantics.js',
    './js/ai/capabilities/analysis.js',
    './js/ai/capabilities/character.js',
    './js/ai/capabilities/comparison.js',
    './js/ai/capabilities/fortune.js',
    './js/ai/capabilities/goi-mo.js',
    './js/ai/capabilities/history.js',
    './js/ai/capabilities/khuc-tan-thuong.js',
    './js/ai/capabilities/knowledge.js',
    './js/ai/capabilities/programming.js',
    './js/ai/capabilities/math-simulator.js',
    './js/ai/capabilities/visualization.js',
    './js/ai/capabilities/literature.js',
    './js/ai/capabilities/literature-games.js',
    './js/ai/capabilities/literature-game-catalog.js',
    './js/ai/capabilities/literature-game-utils.js',
    './js/ai/capabilities/poetics.js',
    './js/ai/capabilities/translation.js',

    // ---- JS Network ----
    './js/network/data-hub.js',
    './js/games/literature-games-ui.js',
    './js/network/bus.js',
    './js/network/index.js',
    './js/network/dictionary-db.js',

    // ---- Native Mộc Runtime ----
    './js/runtime/rag-engine.js',
    './js/runtime/chart-renderer.js',
    './js/runtime/moc-core.js',

    // ---- Data ----
    './data/manifests/data-version.json',
    './data/ai/prompts/contemplative-prompts.json'
];

// =====================================================================
// IV. LẤY DANH SÁCH PRECACHE TỪ MANIFEST (ĐÃ TỐI ƯU)
// =====================================================================
async function getDynamicPrecacheAssets() {
    try {
        const res = await fetchWithTimeout(MANIFEST_URL, NETWORK_TIMEOUT, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const manifest = await res.json();

        const rootUrl = resolveLocalAssetUrl('./');
        const allAssets = new Set(rootUrl ? [rootUrl] : []);
        const rejectedAssets = [];
        const groups = [
            manifest.root,
            manifest.css,
            manifest.js_core,
            manifest.js_ai,
            manifest.js_network,
            manifest.json_data,
            manifest.data_modules,
            manifest.json_manifests,
            manifest.assets
        ];

        for (const group of groups) {
            if (!Array.isArray(group)) continue;
            for (const item of group) {
                if (typeof item !== 'string' || !item.trim()) continue;
                const safeUrl = resolveLocalAssetUrl(item);
                if (!safeUrl) {
                    rejectedAssets.push(String(item).slice(0, 120));
                    continue;
                }

                // Loại bỏ ảnh nặng và file từ điển lớn khỏi Precache.
                const isHeavyAsset = /\.(jpe?g|png|gif|webp|ico|bmp)$/i.test(item);
                const isDictionary = item.includes('tu-dien');
                if (!isHeavyAsset && !isDictionary) allAssets.add(safeUrl);
            }
        }
        if (rejectedAssets.length) {
            console.warn('[SW] Bỏ qua đường dẫn precache không an toàn:', rejectedAssets);
        }

        // Add mandatory executable modules independently of generated manifest
        // membership, then queue them before the bulk corpus assets.
        const criticalUrls = CRITICAL_PRECACHE_ASSETS
            .map(resolveLocalAssetUrl)
            .filter(Boolean);
        for (const url of criticalUrls) allAssets.add(url);

        const criticalSet = new Set(criticalUrls);
        const result = [
            ...criticalUrls,
            ...Array.from(allAssets).filter(url => !criticalSet.has(url))
        ];
        console.log(`[SW ${CACHE_VERSION}] Manifest tối ưu: ${result.length} file lõi.`);
        return result;
    } catch (err) {
        console.warn(`[SW ${CACHE_VERSION}] Lỗi Manifest. Dùng FALLBACK_ASSETS.`, err.message);
        // Lọc bỏ ảnh trong fallback để đồng bộ logic
        return [...FALLBACK_ASSETS]
            .filter(a => !/\.(jpe?g|png|gif|webp|ico|bmp)$/i.test(a))
            .map(resolveLocalAssetUrl)
            .filter(Boolean);
    }
}

// Report the actual running worker revision to controlled clients. This
// prevents E2E checks from inspecting a new cache while an older worker still
// controls the page.
self.addEventListener('message', (event) => {
    if (event.data?.type !== 'MOC_GET_CACHE_VERSION') return;
    const payload = { type: 'MOC_CACHE_VERSION', version: CACHE_VERSION };
    const port = event.ports?.[0];
    if (port && typeof port.postMessage === 'function') port.postMessage(payload);
    else if (event.source && typeof event.source.postMessage === 'function') {
        event.source.postMessage(payload);
    }
});

// =====================================================================
// V. SỰ KIỆN CÀI ĐẶT (INSTALL) — Tải và lưu các file cốt lõi
// =====================================================================
self.addEventListener('install', (event) => {
    console.log(`[SW ${CACHE_VERSION}] Bắt đầu cài đặt...`);
    event.waitUntil(
        (async () => {
            const assets = await getDynamicPrecacheAssets();
            const cache = await caches.open(STATIC_CACHE);

            // Bounded workers prevent hundreds of simultaneous requests from
            // starving the executable app shell. Manifest order is intentional:
            // root/CSS/JS modules are queued before bulk literary data.
            const results = new Array(assets.length);
            let nextIndex = 0;
            const worker = async () => {
                while (nextIndex < assets.length) {
                    const index = nextIndex++;
                    const url = assets[index];
                    try {
                        const response = await fetchWithTimeout(url, NETWORK_TIMEOUT, { cache: 'no-store' });
                        if (response.ok && response.type === 'basic') {
                            await cache.put(url, response);
                            results[index] = { url, status: 'success' };
                        } else {
                            results[index] = { url, status: 'failed', reason: `HTTP ${response.status}` };
                        }
                    } catch (err) {
                        results[index] = { url, status: 'failed', reason: err.message };
                    }
                }
            };
            const workerCount = Math.min(PRECACHE_CONCURRENCY, assets.length);
            await Promise.all(Array.from({ length: workerCount }, () => worker()));

            const success = results.filter(r => r?.status === 'success').length;
            const failed = results.filter(r => r?.status === 'failed').length;
            const criticalSet = new Set(CRITICAL_PRECACHE_ASSETS.map(resolveLocalAssetUrl).filter(Boolean));
            const criticalFailures = results.filter(
                item => item?.status !== 'success' && criticalSet.has(item?.url)
            );

            console.log(`[SW ${CACHE_VERSION}] Precache hoàn tất: ${success} thành công, ${failed} thất bại.`);
            if (failed > 0) {
                console.warn(
                    `[SW ${CACHE_VERSION}] Các file lỗi:`,
                    results.filter(r => r?.status === 'failed').map(r => ({ url: r.url, reason: r.reason }))
                );
            }
            if (criticalFailures.length > 0) {
                throw new Error(
                    'MOC_CRITICAL_PRECACHE_FAILED: ' +
                    criticalFailures.map(item => item.url).join(', ')
                );
            }
        })()
    );
});

// =====================================================================
// VI. SỰ KIỆN KÍCH HOẠT (ACTIVATE) — Dọn dẹp tuyệt đối cache cũ
// =====================================================================
self.addEventListener('activate', (event) => {
    console.log(`[SW ${CACHE_VERSION}] Bắt đầu kích hoạt...`);
    event.waitUntil(
        (async () => {
            // -----------------------------------------------------------------
            // 1. Bật Navigation Preload (Giúp tải HTML nhanh hơn trên mobile)
            // -----------------------------------------------------------------
            if ('navigationPreload' in self.registration) {
                try {
                    await self.registration.navigationPreload.enable();
                } catch (error) {
                    // Navigation preload is an optimization, not a prerequisite
                    // for activating the worker or claiming controlled clients.
                    console.warn('[SW] Không bật được navigation preload:', error?.message || error);
                }
            }

            // -----------------------------------------------------------------
            // 2. Quét và xóa sạch mọi cache cũ (jadeverse-*, ngocthanh-*)
            // -----------------------------------------------------------------
            const cacheNames = await caches.keys();
            const cachesToDelete = cacheNames.filter((name) => {
                // Nếu là cache của mình nhưng không phải phiên bản hiện tại → XÓA SẠCH
                if ((name.startsWith('jadeverse-') || name.startsWith('ngocthanh-') || name.startsWith('vandao-')) &&
                    ![STATIC_CACHE, HTML_CACHE, DATA_CACHE, RUNTIME_CACHE, OFFLINE_CACHE].includes(name)) {
                    return true;
                }
                return false;
            });

            if (cachesToDelete.length > 0) {
                const deletionResults = await Promise.allSettled(
                    cachesToDelete.map(name => caches.delete(name))
                );
                const failedDeletes = deletionResults
                    .map((result, index) => result.status === 'rejected' || result.value === false ? cachesToDelete[index] : null)
                    .filter(Boolean);
                console.log(`[SW ${CACHE_VERSION}] Đã xử lý ${cachesToDelete.length} cache cũ.`);
                if (failedDeletes.length) {
                    console.warn('[SW] Không xóa được một số cache cũ:', failedDeletes);
                }
            }

            // -----------------------------------------------------------------
            // 3. Giành quyền kiểm soát (Bắt buộc để reload ngay lập tức)
            // -----------------------------------------------------------------
            await self.clients.claim();
            console.log(`[SW ${CACHE_VERSION}] Kích hoạt hoàn tất. Triết lý: Không chấm điểm văn chương.`);
        })()
    );
});

// =====================================================================
// VII. CHIẾN LƯỢC FETCH (SMART CACHING)
// =====================================================================

/**
 * Fetch có timeout (Tránh treo web khi mạng chập chờn).
 */
async function fetchWithTimeout(request, timeout, options = {}) {
    if (typeof AbortController === 'undefined') return fetch(request, options);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        return await fetch(request, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Chiến lược: Stale-While-Revalidate
 * Trả cache cũ ngay lập tức, ngầm cập nhật bản mới.
 */
async function staleWhileRevalidate(request, cacheName, fallbackCacheName = null, lifetimeEvent = null) {
    const fetchPromise = fetch(request)
        .then(async (response) => {
            if (response && response.ok && response.type === 'basic') {
                // Complete the cache write before the background task is considered finished.
                await caches.open(cacheName)
                    .then(cache => cache.put(request, response.clone()))
                    .catch(() => {});
            }
            return response;
        })
        .catch(() => null);

    // A cached response can finish immediately. Keep revalidation alive for the
    // lifetime of the FetchEvent so the browser cannot terminate it mid-write.
    if (lifetimeEvent && typeof lifetimeEvent.waitUntil === 'function') {
        lifetimeEvent.waitUntil(fetchPromise);
    }

    const cache = await caches.open(cacheName);
    const cached = await cache.match(request);
    let fallback = null;
    const fallbackNames = Array.isArray(fallbackCacheName)
        ? fallbackCacheName
        : (fallbackCacheName ? [fallbackCacheName] : []);

    for (const fallbackName of fallbackNames) {
        if (cached || fallback) break;
        const fallbackCache = await caches.open(fallbackName);
        fallback = await fallbackCache.match(request);
    }

    return cached || fallback || await fetchPromise || new Response('Offline', { status: 503 });
}

self.addEventListener('fetch', (event) => {
    const request = event.request;

    // Bỏ qua các request không phải GET hoặc không phải HTTP
    if (request.method !== 'GET' || !request.url.startsWith('http')) return;

    let url;
    try { url = new URL(request.url); } catch (e) { return; }

    // Bỏ qua cross-origin
    if (url.origin !== self.location.origin) return;

    // -----------------------------------------------------------------
    // 1. HTML (Điều hướng trang) → Network First
    // -----------------------------------------------------------------
    if (request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html')) {
        event.respondWith(
            (async () => {
                try {
                    const preloadResponse = await event.preloadResponse;
                    if (preloadResponse?.ok && preloadResponse.type === 'basic') {
                        const cache = await caches.open(HTML_CACHE);
                        cache.put(request, preloadResponse.clone()).catch(() => {});
                        return preloadResponse;
                    }

                    const networkResponse = await fetchWithTimeout(request, NETWORK_TIMEOUT);
                    if (networkResponse?.ok && networkResponse.type === 'basic') {
                        const cache = await caches.open(HTML_CACHE);
                        cache.put(request, networkResponse.clone()).catch(() => {});
                        return networkResponse;
                    }
                    throw new Error('Navigation response is unavailable.');

                } catch (error) {
                    const htmlCache = await caches.open(HTML_CACHE);
                    const cachedHtml = await htmlCache.match(request);
                    if (cachedHtml) return cachedHtml;

                    // First navigation may have populated STATIC_CACHE rather than HTML_CACHE.
                    // Fall back to the precached application shell before showing the offline page.
                    const staticCache = await caches.open(STATIC_CACHE);
                    const shellUrls = [
                        request.url,
                        new URL('./', APP_BASE_URL).href,
                        new URL('./index.html', APP_BASE_URL).href
                    ];
                    for (const shellUrl of [...new Set(shellUrls)]) {
                        const cachedShell = await staticCache.match(shellUrl);
                        if (cachedShell) return cachedShell;
                    }

                    return new Response(OFFLINE_HTML, {
                        status: 503,
                        headers: { 'Content-Type': 'text/html; charset=utf-8' }
                    });
                }
            })()
        );
        return;
    }

    // -----------------------------------------------------------------
    // 2. JSON trong /data/ → Stale-While-Revalidate
    // -----------------------------------------------------------------
    if (url.pathname.includes('/data/') && url.pathname.endsWith('.json')) {
        event.respondWith(staleWhileRevalidate(request, DATA_CACHE, [OFFLINE_CACHE, STATIC_CACHE], event));
        return;
    }

    // -----------------------------------------------------------------
    // 3. CSS, JS, Font, WASM và tài nguyên trình duyệt → Stale-While-Revalidate
    // -----------------------------------------------------------------
    if (/\.(css|js|mjs|wasm|woff2?|ttf|otf|eot)$/i.test(url.pathname)) {
        event.respondWith(staleWhileRevalidate(request, STATIC_CACHE, null, event));
        return;
    }

    // -----------------------------------------------------------------
    // 4. Hình ảnh (jpg, png, svg...) → Stale-While-Revalidate
    // -----------------------------------------------------------------
    if (/\.(png|jpe?g|gif|svg|webp|ico|bmp)$/i.test(url.pathname)) {
        event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE, null, event));
        return;
    }

    // -----------------------------------------------------------------
    // 5. Các request khác → Stale-While-Revalidate
    // -----------------------------------------------------------------
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
});

// =====================================================================
// VIII. MESSAGE (Giao tiếp với UI)
// =====================================================================
self.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || typeof message !== 'object') return;

    // -----------------------------------------------------------------
    // 1. Xử lý SKIP_WAITING (Từ Update Banner trên giao diện)
    // -----------------------------------------------------------------
    if (message.type === 'SKIP_WAITING') {
        console.log(`[SW ${CACHE_VERSION}] Nhận SKIP_WAITING — Kích hoạt ngay.`);
        event.waitUntil(self.skipWaiting());
        return;
    }

    // -----------------------------------------------------------------
    // 2. Xử lý Tải Offline hàng loạt (DOWNLOAD_BATCH)
    // -----------------------------------------------------------------
    if (message.type === 'DOWNLOAD_BATCH' && Array.isArray(message.batch)) {
        const port = event.ports[0];
        const batch = message.batch;

        event.waitUntil(
            (async () => {
                const cache = await caches.open(DATA_CACHE);
                const results = [];

                for (const item of batch) {
                    if (!item || typeof item.url !== 'string') continue;

                    try {
                        const safeUrl = resolveLocalAssetUrl(item.url);
                        if (!safeUrl) {
                            results.push({ id: item.id, status: 'error', reason: 'Unsafe local asset path' });
                            continue;
                        }
                        const res = await fetch(safeUrl, { cache: 'no-store' });
                        if (!res.ok || res.type !== 'basic') continue;
                        // Ép kiểu JSON để kiểm tra tính hợp lệ trước khi cache
                        await res.clone().json();
                        await cache.put(safeUrl, res);
                        results.push({ id: item.id, status: 'success' });
                    } catch (err) {
                        results.push({ id: item.id, status: 'error', reason: err.message });
                    }
                }

                // Gửi kết quả về lại cho giao diện (Offline Library)
                if (port) {
                    port.postMessage({
                        type: 'BATCH_COMPLETED',
                        results,
                        summary: {
                            total: batch.length,
                            success: results.filter(r => r.status === 'success').length,
                            failed: results.filter(r => r.status === 'error').length
                        }
                    });
                }
            })()
        );
    }
});

// =====================================================================
// IX. GHI CHÚ CHO NGƯỜI BẢO TRÌ
// =====================================================================
/**
 * SAU KHI DÙNG sw.js v0.0.0:
 *
 * 1. Cấu trúc đã được reset hoàn toàn về mốc v0.0.0.
 * 2. Cache Strategy:
 *    - HTML           → Network First (timeout 4s)
 *    - JSON /data/    → Stale-While-Revalidate
 *    - CSS/JS/WASM    → Stale-While-Revalidate
 *    - Images         → Stale-While-Revalidate
 *    - Khác           → Stale-While-Revalidate
 *
 * 3. Khi sửa code (bất kỳ file nào):
 *    - Mở sw.js, đổi CACHE_VERSION (VD: v0.0.0 → v0.0.0)
 *    - Hard reload (Ctrl+Shift+R)
 *    - Kiểm tra: F12 → Application → Service Workers
 */
