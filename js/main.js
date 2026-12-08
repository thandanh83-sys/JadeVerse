/**
 * ==========================================================
 * VĂN ĐẠO — MAIN ENTRY POINT
 * Vị trí: js/main.js
 * Version: 7.5.1 (Full Code)
 * ==========================================================
 */

// =====================================================================
// 1. IMPORTS
// =====================================================================
import { APP_DATA, STATE, ICONS, isContemplativeReady } from './config.js';
import { debounce, escapeHTML, showAlert, showConfirm } from './utils.js';
import * as MocSharedUtils from './utils.js';
import { sanitizeHTML } from './ai/html-sanitizer.js';
import { getRecommendationWorks, formatWorkAttribution } from './ai/work-policy.js';
import { switchView, toggleMobileMenu, gotoEncyclopediaById, setCancelSearch } from './router.js';
import {
    initMainFilters, renderHeritage, searchEncyclopedia,
    bindEncyclopediaEvents, filterEncyclopediaGroup,
    filterMainCategory, filterSubGenre, renderEncyclopedia,
    changePage, findSymbols,
    showToast, renderContemplativeQuestions, renderCopyButton, renderSkeleton
} from './render.js';
import { downloadAllOffline, clearOfflineData, cancelDownload, checkStorageSize } from './offline.js';
import { MocAI } from './ai.js';
import { MocCapabilityMap, MocCapabilityRegistry } from './ai/capabilities/index.js';
import { MemoryEngine } from './ai/memory-engine.js';
import { OutputAI } from './ai/output-ai.js';
import { RagEngine } from './runtime/rag-engine.js';
import { getNativeMocCore } from './runtime/moc-core.js';
import { VDSearchEngine } from './search.js';
import { runFullDiagnosis, auditStaticFiles, auditNetwork, auditWorks, auditAuthors, auditDictionaryDB, auditAIPipeline } from './audit.js';
import { ContemplativeEngine } from './ai/contemplative-engine.js';
import { bootstrapNetwork, NetworkLayer } from './network/index.js';
import { DataHub } from './network/data-hub.js';
import { handleSmartSearch, resetSearchState, cancelSmartSearch } from './ask-dao.js';

const NativeMocCore = getNativeMocCore();
MocAI.connectWorkspace({
    switchView,
    navigateToRecord: gotoEncyclopediaById,
    setCancelNavigationSearch: setCancelSearch
});

// Mộc đăng ký và điều phối các dịch vụ sản xuất sau khi dữ liệu được nạp.
MocAI.registerSystemModule('ai-facade', { MocAI }, {
    path: 'js/ai.js',
    layer: 'intelligence-interface',
    dependencies: ['capabilities', 'moc-memory', 'moc-input', 'moc-native-core', 'moc-rag', 'moc-output'],
    phases: ['data-ready'],
    healthCheck: () => typeof MocAI.dispatch === 'function'
        && typeof MocAI.processQuery === 'function'
        && typeof MocAI.verifyResult === 'function'
});
MocAI.registerSystemModule('shared-utils', MocSharedUtils, {
    path: 'js/utils.js',
    layer: 'foundation-utilities',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    healthCheck: () => typeof MocSharedUtils.normalizeRouteText === 'function'
        && typeof MocSharedUtils.escapeHTML === 'function'
});
MocAI.registerSystemModule('core-state', { APP_DATA, STATE }, {
    path: 'js/config.js',
    layer: 'foundation',
    phases: ['data-ready'],
    healthCheck: () => STATE?.GLOBAL_INDEX instanceof Map && STATE?.GLOBAL_INDEX_BY_KEY instanceof Map
});
MocAI.registerSystemModule('data-hub', DataHub, {
    path: 'js/network/data-hub.js',
    layer: 'knowledge',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('data-hub'),
    healthCheck: (_context, dataHub) => typeof dataHub?.getMetadata === 'function' && typeof dataHub?.getDetail === 'function'
});
MocAI.registerSystemModule('capabilities', {
    registry: MocCapabilityRegistry,
    implementations: MocCapabilityMap
}, {
    path: 'js/ai/capabilities/index.js',
    layer: 'intelligence',
    dependencies: ['data-hub'],
    phases: ['data-ready'],
    healthCheck: () => MocAI.validate().ok
});
MocAI.registerSystemModule('moc-memory', MemoryEngine, {
    path: 'js/ai/memory-engine.js',
    layer: 'conversation-memory',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('moc-memory'),
    healthCheck: (_context, memory) => typeof memory?.resolveContext === 'function'
        && typeof memory?.saveTurn === 'function'
});
MocAI.registerSystemModule('moc-input', MocAI.getInputService(), {
    path: 'js/ai/smart-input-parser.js',
    layer: 'cognition-input',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('moc-input'),
    healthCheck: (_context, input) => typeof input?.parse === 'function'
        && typeof input?.analyze === 'function'
});
MocAI.registerSystemModule('moc-native-core', NativeMocCore, {
    path: 'js/runtime/moc-core.js',
    layer: 'native-reasoning',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('moc-native-core'),
    healthCheck: (_context, core) => typeof core?.answer === 'function'
});
MocAI.registerSystemModule('contemplative', ContemplativeEngine, {
    path: 'js/ai/contemplative-engine.js',
    layer: 'reflection-engine',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('contemplative'),
    healthCheck: (_context, engine) => typeof engine?.generate === 'function'
});
MocAI.registerSystemModule('moc-rag', MocAI.getRagEngine(), {
    path: 'js/runtime/rag-engine.js',
    layer: 'grounded-retrieval',
    dependencies: ['data-hub', 'moc-native-core'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('moc-rag'),
    healthCheck: (_context, engine) => typeof engine?.ask === 'function'
        && typeof RagEngine.isQuestion === 'function'
});
MocAI.registerSystemModule('moc-output', OutputAI, {
    path: 'js/ai/output-ai.js',
    layer: 'response-rendering',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('moc-output'),
    healthCheck: (_context, output) => typeof output?.render === 'function'
        && typeof output?.renderLoading === 'function'
});
MocAI.registerSystemModule('application-index', { buildGlobalIndex }, {
    path: 'js/main.js',
    layer: 'application-state',
    dependencies: ['data-hub'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('application-index'),
    initialize: () => buildGlobalIndex(),
    healthCheck: () => Array.isArray(STATE.GLOBAL_RECORDS)
        && STATE.GLOBAL_INDEX instanceof Map
        && STATE.GLOBAL_INDEX_BY_KEY instanceof Map
});
MocAI.registerSystemModule('network', NetworkLayer, {
    path: 'js/network/index.js',
    layer: 'infrastructure',
    dependencies: ['application-index'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('network'),
    initialize: () => bootstrapNetwork(),
    healthCheck: () => Boolean(NetworkLayer.debug()?.bus)
});
MocAI.registerSystemModule('search', VDSearchEngine, {
    path: 'js/search.js',
    layer: 'retrieval',
    dependencies: ['application-index', 'network'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('search'),
    initialize: () => MocAI.ensureSearchReady(),
    healthCheck: (_context, search) => search.getIndexStatus() === true
});
MocAI.registerSystemModule('ui-renderer', {
    initMainFilters, renderHeritage, renderEncyclopedia, searchEncyclopedia,
    filterMainCategory, filterSubGenre, filterEncyclopediaGroup, changePage
}, {
    path: 'js/render.js',
    layer: 'presentation',
    dependencies: ['application-index'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('ui-renderer'),
    healthCheck: (_context, renderer) => typeof renderer?.renderHeritage === 'function'
        && typeof renderer?.renderEncyclopedia === 'function'
        && typeof renderer?.searchEncyclopedia === 'function'
});
MocAI.registerSystemModule('ui-router', {
    switchView, gotoEncyclopediaById, setCancelSearch
}, {
    path: 'js/router.js',
    layer: 'navigation',
    dependencies: ['application-index'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('ui-router'),
    healthCheck: (_context, router) => typeof router?.switchView === 'function'
        && typeof router?.gotoEncyclopediaById === 'function'
});
MocAI.registerSystemModule('ui-search', {
    handleSmartSearch, resetSearchState, cancelSmartSearch
}, {
    path: 'js/ask-dao.js',
    layer: 'interaction',
    dependencies: ['search', 'ui-router'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('ui-search'),
    healthCheck: (_context, uiSearch) => typeof uiSearch?.handleSmartSearch === 'function'
        && typeof uiSearch?.resetSearchState === 'function'
        && typeof uiSearch?.cancelSmartSearch === 'function'
});
MocAI.registerSystemModule('offline', {
    downloadAllOffline, clearOfflineData, cancelDownload, checkStorageSize
}, {
    path: 'js/offline.js',
    layer: 'platform',
    dependencies: ['data-hub'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('offline'),
    healthCheck: (_context, offline) => typeof offline?.downloadAllOffline === 'function'
        && typeof offline?.clearOfflineData === 'function'
        && typeof offline?.cancelDownload === 'function'
        && typeof offline?.checkStorageSize === 'function'
});
MocAI.registerSystemModule('diagnostics', {
    runFullDiagnosis, auditStaticFiles, auditNetwork, auditWorks, auditAuthors, auditDictionaryDB, auditAIPipeline
}, {
    path: 'js/audit.js',
    layer: 'observability',
    dependencies: ['data-hub', 'capabilities'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('diagnostics'),
    healthCheck: (_context, diagnostics) => typeof diagnostics?.runFullDiagnosis === 'function'
        && typeof diagnostics?.auditAIPipeline === 'function'
});
MocAI.registerSystemModule('system-footprint', MocAI, {
    path: 'docs/repository-file-map.json',
    layer: 'governance',
    dependencies: ['capabilities'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('system-footprint'),
    initialize: () => MocAI.loadSystemFootprint(),
    healthCheck: async () => (await MocAI.loadSystemFootprint()).ok
});
MocAI.registerSystemModule('background-support', MocAI, {
    path: 'js/ai/moc-master.js',
    layer: 'platform-lifecycle',
    dependencies: ['core-state'],
    phases: ['data-ready'],
    methods: MocAI.getSystemCapabilityMethods('background-support'),
    initialize: () => MocAI.startBackgroundSupport(),
    healthCheck: () => MocAI.getBackgroundSupportStatus().started
});

// =====================================================================
// 2. HELPER: SVG SPARKLE ICON
// =====================================================================
function sparkleSvg(size = 12, color = 'currentColor') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="display:inline-block; vertical-align:middle; margin-right:6px; flex-shrink:0;" aria-hidden="true" focusable="false"><path d="M12 2v6M12 16v6M4.93 4.93l4.24 4.24M14.83 14.83l4.24 4.24M2 12h6M16 12h6M4.93 19.07l4.24-4.24M14.83 9.17l4.24-4.24"/></svg>`;
}

// =====================================================================
// 3. HIỆU ỨNG NỀN (CANVAS SÓNG NƯỚC & HẠT SƯƠNG)
// =====================================================================
function initWaterCanvas() {
    const canvas = document.getElementById('water-canvas');
    if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let ripples = [], animating = false;

    const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
    resize(); addEventListener('resize', resize);

    const createRipple = (x, y) => {
        if (ripples.length > 15) return;
        const color = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#8bb8a8';
        ripples.push({ x, y, r: 0, maxR: 30 + Math.random() * 20, a: 0.8, color });
        if (!animating) { animating = true; requestAnimationFrame(animate); }
    };

    const animate = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = ripples.length - 1; i >= 0; i--) {
            const p = ripples[i];
            p.r += 1.2; p.a -= 0.02;
            if (p.a <= 0 || p.r > p.maxR) { ripples.splice(i, 1); continue; }
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.strokeStyle = p.color; ctx.globalAlpha = p.a; ctx.lineWidth = 0.8; ctx.stroke();
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.6, 0, Math.PI * 2);
            ctx.strokeStyle = '#fff'; ctx.globalAlpha = p.a * 0.4; ctx.lineWidth = 0.5; ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (ripples.length) requestAnimationFrame(animate); else animating = false;
    };

    addEventListener('touchstart', e => { const t = e.touches[0]; if (t) createRipple(t.clientX, t.clientY); }, { passive: true });
    addEventListener('mousedown', e => { if (matchMedia('(pointer: fine)').matches) createRipple(e.clientX, e.clientY); }, { passive: true });
}

function initDewdrops() {
    const container = document.getElementById('dewdrop-container');
    if (!container || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    for (let i = 0; i < 20; i++) {
        const d = document.createElement('div');
        d.className = 'dewdrop';
        const size = Math.random() * 3 + 3;
        const dur = Math.random() * 20 + 25;
        const delay = -(Math.random() * dur);
        d.style.cssText = `width: ${size}px; height: ${size}px; left: ${Math.random() * 100}vw; animation-duration: ${dur}s; animation-delay: ${delay}s;`;
        container.appendChild(d);
    }
}

// =====================================================================
// 4. THI PHÁP HỌC (POETRY ANALYZER)
// =====================================================================
const POETRY_ANALYZER = (() => {
    function getTone(s) {
        const nfd = s.normalize('NFD');
        return (nfd.includes('\u0301') || nfd.includes('\u0303') || nfd.includes('\u0309') || nfd.includes('\u0323')) ? 'T' : 'B';
    }

    function getRhymePart(word) {
        if (!word) return '';
        const decomposed = word.toLowerCase().normalize('NFD');
        const clean = decomposed.replace(/[\u0300\u0301\u0303\u0309\u0323]/g, '').normalize('NFC');
        const vowels = 'aăâeêioôơuưy';
        const pattern = new RegExp(`[${vowels}]+[^${vowels}]*$`, 'u');
        const match = clean.match(pattern);
        return match ? match[0] : clean.slice(-2);
    }

    function analyzeBangTrac(text) {
        const lines = text.split('\n').map(l => l.trim()).filter(l => l.length);
        return lines.map((line, i) => {
            const syl = line.match(/[\p{L}\p{N}]+/gu) || [];
            return {
                lineNum: i + 1,
                text: line,
                count: syl.length,
                pattern: syl.map(getTone).join(' - '),
                lastSyllable: syl[syl.length - 1] || ''
            };
        });
    }

    function detectForm(lines) {
        const counts = lines.map(line => line.count);
        const n = counts.length;
        if (!n) return { form: 'Chưa xác định', confidence: 'thấp', note: 'Không có câu thơ để phân tích.' };

        const uniform = counts.every(count => count === counts[0]);
        const c = counts[0];

        if (n === 2 && c === 7) return { form: 'Thất ngôn (2 câu)', confidence: 'trung bình', note: '2 câu × 7 tiếng' };
        if (n === 4 && c === 7) return { form: 'Có dạng thất ngôn tứ tuyệt', confidence: 'trung bình', note: '4 câu × 7 tiếng' };
        if (n === 8 && c === 7) return { form: 'Có dạng thất ngôn bát cú', confidence: 'trung bình', note: '8 câu × 7 tiếng' };

        if (n >= 2 && counts[0] === 6 && counts[1] === 8) {
            const strict = n % 2 === 0 && counts.every((value, index) => value === (index % 2 === 0 ? 6 : 8));
            if (strict) return { form: 'Có dạng lục bát', confidence: 'trung bình', note: 'Luân phiên 6-8 đều' };
            return { form: 'Hình thức sáu-tám (biến thể)', confidence: 'trung bình', note: 'Có câu 6-8' };
        }
        if (!uniform) return { form: 'Thơ tự do hoặc biến thể', confidence: 'thấp', note: `Số tiếng: ${counts.join(' - ')}` };
        return { form: `Thơ ${c} tiếng`, confidence: 'trung bình', note: `${n} câu × ${c} tiếng` };
    }

    function checkRhymeDetails(lines) {
        const result = { chan: [], lung: [], lien: [], cach: [] };
        const lastSyl = lines.map(l => l.lastSyllable);
        const rhymeParts = lastSyl.map(getRhymePart);

        for (let i = 0; i < lines.length; i++)
            for (let j = i + 1; j < lines.length; j++) {
                const match = rhymeParts[i] === rhymeParts[j] && rhymeParts[i] !== '';
                result.chan.push({ text: `Câu ${i + 1} & Câu ${j + 1} ("${lastSyl[i]}" - "${lastSyl[j]}")`, isMatch: match, rhyme: rhymeParts[i] });
            }

        for (let i = 0; i < lines.length - 1; i++) {
            const ep = rhymeParts[i];
            const nw = lines[i + 1].text.match(/[\p{L}\p{N}]+/gu) || [];
            for (let k = 0; k < nw.length - 1; k++) {
                if (getRhymePart(nw[k]) === ep && ep !== '') {
                    result.lung.push({ text: `Cuối câu ${i + 1} vần với chữ ${k + 1} câu ${i + 2} ("${nw[k]}")`, isMatch: true, rhyme: ep });
                }
            }
        }

        for (let i = 0; i < lines.length - 1; i += 2) {
            const m = rhymeParts[i] === rhymeParts[i + 1] && rhymeParts[i] !== '';
            result.lien.push({ text: `Câu ${i + 1} & Câu ${i + 2}`, isMatch: m, rhyme: rhymeParts[i] });
        }

        for (let i = 0; i < lines.length - 2; i += 2) {
            const m = rhymeParts[i] === rhymeParts[i + 2] && rhymeParts[i] !== '';
            result.cach.push({ text: `Câu ${i + 1} & Câu ${i + 3}`, isMatch: m, rhyme: rhymeParts[i] });
        }

        return { lastSyllables: lastSyl, rhymeParts, details: result };
    }

    function generateReport(text) {
        const bangTrac = analyzeBangTrac(text);
        if (!bangTrac.length) return null;
        const form = detectForm(bangTrac);
        const rhymes = checkRhymeDetails(bangTrac);
        const symbols = findSymbols(text);
        return { bangTrac, form, rhymes, symbols };
    }

    return { generateReport };
})();

// =====================================================================
// 5. EXECUTE PIPELINE — Phân tích Thi Pháp Học
// =====================================================================
async function executePipeline() {
    const input = document.getElementById('analyze-input') || document.getElementById('poemInput');
    const panel = document.getElementById('analyze-result') || document.getElementById('results-panel');
    if (!input || !panel) return;

    const raw = input.value;
    if (!raw.trim()) {
        panel.innerHTML = `
            <div class="result-step" style="border-left-color:var(--accent-gold);">
                <p style="font-style:italic;color:var(--text-muted);text-align:center;">
                    Mời Bạn nhập một bài thơ — ta sẽ cùng ngắm.
                </p>
            </div>
        `;
        return;
    }

    const report = POETRY_ANALYZER.generateReport(raw);
    if (!report) { panel.innerHTML = ''; return; }

    const workName = 'Bài thơ của Bạn';
    const reflection = await MocAI.analyzePoem(raw, {
        title: workName,
        question: raw,
        prompts: APP_DATA.CONTEMPLATIVE_PROMPTS || {}
    });
    const praise = { commentary: reflection.praiseCommentary || '' };
    const goiMo = { commentary: reflection.goiMoCommentary || '' };
    const contemplativeQuestions = Array.isArray(reflection.contemplativeQuestions)
        ? reflection.contemplativeQuestions
        : [];

    const tier0 = `
        <div style="margin-bottom: 20px; padding: 15px; background: rgba(139,184,168,0.05); border-radius: 8px; border: 1px dashed var(--border-color);">
            <div style="font-size: 0.8rem; text-transform: uppercase; color: var(--text-muted); margin-bottom: 8px; font-family: var(--font-body); font-weight: bold;">Bài thơ của Bạn</div>
            <div style="font-style: italic; line-height: 1.8; white-space: pre-wrap; color: var(--text-main); font-size: 1.1rem;">${escapeHTML(raw)}</div>
        </div>
    ` + report.bangTrac.map(l =>
        `<div class="line-row" style="border-bottom:none!important;padding:8px 0;">
            <span style="color:var(--text-muted);font-size:0.85rem;min-width:30px;">${String(l.lineNum).padStart(2, '0')}</span>
            <span style="flex:1;text-align:center;padding:0 10px;">${escapeHTML(l.text)}</span>
            <span class="pattern-text">${escapeHTML(l.pattern)}</span>
        </div>`
    ).join('');

    const renderRhyme = (title, arr, color) => {
        const matches = arr.filter(i => i.isMatch);
        const groups = {};
        matches.forEach(i => {
            if (!groups[i.rhyme]) groups[i.rhyme] = { cauSet: new Set(), wordSet: new Set() };
            (i.text.match(/Câu \d+/g) || []).forEach(n => groups[i.rhyme].cauSet.add(n.replace('Câu ', '')));
            (i.text.match(/"([^"]+)"/g) || []).forEach(w => groups[i.rhyme].wordSet.add(w.replace(/"/g, '')));
        });
        const list = Object.entries(groups).map(([r, d]) =>
            `<li style="margin-bottom:12px;display:flex;justify-content:space-between;padding:12px 16px;background:rgba(139,184,168,0.06);border-radius:10px;flex-wrap:wrap;gap:16px;">
                <span style="flex:1;min-width:220px;line-height:1.5;">Câu ${Array.from(d.cauSet).sort((a, b) => a - b).join(', ')}</span>
                <span style="color:${color};font-weight:700;">${ICONS.check} cùng vần [${escapeHTML(r)}]</span>
            </li>`
        ).join('');
        return `<div style="margin-bottom:24px;">
            <strong style="display:block;margin-bottom:12px;color:${color};font-size:0.85rem;text-transform:uppercase;">${title}</strong>
            <ul style="padding-left:0;list-style:none;margin:0;">${list}</ul>
        </div>`;
    };

    const hChan = report.rhymes.details.chan.some(r => r.isMatch);
    const hLung = report.rhymes.details.lung.some(r => r.isMatch);
    const hLien = report.rhymes.details.lien.some(r => r.isMatch);
    const hCach = report.rhymes.details.cach.some(r => r.isMatch);
    let rhymeHtml = '';
    if (hChan) rhymeHtml += renderRhyme('1. Vần chân', report.rhymes.details.chan, 'var(--accent)');
    if (hLung) rhymeHtml += renderRhyme('2. Vần lưng', report.rhymes.details.lung, 'var(--accent-gold)');
    if (hLien) rhymeHtml += renderRhyme('3. Vần liền', report.rhymes.details.lien, 'var(--text-main)');
    if (hCach) rhymeHtml += renderRhyme('4. Vần cách', report.rhymes.details.cach, 'var(--text-muted)');
    if (!hChan && !hLung && !hLien && !hCach) {
        rhymeHtml = `<p style="font-style:italic;color:var(--text-muted);padding:15px 0;text-align:center;">Chưa tìm thấy vần rõ ràng — đây có thể là thơ tự do.</p>`;
    }

    const tier1 = `
        <div style="margin-bottom:20px;">
            <strong>Thể thơ:</strong> ${escapeHTML(report.form.form)}
            <span style="color:var(--text-muted);font-size:0.85rem;"> — ${escapeHTML(report.form.note)}</span>
        </div>
        ${rhymeHtml}
    `;

    const tier2 = !report.symbols.length
        ? `<p style="font-style:italic;color:var(--text-muted);">Không phát hiện biểu tượng đặc biệt.</p>`
        : report.symbols.map(s => `<div class="symbol-row" style="padding:8px 0;">
            <span class="symbol-keyword">${escapeHTML(s.keyword)}</span>
            <span class="symbol-meaning"><em style="font-size:0.8rem;">[${escapeHTML(s.type)}]</em> ${escapeHTML(s.mean)}</span>
        </div>`).join('');

    const tier3 = renderContemplativeQuestions(contemplativeQuestions);

    const safePraise = sanitizeHTML(praise.commentary || 'Cần thêm thời gian để cảm nhận trọn vẹn vẻ đẹp của bài thơ.');
    const safeGoiMo = sanitizeHTML(goiMo.commentary || 'Có một chiều sâu ta muốn cùng Bạn đào thêm, nhưng cần đọc chậm hơn.');

    const tier4 = `
        <div style="background: #ffffff; padding: 18px; border-radius: 10px; border-left: 4px solid var(--accent); box-shadow: 0 4px 15px rgba(0,0,0,0.06);">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:10px;">
                <div style="display:flex; align-items:center; gap:6px; font-weight:700; color: var(--accent-text); text-transform:uppercase; font-size:0.8rem;">
                    ${sparkleSvg(12, 'var(--accent-text)')} Khúc Tán Thưởng
                </div>
                ${renderCopyButton(praise.commentary || '', 'Chép')}
            </div>
            <p style="font-style: italic; color: var(--text-main); line-height: 1.7; margin-bottom: 0; font-size: 1.05rem;">
                ${safePraise}
            </p>
        </div>
    `;

    const tier5 = `
        <div style="background: #ffffff; padding: 18px; border-radius: 10px; border-left: 4px solid #a36b6b; box-shadow: 0 4px 15px rgba(0,0,0,0.06);">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:10px;">
                <div style="display:flex; align-items:center; gap:6px; font-weight:700; color: #a36b6b; text-transform:uppercase; font-size:0.8rem;">
                    ${sparkleSvg(12, '#a36b6b')} Lời Gợi Mở
                </div>
                ${renderCopyButton(goiMo.commentary || '', 'Chép')}
            </div>
            <p style="font-style: italic; color: var(--text-main); line-height: 1.7; margin-bottom: 0; font-size: 1.05rem;">
                ${safeGoiMo}
            </p>
        </div>
    `;

    panel.innerHTML = `
        <div class="result-step" style="border-left-color: var(--text-muted);">
            <div class="step-title">Thanh điệu &amp; Nhịp điệu</div>
            ${tier0}
        </div>
        <div class="result-step" style="border-left-color: var(--accent);">
            <div class="step-title">Thể thơ &amp; Vần</div>
            ${tier1}
        </div>
        <div class="result-step" style="border-left-color: var(--accent-gold);">
            <div class="step-title">Biểu tượng &amp; Điển tích</div>
            ${tier2}
        </div>
        <div class="result-step" style="border-left-color: #8b5a2b;">
            <div class="step-title">Gợi mở chiêm nghiệm</div>
            ${tier3}
        </div>
        <div class="result-step" style="border-left-color: var(--accent-text); background: #ffffff !important; box-shadow: 0 10px 30px rgba(26, 82, 50, 0.08);">
            <div class="step-title">Góc Nhìn Từ Văn Đạo</div>
            <div style="display: flex; flex-direction: column; gap: 15px; margin-top: 15px;">
                ${tier4}
                ${tier5}
            </div>
        </div>
    `;
}

// =====================================================================
// 6. LOAD DATA (PROGRESSIVE LOADING)
// =====================================================================
const safeFetch = async (url, fallback = []) => {
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } catch (e) {
        console.warn(`[SYSTEM] Lỗi tải file ${url}:`, e);
        return fallback;
    }
};

function buildGlobalIndex() {
    STATE.GLOBAL_INDEX.clear();
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    STATE.GLOBAL_RECORDS.length = 0;

    const addToIndex = (arr, group) => {
        if (!Array.isArray(arr)) return;
        arr.forEach(item => {
            if (!item?.id) return;
            if (!item?.title && !item?.name) return;

            const key = `${group}:${item.id}`;
            const record = { key, id: item.id, group, type: group, data: item };
            if (STATE.GLOBAL_INDEX_BY_KEY.has(key)) return;
            STATE.GLOBAL_INDEX_BY_KEY.set(key, record);
            STATE.GLOBAL_RECORDS.push(record);
            if (!STATE.GLOBAL_INDEX.has(item.id)) STATE.GLOBAL_INDEX.set(item.id, record);
        });
    };

    addToIndex(APP_DATA.THEORY_DATA, 'triet-thuyet');
    addToIndex(APP_DATA.AUTHOR_DATA, 'ky-tai');
    addToIndex(APP_DATA.WORKS_DATA, 'tinh-hoa');
    addToIndex(APP_DATA.THE_LOAI_DATA, 'the-loai');
}

async function loadAllData() {
    try {
        const [quotes, works] = await Promise.all([
            safeFetch('./data/data-danh-ngon.json', []),
            safeFetch('./data/data-tac-pham.json', [])
        ]);

        APP_DATA.QUOTES_DATA = Array.isArray(quotes) ? quotes : [];
        APP_DATA.WORKS_DATA = Array.isArray(works) ? works : [];

        initMainFilters();
        if (APP_DATA.QUOTES_DATA.length > 0) {
            renderRandomQuote();
            if (STATE.quoteIntervalId) clearInterval(STATE.quoteIntervalId);
            STATE.quoteIntervalId = setInterval(renderRandomQuote, 6000);
        } else {
            const qContainer = document.getElementById('daily-quote-container');
            if (qContainer) qContainer.innerHTML = `<p style="text-align:center; font-style:italic; color:var(--text-muted); padding: 20px;">Không có dữ liệu danh ngôn.</p>`;
        }

        const scheduleBackgroundTask = typeof window !== 'undefined'
            && typeof window.requestIdleCallback === 'function'
            ? callback => window.requestIdleCallback(callback, { timeout: 1500 })
            : callback => setTimeout(callback, 0);

        await new Promise(resolveBackgroundLoad => {
            scheduleBackgroundTask(async () => {
                try {
                    console.log("[SYSTEM] Bắt đầu tải dữ liệu tầng 2 (Background)...");
                    const results = await Promise.all([
                        safeFetch('./data/data-ly-thuyet.json', []),
                        safeFetch('./data/data-tac-gia.json', []),
                        safeFetch('./data/data-loi-binh.json', {}),
                        safeFetch('./data/data-the-loai.json', {}),
                        safeFetch('./data/data-van-khi.json', { config: {}, advice: {} }),
                        safeFetch('./data/data-tu-dien-the-loai.json', []),
                        safeFetch('./data/contemplative-prompts.json', {})
                    ]);

                    const asArray = value => Array.isArray(value) ? value : [];
                    const asObject = value =>
                        value && typeof value === 'object' && !Array.isArray(value) ? value : {};
                    const fortuneData = asObject(results[4]);

                    APP_DATA.THEORY_DATA = asArray(results[0]);
                    APP_DATA.AUTHOR_DATA = asArray(results[1]);
                    APP_DATA.COMMENTARY_DATA = asObject(results[2]);
                    APP_DATA.CATEGORY_NAMES = asObject(results[3]);
                    APP_DATA.FORTUNE_CONFIG = asObject(fortuneData.config);
                    APP_DATA.FORTUNE_ADVICE = asObject(fortuneData.advice);
                    APP_DATA.THE_LOAI_DATA = asArray(results[5]);
                    APP_DATA.CONTEMPLATIVE_PROMPTS = asObject(results[6]);

                    initMainFilters();
                    const coordination = await MocAI.coordinateSystem('data-ready', {
                        recordCount: STATE.GLOBAL_RECORDS.length,
                        dataReady: true
                    });
                    if (!coordination.ok) {
                        console.warn('[MỘC SYSTEM] Một số module chưa sẵn sàng:', coordination.modules);
                    }
                    renderEncyclopedia();
                    refreshNetworkStatus();

                    if (isContemplativeReady()) {
                        const dimCount = Object.keys(APP_DATA.CONTEMPLATIVE_PROMPTS).filter(k => !k.startsWith('_')).length;
                        console.log(`[SYSTEM] Contemplative Prompts: ${dimCount} chiều kích đã sẵn sàng.`);
                    } else {
                        console.info(`[SYSTEM] Contemplative Prompts chưa sẵn sàng — dùng câu hỏi cơ bản.`);
                    }
                    console.log("[SYSTEM] Đã tải xong toàn bộ dữ liệu ngầm.");
                } catch (backgroundError) {
                    console.error("[SYSTEM] Không thể hoàn tất tải dữ liệu nền:", backgroundError);
                } finally {
                    resolveBackgroundLoad();
                }
            });
        });

    } catch (err) {
        console.error("[SYSTEM] Lỗi nghiêm trọng khi tải dữ liệu:", err);
    } finally {
        initWaterCanvas();
        initDewdrops();
    }
}

const DISPLAYABLE_QUOTE_STATUSES = new Set(['verified', 'original-in-repository']);

function getDisplayableQuotes() {
    return (Array.isArray(APP_DATA.QUOTES_DATA) ? APP_DATA.QUOTES_DATA : [])
        .filter(quote =>
            quote && typeof quote === 'object' && !Array.isArray(quote)
            && typeof quote.text === 'string' && quote.text.trim()
            && DISPLAYABLE_QUOTE_STATUSES.has(quote.verificationStatus)
        );
}

function renderRandomQuote() {
    const c = document.getElementById('daily-quote-container');
    const eligibleQuotes = getDisplayableQuotes();
    if (!c || eligibleQuotes.length === 0) return;

    c.style.opacity = 0;
    setTimeout(() => {
        let newIndex;
        do {
            newIndex = Math.floor(Math.random() * eligibleQuotes.length);
        } while (eligibleQuotes.length > 1 && newIndex === STATE.currentQuoteIndex);
        STATE.currentQuoteIndex = newIndex;
        const quote = eligibleQuotes[STATE.currentQuoteIndex];

        const author = typeof quote.author === 'string' && quote.author.trim()
            ? quote.author
            : 'Khuyết danh';
        c.innerHTML = `<p class="quote-text">${escapeHTML(quote.text)}</p><p class="quote-author">${escapeHTML(author)}</p>`;
        c.style.opacity = 1;
    }, 500);
}

// =====================================================================
// 7. BÓI THƠ (FATE MODAL)
// =====================================================================
async function randomPoem() {
    const validWorks = getRecommendationWorks(APP_DATA.WORKS_DATA)
        .filter(work => work.recordType !== 'collection');
    if (!validWorks.length) {
        return showAlert('Kho tác phẩm chưa có nội dung đủ để tạo gợi ý đọc.', 'Thông báo');
    }

    const overlay = document.getElementById('fate-modal-overlay');
    const loadingEl = document.getElementById('fate-loading');
    const resultEl = document.getElementById('fate-result');
    const badge = document.getElementById('fate-badge');
    const titleEl = document.getElementById('fate-title');
    const excerptEl = document.getElementById('fate-excerpt');
    const commentaryEl = document.getElementById('fate-commentary');
    const gotoBtn = document.getElementById('fate-goto-btn');

    if (!overlay || !resultEl) return;

    overlay.style.display = 'flex';
    void overlay.offsetWidth;
    overlay.classList.add('show');

    loadingEl?.classList.remove('hidden');
    resultEl.classList.remove('show');

    const randomWork = validWorks[Math.floor(Math.random() * validWorks.length)];

    let fullContent = typeof randomWork.content === 'string' ? randomWork.content : '';
    try {
        const detail = await MocAI.getRecordDetail(randomWork.id);
        if (typeof detail?.content === 'string' && detail.content.trim()) {
            fullContent = detail.content.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        }
    } catch (e) {
        console.warn("Không tải được chi tiết:", e);
    }

    const enhancedWork = { ...randomWork, content: fullContent };

    const fortuneRequestContext = MocAI.createRequestContext(enhancedWork.id || enhancedWork.title || 'fortune');
    const analysis = await MocAI.analyzeWork(enhancedWork, { requestContext: fortuneRequestContext });
    const fortuneKey = MocAI.calculateFortune();
    const aiResult = MocAI.synthesizeFortune(enhancedWork, fortuneKey, analysis, {
        requestContext: fortuneRequestContext
    });
    const fortuneInfo = aiResult.fortuneInfo || {};
    const safeFortuneColor = /^#[0-9a-f]{3,8}$/i.test(String(fortuneInfo.color || ''))
        ? fortuneInfo.color
        : 'var(--accent-gold)';
    const attributionLabel = formatWorkAttribution(randomWork);
    const attributionNote = randomWork.authorshipStatus === 'disputed'
        ? String(randomWork.attributionNote || 'Tác quyền của bản ghi còn có ý kiến khác nhau.')
        : '';

    loadingEl?.classList.add('hidden');
    resultEl.classList.add('show');

    if (badge) {
        badge.style.display = 'none';
    }

    if (titleEl) {
        titleEl.innerHTML = `
            <span style="font-size: 0.85rem; color: var(--text-muted); display: block; margin-bottom: 8px; font-family: var(--font-body); text-transform: uppercase; letter-spacing: 2px;">Bạn đã bốc được</span>
            <span class="fate-work-title">${escapeHTML(randomWork.title || '')}</span>
            <span style="font-size: 1rem; color: var(--accent-text); display: block; margin-top: 5px; font-family: var(--font-body); font-style: italic;">— ${escapeHTML(attributionLabel)} —</span>
            ${attributionNote ? `<span class="attribution-note">${escapeHTML(attributionNote)}</span>` : ''}
        `;
    }

    if (excerptEl) {
        const excerpt = randomWork.desc || randomWork.description || (fullContent ? fullContent.substring(0, 100) + '...' : '');
        excerptEl.textContent = `“${excerpt}”`;
    }

    if (commentaryEl) {
        const goiMoText = aiResult.goiMoCommentary || aiResult.criticCommentary || '';

        commentaryEl.innerHTML = `
            <div style="margin-bottom:18px; color:var(--accent-text); font-style:italic; line-height:1.8; text-align:center;">
                ${sanitizeHTML(aiResult.bridgeText || '')}
            </div>
            
            <div class="fortune-reflection-card">
                <div class="fortune-reflection-header">
                    <div class="fortune-reflection-title">
                        ${sparkleSvg(12, 'var(--accent-text)')} Lời bình
                    </div>
                    <div class="fortune-reflection-badge">
                        Khí vận: ${escapeHTML(fortuneInfo.name || 'Bình hòa')}
                    </div>
                </div>
                <p class="fortune-reflection-text">${sanitizeHTML(aiResult.fortuneReflection || '')}</p>
            </div>
            
            <div style="display: flex; flex-direction: column; gap: 12px; margin-bottom: 20px; text-align: left;">
                <div style="background: rgba(139, 184, 168, 0.05); padding: 12px 15px; border-radius: 8px; border-left: 3px solid var(--accent);">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:5px;">
                        <div style="font-weight:700; color: var(--accent-text); text-transform:uppercase; font-size:0.75rem;">
                            ${sparkleSvg(11, 'var(--accent-text)')} Khúc Tán Thưởng
                        </div>
                        ${renderCopyButton(aiResult.praiseCommentary || '', 'Chép')}
                    </div>
                    <p style="margin:0; line-height:1.6; font-size:0.95rem;">${sanitizeHTML(aiResult.praiseCommentary || '')}</p>
                </div>
                <div style="background: rgba(163, 107, 107, 0.05); padding: 12px 15px; border-radius: 8px; border-left: 3px solid #a36b6b;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:5px;">
                        <div style="font-weight:700; color: #a36b6b; text-transform:uppercase; font-size:0.75rem;">
                            ${sparkleSvg(11, '#a36b6b')} Lời Gợi Mở
                        </div>
                        ${renderCopyButton(goiMoText, 'Chép')}
                    </div>
                    <p style="margin:0; line-height:1.6; font-size:0.95rem;">${sanitizeHTML(goiMoText)}</p>
                </div>
            </div>
            
            <div style="background:rgba(139,184,168,0.05); padding:15px; border-radius:8px; border-left:3px solid ${safeFortuneColor}; font-size:0.95rem; line-height:1.7; text-align: left;">
                <div style="font-weight:700; color:var(--accent-text); margin-bottom:10px; text-transform:uppercase; font-size:0.8rem;">
                    ${sparkleSvg(12, 'var(--accent-text)')} Lời khuyên
                </div>
                ${sanitizeHTML(aiResult.adviceHtml || '').replace(/(Nên|Tránh):/gi, '<strong style="color: var(--accent-text); font-weight: 700;">$1:</strong>')}
            </div>
            

        `;
    }

    if (gotoBtn) {
        gotoBtn.innerHTML = `Đọc toàn bộ tác phẩm ${ICONS.arrowRight}`;
        gotoBtn.onclick = () => {
            overlay.classList.remove('show');
            setTimeout(() => { overlay.style.display = 'none'; }, 300);
            MocAI.navigateToRecord({
                id: randomWork.id,
                group: 'tinh-hoa',
                title: randomWork.title,
                author: randomWork.author
            });
        };
    }

}

// =====================================================================
// 9. TRIGGER SMART SEARCH
// =====================================================================
window.triggerSmartSearch = (inputId, containerId, filterBarId, paginationId) => {
    const config = {
        inputId, containerId, filterBarId, paginationId,
        fallbackRenderFn: () => { STATE.currentPage = 1; renderHeritage(); }
    };
    return MocAI.invokeCapability('system:ui-search', 'handleSmartSearch', [config], { target: inputId });
};

// =====================================================================
// 10. MẠNG LƯỚI TRI THỨC (NETWORK STATUS)
// =====================================================================
function refreshNetworkStatus() {
    const nodesEl = document.querySelector('.network-nodes');
    if (!nodesEl) return;
    const nodes = [
        { label: 'Triết Thuyết', records: APP_DATA.THEORY_DATA },
        { label: 'Kỳ Tài', records: APP_DATA.AUTHOR_DATA },
        { label: 'Tinh Hoa', records: APP_DATA.WORKS_DATA },
        { label: 'Thể Loại', records: APP_DATA.THE_LOAI_DATA }
    ];
    nodesEl.innerHTML = nodes.map(node => {
        const ready = Array.isArray(node.records) && node.records.length > 0;
        const status = ready ? 'online' : 'offline';
        const statusText = ready ? 'Sẵn sàng' : 'Không tải được';
        return `<div class="network-node-row"><span class="network-node-label">${node.label}</span><span class="network-node-status ${status}">${statusText}</span></div>`;
    }).join('');
}

// =====================================================================
// 11. XUẤT CÁC HÀM RA WINDOW TOÀN CỤC
// =====================================================================
window.executePipeline = executePipeline;
window.randomPoem = randomPoem;
window.switchView = viewId => MocAI.switchView(viewId);
window.toggleMobileMenu = toggleMobileMenu;
window.gotoEncyclopediaById = target => MocAI.navigateToRecord(target);
window.filterMainCategory = filterMainCategory;
window.filterSubGenre = filterSubGenre;
window.filterEncyclopediaGroup = filterEncyclopediaGroup;
window.searchEncyclopedia = searchEncyclopedia;
window.changePage = changePage;
window.audit = () => MocAI.invokeCapability('system:diagnostics', 'runFullDiagnosis', [], { target: 'full-diagnosis' });

window.handleSearchInput = function (inputId = 'encyclopedia-search', btnId = 'clear-search-btn') {
    const input = document.getElementById(inputId);
    const clearBtn = document.getElementById(btnId);
    if (!input || !clearBtn) return;
    if (input.value.length > 0) clearBtn.classList.add('show');
    else clearBtn.classList.remove('show');
};

window.clearSearch = function (inputId = 'encyclopedia-search', btnId = 'clear-search-btn', type = 'encyclopedia') {
    const input = document.getElementById(inputId);
    const clearBtn = document.getElementById(btnId);
    if (!input) return;

    input.value = '';
    if (clearBtn) clearBtn.classList.remove('show');

    import('./ask-dao.js').then(m => {
        if (type === 'heritage') {
            m.resetSearchState({
                inputId: inputId,
                containerId: 'heritage-grid',
                btnId: btnId,
                filterBarId: 'main-filter-bar',
                paginationId: 'pagination-container',
                fallbackRenderFn: () => { STATE.currentPage = 1; renderHeritage(); }
            });
        } else {
            m.resetSearchState({
                inputId: inputId,
                containerId: 'encyclopedia-container',
                btnId: btnId,
                filterBarId: 'encyclopedia-filter-bar',
                paginationId: 'encyclopedia-pagination',
                fallbackRenderFn: renderEncyclopedia
            });
        }
    });
};

function initServiceWorkerUpdates() {
    if (!('serviceWorker' in navigator)) return;

    const banner = document.getElementById('update-banner');
    const updateButton = document.getElementById('update-btn');
    const dismissButton = document.getElementById('dismiss-btn');
    let registration = null;
    let waitingWorker = null;
    let wasControlled = Boolean(navigator.serviceWorker.controller);
    let reloadPending = false;

    const showBanner = worker => {
        if (!worker || !wasControlled || !banner) return;
        waitingWorker = worker;
        banner.classList.add('show');
        banner.setAttribute('aria-hidden', 'false');
    };

    const observeRegistration = currentRegistration => {
        registration = currentRegistration;
        if (registration.waiting) showBanner(registration.waiting);

        registration.addEventListener('updatefound', () => {
            const installing = registration.installing;
            if (!installing) return;

            installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                    showBanner(registration.waiting || installing);
                }
            });
        });
    };

    updateButton?.addEventListener('click', () => {
        if (!waitingWorker || updateButton.disabled) return;
        updateButton.disabled = true;
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    });

    dismissButton?.addEventListener('click', () => {
        banner?.classList.remove('show');
        banner?.setAttribute('aria-hidden', 'true');
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!wasControlled) {
            wasControlled = true;
            if (registration?.waiting) showBanner(registration.waiting);
            return;
        }
        if (reloadPending) return;
        reloadPending = true;
        window.location.reload();
    });

    navigator.serviceWorker.register('./sw.js?v=1.5.8')
        .then(observeRegistration)
        .catch(error => console.error('[SERVICE WORKER] Đăng ký thất bại:', error));
}

// =====================================================================
// 12. KHỞI CHẠY (BOOTSTRAP) VÀ GẮN SỰ KIỆN
// =====================================================================
const initializeApplication = async () => {
    // Mộc theo dõi trạng thái online/offline và vòng đời trang trong nền.
    // Đây là giám sát thụ động; không chạy LLM khi người dùng ẩn/đóng trang.
    MocAI.startBackgroundSupport();

    const mobileMenuButton = document.getElementById('mobile-menu-btn');
    mobileMenuButton?.addEventListener('click', toggleMobileMenu);

    if (navigator.storage && navigator.storage.persist) {
        navigator.storage.persist()
            .then(granted => {
                if (granted) console.log("[MỘC] Đã được cấp quyền lưu trữ vĩnh viễn.");
            })
            .catch(error => console.info("[MỘC] Không thể xin quyền lưu trữ lâu dài:", error));
    }

    initServiceWorkerUpdates();

    // 12.1. Bói Thơ
    document.getElementById('draw-literary-fate-btn')?.addEventListener('click', randomPoem);
    document.getElementById('btn-daily-poem')?.addEventListener('click', randomPoem);

    document.getElementById('fate-close-btn')?.addEventListener('click', () => {
        const o = document.getElementById('fate-modal-overlay');
        o.classList.remove('show');
        setTimeout(() => o.style.display = 'none', 300);
    });
    document.getElementById('fate-modal-overlay')?.addEventListener('click', (e) => {
        if (e.target.id === 'fate-modal-overlay') {
            e.target.classList.remove('show');
            setTimeout(() => e.target.style.display = 'none', 300);
        }
    });

    // 12.2. Splash Screen & Load Data
    const splash = document.getElementById('jade-splash');
    const status = document.getElementById('bootStatusText');
    const qc = document.querySelector('.boot-quote');
    const qt = document.getElementById('splash-quote-text');

    await new Promise(r => setTimeout(r, 800));
    if (status) status.textContent = "Đang kết nối tri thức...";
    const t0 = Date.now();
    try {
        await loadAllData();
    } catch (e) {
        console.error(e);
        if (status) status.textContent = "Kết nối yếu...";
        await new Promise(r => setTimeout(r, 1000));
    }

    const splashQuotes = getDisplayableQuotes();
    if (splashQuotes.length && qc && qt) {
        const quote = splashQuotes[Math.floor(Math.random() * splashQuotes.length)];
        const author = typeof quote.author === 'string' && quote.author.trim()
            ? quote.author
            : 'Khuyết danh';
        qt.innerHTML = `&ldquo;${escapeHTML(quote.text)}&rdquo; <br><span style="font-size:0.8rem;opacity:0.7;margin-top:8px;display:inline-block;">— ${escapeHTML(author)} —</span>`;
        qc.classList.add('show');
    }

    const minSplash = 4000;
    const remaining = Math.max(0, minSplash - (Date.now() - t0));

    if (remaining > 0) {
        if (status) status.textContent = "Sẵn sàng trải nghiệm...";
        
        await new Promise(resolve => {
            let tapCount = 0;
            const requiredTaps = 3;
            const timer = setTimeout(finish, remaining);

            function finish() {
                clearTimeout(timer);
                document.removeEventListener('click', handleTap);
                document.removeEventListener('touchstart', handleTap);
                resolve();
            }

            function handleTap() {
                if (!document.getElementById('jade-splash')) return;
                tapCount++;
                if (tapCount >= requiredTaps) finish();
            }

            document.addEventListener('click', handleTap);
            document.addEventListener('touchstart', handleTap);
        });
    } else {
        if (status) status.textContent = "Sẵn sàng trải nghiệm...";
    }

    if (splash) {
        const silkOverlay = document.getElementById('silkTransition');
        if (silkOverlay) {
            silkOverlay.classList.remove('entering', 'leaving', 'active');
            void silkOverlay.offsetWidth;
            silkOverlay.classList.add('active', 'entering');
        }
        splash.classList.add('leaving');
        setTimeout(() => { splash.remove(); }, 500);
        setTimeout(() => {
            if (silkOverlay) silkOverlay.classList.remove('active', 'entering');
        }, 1000);
    }

    try {
        const draft = localStorage.getItem('vandao_draft_poem');
        if (draft) {
            const pi = document.getElementById('analyze-input') || document.getElementById('poemInput');
            if (pi) pi.value = draft;
            localStorage.removeItem('vandao_draft_poem');
        }
    } catch (storageError) {
        console.info('[MỘC] Không thể khôi phục bản nháp từ bộ nhớ cục bộ:', storageError);
    }

    const analyzeButton = document.getElementById('btn-analyze');
    const analyzePanel = document.getElementById('analyze-result') || document.getElementById('results-panel');
    analyzeButton?.addEventListener('click', async () => {
        if (analyzeButton.disabled) return;
        const originalLabel = analyzeButton.textContent || 'Phân Tích';
        analyzeButton.disabled = true;
        analyzeButton.setAttribute('aria-busy', 'true');
        analyzeButton.textContent = 'Đang phân tích...';
        try {
            await executePipeline();
        } catch (error) {
            console.error('[THI PHÁP] Không thể hoàn tất phân tích:', error);
            if (analyzePanel) {
                analyzePanel.textContent = 'Chưa thể hoàn tất phân tích. Hãy kiểm tra nội dung rồi thử lại.';
            }
        } finally {
            analyzeButton.disabled = false;
            analyzeButton.removeAttribute('aria-busy');
            analyzeButton.textContent = originalLabel;
        }
    });

    const setupSearchEvents = (inputId, containerId, filterBarId, paginationId, fallbackFn, btnId) => {
        const input = document.getElementById(inputId);
        if (!input) return;

        const config = {
            inputId,
            containerId,
            btnId,
            filterBarId,
            paginationId,
            fallbackRenderFn: fallbackFn
        };

        const renderInputState = debounce(() => {
            if (!input.value.trim()) {
                resetSearchState(config);
            } else {
                fallbackFn();
            }
        }, 300);

        // Deep links must cancel both the active Mộc request and any queued
        // debounced catalogue render before the router selects its target.
        if (inputId === 'encyclopedia-search') {
            MocAI.setNavigationSearchCanceller(() => {
                renderInputState.cancel();
                cancelSmartSearch(config);
            });
        }
        input.addEventListener('input', () => {
            // Invalidate an in-flight answer immediately; the debounced catalogue
            // render must not be overwritten by a stale response.
            cancelSmartSearch(config);
            renderInputState();
        });

        input.addEventListener('keydown', e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                renderInputState.cancel();
                handleSmartSearch(config);
            }
        });
    };

    setupSearchEvents(
        'search-input', 'heritage-grid', 'main-filter-bar', 'pagination-container',
        () => { STATE.currentPage = 1; renderHeritage(); }, 'clear-search-btn-heritage'
    );

    setupSearchEvents(
        'encyclopedia-search', 'encyclopedia-container', 'encyclopedia-filter-bar', 'encyclopedia-pagination',
        () => { searchEncyclopedia(); }, 'clear-search-btn'
    );

    const urlParams = new URLSearchParams(window.location.search);
    const initialTab = urlParams.get('tab');
    if (initialTab && ['heritage', 'encyclopedia', 'analyze'].includes(initialTab)) {
        setTimeout(() => MocAI.switchView(initialTab), 500);
        history.replaceState(null, '', window.location.pathname);
    }

    document.addEventListener('click', e => {
        const routeControl = e.target.closest('[data-route-encyclopedia="true"]');
        if (routeControl) {
            e.preventDefault();
            const route = {};
            if (routeControl.dataset.routeId) route.id = routeControl.dataset.routeId;
            if (routeControl.dataset.routeGroup) route.group = routeControl.dataset.routeGroup;
            if (routeControl.dataset.routeTitle) route.title = routeControl.dataset.routeTitle;
            if (routeControl.dataset.routeAuthor) route.author = routeControl.dataset.routeAuthor;
            if (routeControl.dataset.routeVolume) route.volume = routeControl.dataset.routeVolume;
            if (routeControl.dataset.routeSection) route.section = routeControl.dataset.routeSection;
            if (routeControl.dataset.routeQuery) route.query = routeControl.dataset.routeQuery;
            if (routeControl.dataset.routeAnchor) route.anchor = routeControl.dataset.routeAnchor;
            if (routeControl.dataset.routeHash) route.hash = routeControl.dataset.routeHash;
            if (routeControl.dataset.routeHref) route.href = routeControl.dataset.routeHref;
            if (routeControl.dataset.routeKey) route.key = routeControl.dataset.routeKey;
            if (routeControl.dataset.routeValue) route.value = routeControl.dataset.routeValue;
            MocAI.navigateToRecord(route);
            return;
        }

        const navMenu = document.getElementById('navMenu');
        const menuBtn = document.querySelector('.mobile-menu-btn');
        if (navMenu?.classList.contains('show') && !navMenu.contains(e.target) && !menuBtn?.contains(e.target)) {
            navMenu.classList.remove('show');
            menuBtn?.setAttribute('aria-expanded', 'false');
        }
    });

    const settingsDialog = document.getElementById('settings-modal');
    const btnOpenSettings = document.getElementById('btn-open-settings');
    const btnCloseSettings = document.getElementById('btn-close-settings');

    if (settingsDialog && btnOpenSettings && btnCloseSettings) {
        btnOpenSettings.addEventListener('click', () => {
            settingsDialog.showModal();
            MocAI.invokeCapability('system:offline', 'checkStorageSize', [], { target: 'storage-size' });
            setTimeout(() => refreshNetworkStatus(true), 200);
        });
        btnCloseSettings.addEventListener('click', () => {
            settingsDialog.close();
        });
        settingsDialog.addEventListener('click', (e) => {
            const dialogDimensions = settingsDialog.getBoundingClientRect();
            if (e.clientX < dialogDimensions.left || e.clientX > dialogDimensions.right || e.clientY < dialogDimensions.top || e.clientY > dialogDimensions.bottom) {
                settingsDialog.close();
            }
        });
    }

    const btnOfflineStart = document.getElementById('offline-btn-start');
    const btnOfflineCancel = document.getElementById('offline-btn-cancel');
    const btnOfflineClear = document.getElementById('offline-btn-clear');
    const btnMemoryClear = document.getElementById('memory-btn-clear');
    const progressSection = document.getElementById('offline-progress-section');
    const progressBar = document.getElementById('offline-progress-bar');
    const progressText = document.getElementById('offline-progress-text');
    const progressPercent = document.getElementById('offline-progress-percent');
    const progressTrack = document.getElementById('offline-progress-track');

    if (btnOfflineStart) {
        btnOfflineStart.addEventListener('click', async () => {
            btnOfflineStart.disabled = true;
            btnOfflineStart.textContent = "Đang tải...";
            if (progressSection) progressSection.style.display = 'block';
            if (progressBar) progressBar.style.width = '0%';
            if (progressPercent) progressPercent.textContent = '0%';
            if (progressText) progressText.textContent = 'Đang kiểm tra dữ liệu...';
            if (progressTrack) progressTrack.setAttribute('aria-valuenow', '0');
            if (btnOfflineCancel) {
                btnOfflineCancel.disabled = false;
                btnOfflineCancel.textContent = 'Hủy tải';
                btnOfflineCancel.style.display = 'block';
            }

            try {
                const result = await MocAI.invokeCapability('system:offline', 'downloadAllOffline', [(percent, completed, total, failed) => {
                    if (progressBar) progressBar.style.width = `${percent}%`;
                    if (progressPercent) progressPercent.textContent = `${percent}%`;
                    if (progressText) progressText.textContent = `Đã xử lý ${completed}/${total} file (lỗi: ${failed})`;
                    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(percent));
                }], { target: 'offline-download' });

                if (result.success) {
                    if (result.status === 'up-to-date') {
                        await showAlert(result.message || 'Dữ liệu đã là mới nhất.', 'Đã cập nhật', 2000);
                    } else {
                        await showAlert(`Tải hoàn tất! Thành công: ${result.completed} file. Lỗi: ${result.failed} file.`, 'Hoàn tất', 3000);
                    }
                    if (progressSection) progressSection.style.display = 'none';
                } else {
                    await showAlert(
                        result.message || "Quá trình tải bị gián đoạn hoặc gặp lỗi.",
                        result.status === 'cancelled' ? 'Đã hủy' : 'Lỗi'
                    );
                }
            } catch (error) {
                console.error('[OFFLINE] Không thể hoàn tất tải dữ liệu:', error);
                await showAlert('Không thể hoàn tất tải dữ liệu offline. Hãy thử lại khi kết nối ổn định.', 'Lỗi');
            } finally {
                btnOfflineStart.disabled = false;
                btnOfflineStart.textContent = "Tải Toàn Bộ";
                if (btnOfflineCancel) {
                    btnOfflineCancel.style.display = 'none';
                    btnOfflineCancel.disabled = false;
                    btnOfflineCancel.textContent = 'Hủy tải';
                }
            }
        });
    }

    if (btnOfflineCancel) {
        btnOfflineCancel.addEventListener('click', () => {
            MocAI.invokeCapabilitySync('system:offline', 'cancelDownload', [], { target: 'offline-download' });
            btnOfflineCancel.disabled = true;
            btnOfflineCancel.textContent = 'Đang dừng...';
        });
    }

    if (btnOfflineClear) {
        btnOfflineClear.addEventListener('click', async () => {
            const isConfirmed = await showConfirm("Bạn có chắc chắn muốn xóa toàn bộ dữ liệu Offline?", "Xóa dữ liệu");
            if (isConfirmed) {
                const cleared = await MocAI.invokeCapability('system:offline', 'clearOfflineData', [], { target: 'offline-clear' });
                if (!cleared) {
                    await showAlert("Không thể xóa đầy đủ dữ liệu Offline. Một phần dữ liệu có thể vẫn còn.", "Lỗi");
                    return;
                }
                await showAlert("Đã xóa dữ liệu Offline; bộ khung trang vẫn được giữ lại.", "Thành công", 2000);
                if (progressSection) progressSection.style.display = 'none';
                if (progressBar) progressBar.style.width = '0%';
                if (progressPercent) progressPercent.textContent = '0%';
                if (progressText) progressText.textContent = 'Sẵn sàng tải dữ liệu.';
                if (progressTrack) progressTrack.setAttribute('aria-valuenow', '0');
            }
        });
    }

    if (btnMemoryClear) {
        btnMemoryClear.addEventListener('click', async () => {
            const isConfirmed = await showConfirm(
                "Xóa lịch sử hội thoại, bài học và khoảng trống tri thức đã lưu trên thiết bị này?",
                "Xóa trí nhớ hội thoại"
            );
            if (!isConfirmed) return;
            const cleared = MocAI.clearConversationMemory();
            if (!cleared) {
                await showAlert("Không thể xóa trí nhớ hội thoại trong bộ nhớ trình duyệt.", "Lỗi");
                return;
            }
            await showAlert("Đã xóa trí nhớ hội thoại trên thiết bị này.", "Thành công", 2000);
        });
    }

    bindEncyclopediaEvents();
    const encyclopediaFilterBar = document.getElementById('encyclopedia-filter-bar');
    encyclopediaFilterBar?.addEventListener('click', event => {
        const button = event.target?.closest?.('button[data-filter]');
        if (!button || !encyclopediaFilterBar.contains(button)) return;
        window.filterEncyclopediaGroup?.(button.dataset.filter, button);
    });

    console.log(
        `%c[TRIẾT LÝ VĂN ĐẠO] Không chấm điểm văn chương. Mỗi bài thơ đều có hồn, nét đẹp riêng.`,
        'color: #c9a96e; font-style: italic; font-weight: bold; padding: 6px 12px;'
    );

    // Native Mộc Core không cần tải mô hình hoặc khởi tạo nền.
};

// Module scripts thường chạy trước DOMContentLoaded, nhưng một lần tải lại
// từ Service Worker/cache có thể hoàn tất sau sự kiện. Không được bỏ lỡ bootstrap.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApplication, { once: true });
} else {
    void initializeApplication();
}
