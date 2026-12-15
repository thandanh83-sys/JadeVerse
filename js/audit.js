/**
 * ==========================================================
 * MỘC — AUDIT MODULE (Bác sĩ chẩn đoán hệ thống)
 * Vị trí: js/audit.js
 * Version: 0.0.0 (Hybrid Dictionary & Contemplative Edition)
 * ==========================================================
 *
 * HƯỚNG DẪN SỬ DỤNG (Mở Console F12, gõ trực tiếp):
 * - Khám tổng quát: window.audit()
 * - Khám file tĩnh: window.auditStaticFiles()
 * - Khám mạng lưới: window.auditNetwork()
 * - Khám tác phẩm: window.auditWorks()
 * - Khám tác giả: window.auditAuthors()
 * - Khám AI: window.auditAIPipeline()
 * - Khám Từ điển (DB): window.auditDictionaryDB()
 * ==========================================================
 */

import { APP_DATA, STATE } from './config.js';
import { VDBus } from './network/index.js';
import { DictionaryDB } from './network/dictionary-db.js';
import { MocAI } from './ai/moc-master.js';

// Tính toán đường dẫn gốc (Từ thư mục js/ lùi ra ngoài 1 cấp)
const BASE_URL = new URL('../', import.meta.url).href;

function resolveLocalAuditUrl(relativePath) {
    if (typeof relativePath !== 'string' || !relativePath.trim()) {
        throw new Error('Đường dẫn kiểm tra phải là chuỗi tương đối hợp lệ.');
    }
    const raw = relativePath.trim();
    if (raw.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) {
        throw new Error('Từ chối đường dẫn tuyệt đối hoặc khác origin.');
    }
    const rawPath = raw.split(/[?#]/, 1)[0];
    let decodedPath;
    try {
        decodedPath = decodeURIComponent(rawPath);
    } catch {
        throw new Error('Đường dẫn chứa escape không hợp lệ.');
    }
    const backslash = String.fromCharCode(92);
    if (decodedPath.startsWith('/') || decodedPath.includes(backslash)
        || decodedPath.split('/').some(segment => segment === '..')) {
        throw new Error('Từ chối đường dẫn vượt khỏi thư mục ứng dụng.');
    }
    const base = new URL(BASE_URL);
    const url = new URL(raw, base);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
        throw new Error('Đường dẫn nằm ngoài origin hoặc thư mục ứng dụng.');
    }
    return url.href;
}

// ==========================================================
// PHẦN 1: UTILITIES & LOGGING
// ==========================================================
async function checkFile(relativePath) {
    let absoluteUrl;
    try {
        absoluteUrl = resolveLocalAuditUrl(relativePath);
    } catch (err) {
        return { ok: false, url: String(relativePath), error: err.message };
    }
    try {
        const res = await fetch(absoluteUrl, { method: 'HEAD' });
        return { ok: res.ok, url: absoluteUrl, status: res.status };
    } catch (err) {
        return { ok: false, url: absoluteUrl, error: err.message };
    }
}

function resolveRecordDetailPath(item, expectedDirectory) {
    const file = typeof item?.file === 'string' ? item.file.trim().replace(/^\.\//, '') : '';
    const parts = file.split('/');
    const validWorkPath = expectedDirectory === 'van/tac-pham/danh-gia'
        && parts.length === 5 && parts[0] === 'van' && parts[1] === 'tac-pham'
        && parts[2] === 'danh-gia' && parts[3] === (item.categoryId || item.loai_hinh)
        && parts[4] === item.id + '.json';
    const validAuthorPath = expectedDirectory === 'van/tac-gia'
        && parts.length === 3 && parts[0] === 'van' && parts[1] === 'tac-gia'
        && parts[2] === item.id + '.json';
    if (!file || file.startsWith('/') || file.includes('\\')
        || parts.some(segment => segment === '..')
        || (!validWorkPath && !validAuthorPath)) {
        return null;
    }
    return 'data/' + file;
}

async function fetchJson(relativePath) {
    let absoluteUrl;
    try {
        absoluteUrl = resolveLocalAuditUrl(relativePath);
    } catch (err) {
        return { data: null, error: err.message, url: String(relativePath) };
    }
    try {
        const res = await fetch(absoluteUrl);
        if (!res.ok) return { data: null, error: `HTTP ${res.status}`, url: absoluteUrl };
        const data = await res.json();
        return { data, error: null, url: absoluteUrl };
    } catch (err) {
        return { data: null, error: err.message, url: absoluteUrl };
    }
}

// Các hàm Log
function logGroup(title, color = '#2c3e38') {
    console.group(`%c${title}`, `color: ${color}; font-weight: bold; font-size: 14px;`);
}
function logError(msg) {
    console.error(`%c[LỖI] %c${msg}`, 'color: #e74c3c; font-weight: bold;', 'color: inherit;');
}
function logAdvice(msg) {
    console.log(`%c[GỢI Ý] %c${msg}`, 'color: #3498db; font-weight: bold;', 'color: #7f8c8d; font-style: italic;');
}
function logSuccessShort(msg) {
    console.log(`%c[OK] %c${msg}`, 'color: #2ecc71; font-weight: bold;', 'color: inherit;');
}

// ==========================================================
// PHẦN 2: CÁC HÀM KHÁM CHUYÊN KHOA
// ==========================================================

// 2.1 Khám File Tĩnh
export async function auditStaticFiles() {
    logGroup('[BÁC SĨ] KHÁM FILE TĨNH (Theo Manifest)...');
    const missingFiles = [];
    let validFiles = 0;
    let totalFiles = 0;

    try {
        const manifestUrl = new URL('data/manifests/static-assets.json', BASE_URL).href;
        const res = await fetch(manifestUrl);
        if (!res.ok) throw new Error(`Không tải được static-assets.json (HTTP ${res.status})`);

        const manifest = await res.json();
        if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
            throw new Error('static-assets.json phải là một object JSON.');
        }
        const allUrls = [];
        for (const [bucket, entries] of Object.entries(manifest)) {
            if (!Array.isArray(entries)) {
                throw new Error('Nhóm ' + bucket + ' trong static-assets.json phải là một mảng.');
            }
            for (const relPath of entries) {
                if (typeof relPath !== 'string' || !relPath.trim()) {
                    missingFiles.push({ file: 'static-assets.json#' + bucket, status: 'Đường dẫn tĩnh không phải chuỗi hợp lệ.' });
                    continue;
                }
                allUrls.push(relPath.trim());
            }
        }

        const uniqueUrls = [...new Set(allUrls)];
        totalFiles = uniqueUrls.length;

        for (const relPath of uniqueUrls) {
            const result = await checkFile(relPath);
            if (!result.ok) {
                missingFiles.push({ file: relPath, status: result.status || result.error });
            } else {
                validFiles++;
            }
        }

        if (missingFiles.length > 0) {
            logError(`Thiếu ${missingFiles.length} file.`);
            console.table(missingFiles);
            logAdvice('Kiểm tra lại đường dẫn, đảm bảo file đã được push lên GitHub.');
        } else {
            logSuccessShort(`Toàn bộ ${totalFiles} file tĩnh đều tồn tại.`);
        }
    } catch (err) {
        missingFiles.push({
            file: 'data/manifests/static-assets.json',
            status: err?.message || String(err)
        });
        logError(`Lỗi tải Manifest: ${err.message}`);
        logAdvice('Hãy chắc chắn file data/manifests/static-assets.json đã tồn tại và đúng cấu trúc.');
    }
    console.groupEnd();
    return { missingFiles, validFiles, totalFiles };
}

// 2.2 Khám Mạng Lưới
export async function auditNetwork() {
    logGroup('[BÁC SĨ] KHÁM MẠNG LƯỚI (DataHub & Capability Registry)...');
    const errors = [];

    try {
        const testMeta = MocAI.getRecordMetadata('truyen-kieu');
        if (!testMeta) errors.push({ node: 'DataHub', error: 'Không lấy được Metadata của "truyen-kieu".' });

        const testGraph = MocAI.getRecordGraph('truyen-kieu');
        if (!testGraph || !testGraph.author) errors.push({ node: 'DataHub', error: 'Không xây dựng được Graph cho "truyen-kieu".' });
    } catch (err) {
        errors.push({ node: 'DataHub', error: err.message });
    }

    try {
        const validation = MocAI.validate();
        if (!validation || validation.ok !== true) {
            const details = Array.isArray(validation?.errors) ? validation.errors : [];
            errors.push({
                node: 'MocAI',
                error: details.length ? details.join('; ') : 'Bộ điều phối Mộc hoặc registry năng lực chưa hợp lệ.'
            });
        }
    } catch (err) {
        errors.push({ node: 'MocAI', error: err?.message || String(err) });
    }

    if (errors.length > 0) {
        logError(`Mạng lưới gặp ${errors.length} sự cố.`);
        console.table(errors);
    } else {
        logSuccessShort('DataHub và Capability Registry hoạt động tốt.');
    }
    console.groupEnd();
    return { errors };
}

// 2.3 Khám Tác Phẩm
export async function auditWorks() {
    logGroup('[BÁC SĨ] KHÁM DỮ LIỆU TÁC PHẨM...');
    const issues = [];

    const records = Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : [];
    const blockedRecords = Array.isArray(APP_DATA.BLOCKED_WORKS_DATA) ? APP_DATA.BLOCKED_WORKS_DATA : [];
    for (const blocked of blockedRecords) {
        issues.push({
            id: blocked?.id || '',
            title: blocked?.title || '',
            error: 'Bị cách ly khỏi tra cứu vì xung đột ID thể loại/vị trí phân loại: ' + (blocked?.referenceIssues || []).join(', ')
        });
    }
    if (!Array.isArray(APP_DATA.WORKS_DATA) || records.length === 0) {
        issues.push({ id: '', title: '', error: 'Danh mục tác phẩm chưa được nạp hoặc đang rỗng' });
    }
    for (const item of records) {
        if (!item || typeof item !== 'object' || Array.isArray(item)
            || typeof item.id !== 'string' || !item.id.trim()) {
            issues.push({ id: item?.id || '', title: item?.title || '', error: 'Bản ghi thiếu ID hợp lệ' });
            continue;
        }
        const relPath = resolveRecordDetailPath(item, 'van/tac-pham/danh-gia');
        if (!relPath) {
            issues.push({ id: item.id, title: item.title, error: 'Thiếu đường dẫn file chi tiết hợp lệ trong metadata' });
            continue;
        }
        const { data, error } = await fetchJson(relPath);

        if (error) {
            issues.push({ id: item.id, title: item.title, error });
        } else if (!data || typeof data !== 'object' || Array.isArray(data)) {
            issues.push({ id: item.id, title: item.title, error: 'JSON chi tiết không phải object hợp lệ' });
        } else if (data.id !== item.id || data.title !== item.title) {
            issues.push({ id: item.id, title: item.title, error: 'ID/tên file chi tiết không khớp danh mục' });
        } else if (data.id !== item.id || data.title !== item.title) {
            issues.push({ id: item.id, title: item.title, error: 'ID/tên hồ sơ không khớp danh mục tác giả' });
        } else {
            const rawContent = typeof data.content === 'string' ? data.content : '';
            const cleanText = rawContent.replace(/<[^>]*>/g, '').trim();
            if (cleanText.length < 50) {
                issues.push({ id: item.id, title: item.title, error: 'Rỗng hoặc thiếu content dạng văn bản' });
            }
        }
    }

    if (issues.length > 0) {
        logError(`Có ${issues.length} Tác phẩm bị lỗi.`);
        console.table(issues);
        logAdvice('Chạy tool auto_fill_content.py để bổ sung file rỗng.');
    } else {
        logSuccessShort(`Tất cả ${records.length} Tác phẩm đều hoàn hảo.`);
    }
    console.groupEnd();
    return { issues };
}

// 2.4 Khám Tác Giả
export async function auditAuthors() {
    logGroup('[BÁC SĨ] KHÁM DỮ LIỆU TÁC GIẢ...');
    const issues = [];

    const records = Array.isArray(APP_DATA.AUTHOR_DATA) ? APP_DATA.AUTHOR_DATA : [];
    const blockedRecords = Array.isArray(APP_DATA.BLOCKED_AUTHORS_DATA) ? APP_DATA.BLOCKED_AUTHORS_DATA : [];
    for (const blocked of blockedRecords) {
        issues.push({ id: blocked?.id || '', title: blocked?.title || '', error: 'Hồ sơ tác giả bị cách ly do ID/đường dẫn file không khớp' });
    }
    if (!Array.isArray(APP_DATA.AUTHOR_DATA) || records.length === 0) {
        issues.push({ id: '', title: '', error: 'Danh mục tác giả chưa được nạp hoặc đang rỗng' });
    }
    for (const item of records) {
        if (!item || typeof item !== 'object' || Array.isArray(item)
            || typeof item.id !== 'string' || !item.id.trim()) {
            issues.push({ id: item?.id || '', title: item?.title || '', error: 'Bản ghi thiếu ID hợp lệ' });
            continue;
        }
        const relPath = resolveRecordDetailPath(item, 'van/tac-gia');
        if (!relPath) {
            issues.push({ id: item.id, title: item.title, error: 'Thiếu đường dẫn file chi tiết hợp lệ trong metadata' });
            continue;
        }
        const { data, error } = await fetchJson(relPath);

        if (error) {
            issues.push({ id: item.id, title: item.title, error });
        } else if (!data || typeof data !== 'object' || Array.isArray(data)) {
            issues.push({ id: item.id, title: item.title, error: 'JSON chi tiết không phải object hợp lệ' });
        } else {
            const rawContent = typeof data.content === 'string' ? data.content : '';
            const cleanText = rawContent.replace(/<[^>]*>/g, '').trim();
            if (cleanText.length < 50) {
                issues.push({ id: item.id, title: item.title, error: 'Rỗng hoặc thiếu content dạng văn bản' });
            }
        }
    }

    if (issues.length > 0) {
        logError(`Có ${issues.length} Tác giả bị lỗi.`);
        console.table(issues);
        logAdvice('Chạy tool split_authors.py để bổ sung file.');
    } else {
        logSuccessShort(`Tất cả ${records.length} Tác giả đều hoàn hảo.`);
    }
    console.groupEnd();
    return { issues };
}

// 2.5 Khám Từ Điển IndexedDB (v0.0.0)
export async function auditDictionaryDB() {
    logGroup('[BÁC SĨ] KHÁM TỪ ĐIỂN INDEXEDDB (Hán Việt)...');
    const errors = [];
    let count = null;
    try {
        count = await DictionaryDB.count();
        if (count > 0) {
            logSuccessShort(`IndexedDB đang chứa ${count} từ Hán Việt.`);
        } else {
            logAdvice('IndexedDB trống. Hãy bấm "Tải Kho Dữ Liệu Lõi" trong Cài đặt để nạp từ điển Hán Việt.');
        }
    } catch (err) {
        errors.push({ node: 'DictionaryDB', error: err?.message || String(err) });
        logError(`Lỗi đọc IndexedDB: ${err.message}`);
        logAdvice('Trình duyệt có thể chặn IndexedDB (VD: chế độ ẩn danh).');
    }
    console.groupEnd();
    return { count, errors };
}

// 2.6 Khám AI (Contemplative Pipeline)
export async function auditAIPipeline() {
    logGroup('[BÁC SĨ] KHÁM SỨC KHỎE AI (Mộc production pipeline)...');
    const testCases = [
        { input: "Ai viết Truyện Kiều?", expectedDiagnosticType: "find-author-of", expectedKeyword: "Nguyễn Du" },
        { input: "Tóm tắt Chí Phèo", expectedDiagnosticType: "summarize-work", expectedKeyword: "Chí Phèo" },
        { input: "Tiểu sử Nguyễn Du", expectedDiagnosticType: "find-author-info", expectedKeyword: "Nguyễn Du" },
        { input: "Nguyễn Du có những tác phẩm nào?", expectedDiagnosticType: "list-author-works", expectedKeyword: "Nguyễn Du" },
        { input: "Tác phẩm nào giống Truyện Kiều?", expectedDiagnosticType: "find-related", expectedKeyword: "Truyện Kiều" },
        { input: "Tác phẩm thời nhà Lê", expectedDiagnosticType: "find-works-by-era", expectedKeyword: "Lê" },
        { input: "Truyện Kiều viết thời nào?", expectedDiagnosticType: "get-historical-context", expectedKeyword: "TK 19" },
        { input: "Ý nghĩa của trăng", expectedDiagnosticType: "explain-symbol", expectedKeyword: "trăng" },
        { input: "Dịch Truyện Kiều sang tiếng Anh", expectedDiagnosticType: "translate-work", expectedKeyword: "The Tale of Kieu" },
        { input: "Thúy Kiều là ai?", expectedDiagnosticType: "get-character-info", expectedKeyword: "Truyện Kiều" },
        { input: "So sánh Nguyễn Du và Nam Cao", expectedDiagnosticType: "compare-entities", expectedKeyword: "Nguyễn Du" },
        { input: "Khen bài thơ Tây Tiến", expectedDiagnosticType: "praise-work", expectedKeyword: "Tây Tiến" },
        { input: "Gợi mở chiều sâu Tây Tiến", expectedDiagnosticType: "open-depth", expectedKeyword: "Lời Gợi Mở" }
    ];

    const results = [];
    const failedCases = [];
    const diagnosticMismatches = [];

    try {
        const { MocAI } = await import('./ai/moc-master.js');
        const { OutputAI } = await import('./ai/output-ai.js');
        let InputAI = null;
        let diagnosticImportError = null;
        try {
            ({ InputAI } = await import('./ai/input-ai.js'));
        } catch (error) {
            diagnosticImportError = error?.message || String(error);
        }
        const dummyContainer = document.createElement('div');

        for (const tc of testCases) {
            let diagnosticIntent = 'unavailable';
            let diagnosticError = diagnosticImportError;
            if (InputAI && typeof InputAI.parseIntent === 'function') {
                try {
                    const diagnostic = InputAI.parseIntent(tc.input);
                    diagnosticIntent = typeof diagnostic?.type === 'string' ? diagnostic.type : 'unavailable';
                } catch (error) {
                    diagnosticError = error?.message || String(error);
                }
            } else if (!diagnosticError) {
                diagnosticError = 'InputAI.parseIntent is unavailable';
            }

            const diagnosticMatch = diagnosticIntent === tc.expectedDiagnosticType;
            if (!diagnosticMatch || diagnosticError) {
                diagnosticMismatches.push({
                    question: tc.input,
                    expected: tc.expectedDiagnosticType,
                    actual: diagnosticIntent,
                    error: diagnosticError || null
                });
            }

            let productionRoute = null;
            let productionRouteError = null;
            try {
                productionRoute = MocAI.parseIntent(tc.input);
            } catch (error) {
                productionRouteError = error?.message || String(error);
            }
            const productionIntent = typeof productionRoute?.intent === 'string'
                ? productionRoute.intent
                : 'unavailable';
            const productionRouteValid = productionIntent !== 'unavailable' && Boolean(productionIntent.trim());

            let result = null;
            let dispatchError = null;
            try {
                result = await MocAI.dispatch(tc.input);
            } catch (error) {
                dispatchError = error?.message || String(error);
                result = { answer: '', source: 'error' };
            }

            let isOutputOk = false;
            let renderError = null;
            try {
                const requestContext = MocAI.createRequestContext('audit-render:' + tc.input);
                await MocAI.invokeCapability('system:moc-output', 'render', [
                    dummyContainer, result, tc.input, { requestContext }
                ], { requestContext, target: 'audit-render:' + tc.input });
                isOutputOk = dummyContainer.innerHTML.includes(tc.expectedKeyword);
            } catch (error) {
                renderError = error?.message || String(error);
            }

            const metaRecords = Array.isArray(result?.meta) ? result.meta : [];
            const combinedResult = result
                ? [result.answer || '', result.detail || '', ...metaRecords.map(record =>
                    record && typeof record === 'object'
                        ? (record.title || record.name || '')
                        : ''
                )].join(' ')
                : '';
            const isResultOk = combinedResult.includes(tc.expectedKeyword);
            results.push({
                question: tc.input,
                diagnosticIntent,
                diagnosticMatch,
                diagnosticError,
                productionIntent,
                productionRouteValid,
                productionRouteError,
                resultOk: isResultOk,
                renderedOk: isOutputOk,
                dispatchError,
                renderError
            });

            if (!productionRouteValid || !isResultOk || !isOutputOk) {
                failedCases.push({
                    'Câu hỏi': tc.input,
                    'Mộc active route': productionIntent,
                    'Route hợp lệ': productionRouteValid ? 'ĐÚNG' : 'SAI',
                    'Khớp Data': isResultOk ? 'ĐÚNG' : 'SAI',
                    'Render HTML': isOutputOk ? 'ĐÚNG' : 'SAI',
                    'Lỗi route/dispatch/render': productionRouteError || dispatchError || renderError || ''
                });
            }
        }

        if (diagnosticMismatches.length > 0) {
            logAdvice(`${diagnosticMismatches.length}/${testCases.length} khác biệt ở InputAI legacy diagnostic; không tính là lỗi tuyến production của Mộc.`);
        }
        if (failedCases.length > 0) {
            logError(`Có ${failedCases.length}/${testCases.length} test production thất bại. Chi tiết:`);
            console.table(failedCases);
            logAdvice('Kiểm tra Mộc active route, capability/RAG hoặc OutputAI render.');
        } else {
            logSuccessShort(`Mộc production pipeline hoạt động chính xác 100% (${testCases.length}/${testCases.length} cases).`);
        }
    } catch (error) {
        logError(`Lỗi khởi tạo Mộc AI Pipeline: ${error?.message || String(error)}`);
        failedCases.push({
            'Câu hỏi': '[Khởi tạo Mộc AI Pipeline]',
            'Lỗi': error instanceof Error ? error.message : String(error)
        });
    }
    console.groupEnd();
    return { results, failedCases, diagnosticMismatches };
}

// ==========================================================
// PHẦN 3: KHÁM TỔNG QUÁT
// ==========================================================

/**
 * Count every failed diagnostic section, including the AI pipeline.
 * Missing or malformed result objects are treated as empty sections.
 */
export function countDiagnosisErrors({
    staticResult = {},
    networkResult = {},
    worksResult = {},
    authorsResult = {},
    dictionaryResult = {},
    aiResult = {}
} = {}) {
    const count = (result, field) => Array.isArray(result?.[field]) ? result[field].length : 0;
    return count(staticResult, 'missingFiles')
        + count(networkResult, 'errors')
        + count(worksResult, 'issues')
        + count(authorsResult, 'issues')
        + count(dictionaryResult, 'errors')
        + count(aiResult, 'failedCases');
}

export async function runFullDiagnosis() {
    console.clear();
    console.log(
        "%c=== BỆNH VIỆN MỘC - CHẨN ĐOÁN TOÀN DIỆN v0.0.0 ===",
        "background: linear-gradient(135deg, #2c3e38, #557a6f); color: #d4c4a8; font-size: 16px; font-weight: bold; padding: 10px 20px; border-radius: 8px;"
    );

    const staticResult = await auditStaticFiles();
    const networkResult = await auditNetwork();
    const worksResult = await auditWorks();
    const authorsResult = await auditAuthors();
    const dictionaryResult = await auditDictionaryDB(); // [MỚI v0.0.0]
    const aiResult = await auditAIPipeline();

    const totalErrors = countDiagnosisErrors({
        staticResult,
        networkResult,
        worksResult,
        authorsResult,
        dictionaryResult,
        aiResult
    });

    console.log("─".repeat(60));
    if (totalErrors === 0) {
        console.log(
            `%c[OK] CHẨN ĐOÁN HOÀN TẤT - Hệ thống khỏe mạnh, không tìm thấy lỗi nào.`,
            "background: #2ecc71; color: white; font-size: 14px; font-weight: bold; padding: 6px 12px; border-radius: 4px;"
        );
    } else {
        console.log(
            `%c[FAIL] CHẨN ĐOÁN HOÀN TẤT - Phát hiện ${totalErrors} lỗi ở các phần trên. Hãy bóc thuốc theo hướng dẫn.`,
            "background: #e74c3c; color: white; font-size: 14px; font-weight: bold; padding: 6px 12px; border-radius: 4px;"
        );
    }

    console.log(
        `%c[TRIẾT LÝ MỘC] Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng.`,
        'color: #c9a96e; font-style: italic; font-weight: bold; padding: 6px 12px;'
    );
}

// ==========================================================
// PHẦN 4: XUẤT RA WINDOW
// ==========================================================
if (typeof window !== 'undefined') {
    window.audit = runFullDiagnosis;
    window.auditStaticFiles = auditStaticFiles;
    window.auditNetwork = auditNetwork;
    window.auditWorks = auditWorks;
    window.auditAuthors = auditAuthors;
    window.auditDictionaryDB = auditDictionaryDB;
    window.auditAIPipeline = auditAIPipeline;
}

export default {
    runFullDiagnosis,
    auditStaticFiles,
    auditNetwork,
    auditWorks,
    auditAuthors,
    auditDictionaryDB,
    auditAIPipeline
};
