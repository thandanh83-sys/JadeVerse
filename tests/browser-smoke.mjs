import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, writeFile, rm, copyFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const resultsDir = 'test-results';
await mkdir(resultsDir, { recursive: true });
const context = await browser.newContext({ viewport: { width: 1365, height: 900 }, recordVideo: { dir: resultsDir + '/videos', size: { width: 1365, height: 900 } } });
const page = await context.newPage();
const pageErrors = [];
const consoleErrors = [];
const offlineCacheMisses = [];
const resourceFailures = [];
let offlineFallbackActive = false;
const report = { title: 'Browser E2E — Mộc and public UI', baseURL, startedAt: new Date().toISOString(), status: 'running', pageErrors, consoleErrors, resourceFailures, offlineCacheMisses, accessibility: null, answers: [], error: null };
page.on('console', message => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (offlineFallbackActive && /Failed to load resource: the server responded with a status of 503/i.test(text)) {
        offlineCacheMisses.push(text);
        return;
    }
    consoleErrors.push(text);
});
await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
let failed = false;
let videoPath = null;
page.on('pageerror', error => pageErrors.push(error.message));
page.on('response', response => {
    const request = response.request();
    const resourceType = request.resourceType();
    let sameOrigin = false;
    try { sameOrigin = new URL(response.url()).origin === new URL(baseURL).origin; } catch {}
    if (sameOrigin && response.status() >= 400
        && ['script', 'stylesheet', 'font', 'image'].includes(resourceType)) {
        resourceFailures.push({ status: response.status(), resourceType, url: response.url() });
    }
});

try {
    const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    report.httpStatus = response?.status() ?? null;
    assert.ok(response?.ok(), `Homepage returned HTTP ${response?.status()}`);
    await page.waitForSelector('#view-home');

    const homeNavigation = page.locator('#nav-home');
    assert.equal(await homeNavigation.evaluate(element => element.tagName), 'BUTTON',
        'The home navigation control must use native button semantics');
    await homeNavigation.focus();
    assert.equal(await homeNavigation.evaluate(element => document.activeElement === element), true,
        'The home navigation control must be reachable by keyboard focus');
    assert.equal(await page.locator('#settings-modal').getAttribute('aria-labelledby'), 'settings-modal-title');
    assert.equal(await page.locator('#custom-modal').getAttribute('aria-labelledby'), 'custom-modal-title');
    assert.equal(await page.locator('#fate-modal').getAttribute('role'), 'dialog');
    assert.equal(await page.locator('#fate-modal').getAttribute('aria-modal'), 'true');

    const accessibility = await new AxeBuilder({ page }).analyze();
    report.accessibility = { violations: accessibility.violations.map(item => ({ id: item.id, impact: item.impact, description: item.description, help: item.help, nodes: item.nodes.length })), passes: accessibility.passes.length, incomplete: accessibility.incomplete.length };

    // Wait for the real application bootstrap, not merely the static HTML shell.
    // The encyclopedia is rendered during background bootstrap; the heritage
    // grid is rendered only after the user enters that view.
    await page.waitForFunction(
        () => Boolean(document.querySelector('#encyclopedia-container')?.children.length > 0),
        null,
        { timeout: 30000 }
    );

    // Open Bách Khoa first so its cards are visible and keyboard/click activation is realistic.
    await page.locator('#nav-encyclopedia').click();
    await page.waitForFunction(
        () => document.querySelector('#view-encyclopedia')?.classList.contains('active'),
        null,
        { timeout: 7000 }
    );

    // Open a Bách Khoa entry in its dedicated reading dialog and close it with the top-right X.
    const encyclopediaCard = page.locator('#encyclopedia-container summary.ency-card-summary').first();
    await encyclopediaCard.waitFor({ state: 'visible', timeout: 15000 });
    const encyclopediaTitle = (await encyclopediaCard.locator('[data-card-title]').innerText()).trim();
    assert.ok(encyclopediaTitle, 'The first Bách Khoa card must have a title');

    await encyclopediaCard.click();
    await page.waitForFunction(
        () => document.querySelector('#encyclopedia-detail-dialog')?.open === true,
        null,
        { timeout: 7000 }
    );
    await page.waitForFunction(
        () => {
            const content = document.querySelector('#encyclopedia-detail-content');
            return Boolean(content && !content.querySelector('.encyclopedia-detail-loading') && content.textContent?.trim());
        },
        null,
        { timeout: 20000 }
    );
    assert.equal(await page.locator('#encyclopedia-detail-title').innerText(), encyclopediaTitle,
        'The reading dialog must show the selected Bách Khoa title');
    const encyclopediaDetailText = await page.locator('#encyclopedia-detail-content').innerText();
    assert.ok(encyclopediaDetailText.trim(), 'The Bách Khoa reading dialog must show detail content');

    const closeButton = page.locator('#encyclopedia-detail-close');
    const closeIcon = closeButton.locator('svg');
    const closeGeometry = await page.evaluate(() => {
        const button = document.querySelector('#encyclopedia-detail-close');
        const icon = button?.querySelector('svg');
        if (!button || !icon) return null;
        const buttonRect = button.getBoundingClientRect();
        const iconRect = icon.getBoundingClientRect();
        return {
            buttonCenterX: buttonRect.left + buttonRect.width / 2,
            buttonCenterY: buttonRect.top + buttonRect.height / 2,
            iconCenterX: iconRect.left + iconRect.width / 2,
            iconCenterY: iconRect.top + iconRect.height / 2
        };
    });
    assert.ok(closeGeometry, 'The close icon must exist as a centered SVG');
    assert.ok(Math.abs(closeGeometry.buttonCenterX - closeGeometry.iconCenterX) <= 0.5,
        'The close X must be horizontally centered');
    assert.ok(Math.abs(closeGeometry.buttonCenterY - closeGeometry.iconCenterY) <= 0.5,
        'The close X must be vertically centered');
    await closeButton.hover();
    const hoverRotation = await closeIcon.evaluate(element => getComputedStyle(element).transform);
    assert.notEqual(hoverRotation, 'none', 'The X icon should animate around its own center');

    await closeButton.click();
    await page.waitForFunction(
        () => document.querySelector('#encyclopedia-detail-dialog')?.open === false,
        null,
        { timeout: 5000 }
    );

    const runtime = await page.evaluate(async () => {
        const [{ MocAI }, { APP_DATA, STATE }] = await Promise.all([
            import(new URL('./js/ai.js', location.href).href),
            import(new URL('./js/config.js', location.href).href)
        ]);
        const validation = MocAI.validate();
        return {
            valid: validation.ok,
            totalCapabilities: validation.totalCapabilities,
            errors: validation.errors,
            works: APP_DATA.WORKS_DATA.length,
            authors: APP_DATA.AUTHOR_DATA.length,
            indexedRecords: STATE.GLOBAL_RECORDS.length,
            system: MocAI.getSystemStatus(),
            footprint: await MocAI.loadSystemFootprint(),
            mainFootprint: MocAI.getFileFootprint('js/main.js')
        };
    });
    assert.equal(runtime.valid, true, `Mộc validation failed: ${runtime.errors.join('; ')}`);
    assert.equal(runtime.totalCapabilities, 11, 'Mộc must expose all 11 registered capabilities');
    assert.ok(runtime.system.totalModules >= 10, 'Mộc did not register the application modules');
    assert.equal(runtime.system.failed, 0, 'One or more Mộc-owned modules did not become ready: ' + JSON.stringify(runtime.system.modules));
    assert.equal(runtime.footprint.ok, true, 'Repository-wide Mộc footprint did not load: ' + JSON.stringify(runtime.footprint));
    assert.equal(runtime.mainFootprint?.mocFootprint?.owner, 'moc', 'Mộc footprint is missing for js/main.js');
    assert.ok(runtime.works > 0 && runtime.authors > 0 && runtime.indexedRecords > 0, 'Application data did not finish bootstrapping: ' + JSON.stringify(runtime));

    // Exercise the browser-only DOMParser allowlist branch of the production sanitizer.
    const sanitizerResult = await page.evaluate(async () => {
        const { sanitizeHTML } = await import(new URL('./js/ai/html-sanitizer.js', location.href).href);
        window.__sanitizerExecutedPayload = false;
        const sanitized = sanitizeHTML(
            '<p onclick="window.__sanitizerExecutedPayload=true">Giữ <strong>định dạng</strong></p>'
            + '<script>window.__sanitizerExecutedPayload=true</script>'
            + '<img src="x" onerror="window.__sanitizerExecutedPayload=true">'
            + '<iframe src="https://outside.example"></iframe>'
            + '<a href="javascript:window.__sanitizerExecutedPayload=true">liên kết không an toàn</a>'
            + '<a href="https://example.org/source">liên kết an toàn</a>'
        );
        const host = document.createElement('div');
        host.innerHTML = sanitized;
        return {
            sanitized,
            executed: window.__sanitizerExecutedPayload,
            text: host.textContent,
            tags: Array.from(host.querySelectorAll('*')).map(node => node.tagName),
            attributes: Array.from(host.querySelectorAll('*')).flatMap(node => Array.from(node.attributes).map(attribute => attribute.name)),
            unsafeLinkHasHref: host.querySelector('a')?.hasAttribute('href') ?? false,
            safeLinkHref: host.querySelectorAll('a')[1]?.getAttribute('href') ?? null,
            strongPreserved: Boolean(host.querySelector('strong'))
        };
    });
    assert.equal(sanitizerResult.executed, false, 'Sanitizer executed attacker-controlled markup');
    assert.equal(sanitizerResult.tags.includes('SCRIPT'), false, 'Sanitizer retained a script element');
    assert.equal(sanitizerResult.tags.includes('IFRAME'), false, 'Sanitizer retained an iframe element');
    assert.equal(sanitizerResult.tags.includes('IMG'), false, 'Sanitizer retained an image element');
    assert.equal(sanitizerResult.attributes.some(name => name.toLowerCase().startsWith('on')), false, 'Sanitizer retained an event-handler attribute');
    assert.equal(sanitizerResult.unsafeLinkHasHref, false, 'Sanitizer retained a javascript: URL');
    assert.equal(sanitizerResult.safeLinkHref, 'https://example.org/source', 'Sanitizer removed a safe HTTPS link');
    assert.equal(sanitizerResult.strongPreserved, true, 'Sanitizer removed allowed formatting');

    // Public catalogue route and the configured five-item page size.
    await page.locator('#nav-heritage').click();
    await page.waitForFunction(
        () => document.querySelector('#view-heritage')?.classList.contains('active'),
        null,
        { timeout: 7000 }
    );
    await page.waitForFunction(
        () => document.querySelector('#heritage-grid')?.children.length > 0,
        null,
        { timeout: 12000 }
    );
    const cardCount = await page.locator('#heritage-grid').locator(':scope > *').count();
    assert.ok(cardCount > 0 && cardCount <= 5, `Expected 1–5 works on the first page, got ${cardCount}`);

    // Exercise the same input + Enter path used by the public search UI.
    await page.locator('#search-input').fill('Truyện Kiều');
    await page.locator('#search-input').press('Enter');
    await page.waitForFunction(
        () => document.querySelector('#heritage-grid')?.textContent?.includes('Truyện Kiều'),
        null,
        { timeout: 15000 }
    );

    // Exercise the actual public Q&A controller through the search input,
    // rather than relying only on direct calls to MocAI.dispatch(). The source-
    // verification phrasing explicitly selects Mộc's RAG answer route (not the
    // legacy catalogue-search result contract).
    await page.locator('#search-input').fill('Nguồn nào xác nhận thông tin về Truyện Kiều?');
    await page.evaluate(() => {
        const container = document.querySelector('#heritage-grid');
        window.__ragProgressObservation = { observed: false, text: '' };
        window.__ragProgressObserver = new MutationObserver(() => {
            const progress = container?.querySelector('.ask-result.ask-rag-live .ask-intro');
            if (progress) {
                window.__ragProgressObservation = { observed: true, text: progress.textContent || '' };
            }
        });
        window.__ragProgressObserver.observe(container, { childList: true, subtree: true });
    });
    await page.locator('#search-input').press('Enter');
    await page.waitForFunction(
        () => Boolean(document.querySelector('#heritage-grid .ask-result .ask-answer')?.textContent?.trim()),
        null,
        { timeout: 20000 }
    );
    const ragProgressObservation = await page.evaluate(() => {
        window.__ragProgressObserver?.disconnect();
        return window.__ragProgressObservation;
    });
    assert.equal(ragProgressObservation?.observed, true, 'RAG progress UI was never rendered');
    assert.ok(ragProgressObservation.text.trim(), 'RAG progress UI did not display a status message');
    const firstUiAnswer = await page.locator('#heritage-grid .ask-result .ask-answer').innerText();
    assert.ok(firstUiAnswer.trim(), 'Public Q&A UI did not render the grounded RAG answer');
    assert.match(firstUiAnswer, /Truyện Kiều/i,
        'Public RAG answered from records unrelated to the named work');
    assert.match(firstUiAnswer, /hannom\.vass\.gov\.vn|vienvanhoc\.vass\.gov\.vn|nomfoundation\.org/i,
        'Public RAG omitted the source references recorded for Truyện Kiều');
    assert.doesNotMatch(firstUiAnswer, /\bAesop\b|Lão Tử/i,
        'Public RAG must not substitute unrelated author profiles for Truyện Kiều');
    report.answers.push({ stage: 'public-ui', question: 'Nguồn nào xác nhận thông tin về Truyện Kiều?', answer: firstUiAnswer });
    assert.equal(await page.locator('#main-filter-bar').evaluate(element => getComputedStyle(element).display), 'none', 'Q&A mode should hide catalogue filters');

    await page.locator('#search-input').fill('Tác phẩm này thuộc thể loại nào?');
    await page.locator('#search-input').press('Enter');
    await page.waitForFunction(
        () => Boolean(document.querySelector('#heritage-grid .ask-result .ask-answer')?.textContent?.trim()),
        null,
        { timeout: 20000 }
    );
    const followUpUiAnswer = await page.locator('#heritage-grid .ask-result .ask-answer').innerText();
    assert.ok(followUpUiAnswer.trim(), 'Public Q&A UI returned an empty contextual follow-up');
    assert.match(followUpUiAnswer, /Truyện thơ Nôm|Lục bát/i,
        'Public UI follow-up did not retain the work entity and its recorded genre');
    report.answers.push({ stage: 'public-ui-follow-up', question: 'Tác phẩm này thuộc thể loại nào?', answer: followUpUiAnswer });

    // Verify a grounded factoid and a subsequent entity-reference turn.
    const memoryFlow = await page.evaluate(async () => {
        const [{ MocAI }, { MemoryEngine }] = await Promise.all([
            import(new URL('./js/ai.js', location.href).href),
            import(new URL('./js/ai/memory-engine.js', location.href).href)
        ]);
        MocAI.clearConversationMemory();
        const first = await MocAI.dispatch('Ai viết Truyện Kiều?');
        const context = MemoryEngine.resolveContext('Tác phẩm này thuộc thể loại nào?');
        const followUp = await MocAI.dispatch('Tác phẩm này thuộc thể loại nào?');
        return {
            firstAnswer: String(first?.answer || ''),
            firstSource: String(first?.source || ''),
            context,
            followUpAnswer: String(followUp?.answer || ''),
            historyLength: MemoryEngine.getData().history.length
        };
    });
    assert.match(memoryFlow.firstAnswer, /Nguyễn Du/i, 'Mộc did not identify the recorded author');
    assert.doesNotMatch(memoryFlow.firstAnswer, /Liên kết authorId|Hồ sơ liên kết ID tác giả/i,
        'Mộc exposed an internal catalogue implementation label in the author answer');
    assert.ok((memoryFlow.firstAnswer.match(/chưa[^.]{0,100}(?:xác minh|xác nhận|tác quyền)/gi) || []).length <= 1,
        'Mộc repeated the same authorship verification caveat');
    assert.ok(memoryFlow.context?.isFollowUp, 'Conversation memory did not resolve the work reference');
    assert.ok(memoryFlow.followUpAnswer.trim(), 'Mộc returned an empty follow-up answer');
    assert.ok(memoryFlow.historyLength >= 2, 'Conversation turns were not persisted locally');
    report.answers.push(
        { stage: 'memory', question: 'Ai viết Truyện Kiều?', answer: memoryFlow.firstAnswer, source: memoryFlow.firstSource },
        { stage: 'memory-follow-up', question: 'Tác phẩm này thuộc thể loại nào?', answer: memoryFlow.followUpAnswer }
    );

    // Verify that Mộc owns the RAG route and emits retrieval progress.
    const ragFlow = await page.evaluate(async () => {
        const [{ MocAI }, { RagEngine }] = await Promise.all([
            import(new URL('./js/ai.js', location.href).href),
            import(new URL('./js/runtime/rag-engine.js', location.href).href)
        ]);
        const question = 'Nguồn nào xác nhận thông tin về Truyện Kiều?';
        const parsed = MocAI.parseIntent(question);
        const eligible = parsed?.understanding?.intent === 'SOURCE_VERIFICATION'
            || RagEngine.isQuestion(question, parsed);
        const stages = [];
        const result = eligible
            ? await MocAI.dispatch(question, { onProgress: state => stages.push(state?.stage || '') })
            : null;
        return {
            eligible,
            source: String(result?.source || ''),
            answer: String(result?.answer || ''),
            stages
        };
    });
    assert.equal(ragFlow.eligible, true, 'RAG smoke question was classified outside the RAG route');
    assert.ok(ragFlow.stages.includes('retrieval'), 'RAG did not emit retrieval progress');
    assert.equal(ragFlow.source, 'moc-native-grounded', `Expected the native grounded RAG result, got ${ragFlow.source}`);
    assert.ok(ragFlow.answer.trim(), 'RAG returned an empty answer');
    assert.match(ragFlow.answer, /hannom\.vass\.gov\.vn|vienvanhoc\.vass\.gov\.vn|nomfoundation\.org/i,
        'Native RAG omitted the work source references');
    report.answers.push({ stage: 'rag', question: 'Nguồn nào xác nhận thông tin về Truyện Kiều?', answer: ragFlow.answer, source: ragFlow.source, stages: ragFlow.stages });

    // Văn Trí replaces the former Thi Pháp page. The page must render the
    // registered modes through Mộc's game facade without assuming a mode has
    // eligible source data before the user chooses it.
    await page.locator('#nav-games').click();
    await page.waitForFunction(
        () => document.querySelector('#view-games')?.classList.contains('active'),
        null,
        { timeout: 7000 }
    );
    await page.waitForFunction(
        () => document.querySelectorAll('#games-mode-list .games-mode-card').length > 0,
        null,
        { timeout: 10000 }
    );
    assert.ok(await page.locator('#games-group-filters .games-group-button').count() > 0);
    assert.ok(await page.locator('#games-idle').isVisible());

    await page.locator('#nav-home').click();
    await page.locator('#btn-daily-poem').click();
    await page.waitForFunction(
        () => document.querySelector('#fate-modal-overlay')?.classList.contains('show'),
        null,
        { timeout: 7000 }
    );
    await page.waitForFunction(
        () => document.querySelector('#fate-result')?.classList.contains('show')
            && Boolean(document.querySelector('#fate-title .fate-work-title')?.textContent?.trim()),
        null,
        { timeout: 20000 }
    );
    const fateText = await page.locator('#fate-modal').innerText();
    assert.match(fateText, /Khúc Tán Thưởng/i);
    assert.match(fateText, /Lời Gợi Mở/i);
    assert.match(fateText, /Lời bình/i);
    await page.locator('#fate-close-btn').click();
    await page.waitForFunction(
        () => document.querySelector('#fate-modal-overlay')?.style.display === 'none',
        null,
        { timeout: 3000 }
    );

    // Exercise the real mobile navigation state and its accessibility contract.
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileMenuButton = page.locator('#mobile-menu-btn');
    assert.equal(await mobileMenuButton.isVisible(), true, 'Mobile menu button should be visible at a narrow viewport');
    await mobileMenuButton.click();
    assert.equal(await mobileMenuButton.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('#navMenu').evaluate(element => element.classList.contains('show')), true);
    await page.locator('#nav-home').click();
    await page.waitForFunction(
        () => document.querySelector('#view-home')?.classList.contains('active'),
        null,
        { timeout: 7000 }
    );
    assert.equal(await mobileMenuButton.getAttribute('aria-expanded'), 'false', 'Navigation should reset aria-expanded when it closes the mobile menu');
    assert.equal(await page.locator('#navMenu').evaluate(element => element.classList.contains('show')), false);
    await page.setViewportSize({ width: 1365, height: 900 });

    // Verify the real settings dialog exposes offline and local-memory controls.
    await page.locator('#btn-open-settings').click();
    await page.waitForFunction(
        () => document.querySelector('#settings-modal')?.open === true,
        null,
        { timeout: 5000 }
    );
    assert.equal(await page.locator('#offline-btn-start').count(), 1);
    assert.equal(await page.locator('#offline-btn-cancel').count(), 1);
    assert.equal(await page.locator('#offline-btn-clear').count(), 1);
    assert.equal(await page.locator('#memory-btn-clear').count(), 1);
    await page.locator('#btn-close-settings').click();
    await page.waitForFunction(
        () => document.querySelector('#settings-modal')?.open === false,
        null,
        { timeout: 5000 }
    );

    // Exercise the real settings UI cancellation path with a deterministic
    // eight-file manifest. Stub only window.fetch so the active Service Worker
    // cannot bypass Playwright's network routing for these test fixtures.
    const offlineFixtureBody = '{}';
    const offlineFixtureHash = createHash('sha1')
        .update(`blob ${Buffer.byteLength(offlineFixtureBody)}\0`)
        .update(offlineFixtureBody)
        .digest('hex');
    await page.evaluate(async ({ fixtureBody, fixtureHash }) => {
        localStorage.removeItem('vandao_core_version');
        await caches.delete('jadeverse-core-v0.0.3');
        window.__offlineFixtureRequests = 0;
        window.__offlineOriginalFetch = window.fetch;
        window.fetch = async (input, options = {}) => {
            const requestUrl = typeof input === 'string' ? input : input?.url;
            const url = new URL(requestUrl, location.href);
            if (url.pathname.endsWith('/data/manifests/data-version.json')) {
                const files = Object.fromEntries(Array.from({ length: 8 }, (_, index) => [
                    `./data/offline-e2e-fixture-${index}.json`,
                    fixtureHash
                ]));
                return new Response(JSON.stringify({ hashAlgorithm: 'git-blob-sha1', files }), {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            if (/\/data\/offline-e2e-fixture-\d+\.json$/.test(url.pathname)) {
                window.__offlineFixtureRequests += 1;
                await new Promise(resolve => setTimeout(resolve, 700));
                return new Response(fixtureBody, {
                    status: 200,
                    headers: { 'Content-Type': 'application/json' }
                });
            }
            return window.__offlineOriginalFetch(input, options);
        };
    }, { fixtureBody: offlineFixtureBody, fixtureHash: offlineFixtureHash });
    try {
        await page.locator('#btn-open-settings').click();
        await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === true);
        await page.locator('#offline-btn-start').click();
        await page.waitForFunction(() => window.__offlineFixtureRequests === 5, null, { timeout: 10000 });
        await page.locator('#offline-btn-cancel').click();
        await page.waitForFunction(
            () => document.querySelector('#custom-modal')?.open === true
                && document.querySelector('#custom-modal-title')?.textContent === 'Đã hủy',
            null,
            { timeout: 10000 }
        );
        const cancellationNotice = await page.evaluate(() => ({
            title: document.querySelector('#custom-modal-title')?.textContent || '',
            message: document.querySelector('#custom-modal-message')?.textContent || ''
        }));
        assert.equal(cancellationNotice.title, 'Đã hủy');
        assert.match(cancellationNotice.message, /Đã hủy/i);
        await page.locator('#custom-modal-confirm').click();
        await page.waitForFunction(() => document.querySelector('#custom-modal')?.open === false);
        const offlineCancelState = await page.evaluate(async () => {
            const cache = await caches.open('jadeverse-core-v0.0.3');
            return {
                requests: window.__offlineFixtureRequests,
                marker: localStorage.getItem('vandao_core_version'),
                cachedFixtureCount: (await cache.keys()).length,
                startEnabled: !document.querySelector('#offline-btn-start')?.disabled,
                cancelHidden: getComputedStyle(document.querySelector('#offline-btn-cancel')).display === 'none'
            };
        });
        assert.equal(offlineCancelState.requests, 5, 'Cancellation should stop before requesting the second download batch');
        assert.equal(offlineCancelState.marker, null, 'Cancelled download must not write the complete version marker');
        assert.equal(offlineCancelState.cachedFixtureCount, 5, 'The completed first batch should remain cached');
        assert.equal(offlineCancelState.startEnabled, true, 'Download control should be re-enabled after cancellation');
        assert.equal(offlineCancelState.cancelHidden, true, 'Cancel control should be hidden after cancellation');
        await page.locator('#btn-close-settings').click();
        await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === false);
    } finally {
        await page.evaluate(async () => {
            if (window.__offlineOriginalFetch) window.fetch = window.__offlineOriginalFetch;
            delete window.__offlineOriginalFetch;
            delete window.__offlineFixtureRequests;
            localStorage.removeItem('vandao_core_version');
            await caches.delete('jadeverse-core-v0.0.3');
        });
    }

    // Verify the destructive offline-clear confirmation uses the same custom
    // dialog and that choosing Cancel leaves the user's offline cache untouched.
    await page.evaluate(async () => {
        const cache = await caches.open('jadeverse-core-v0.0.3');
        await cache.put(
            new URL('./data/offline-ui-confirm-fixture.json', location.href).href,
            new Response('{}', { status: 200 })
        );
    });
    await page.locator('#btn-open-settings').click();
    await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === true);
    await page.locator('#offline-btn-clear').click();
    await page.waitForFunction(
        () => document.querySelector('#custom-modal')?.open === true
            && document.querySelector('#custom-modal-title')?.textContent === 'Xóa dữ liệu',
        null,
        { timeout: 10000 }
    );
    const confirmationState = await page.evaluate(() => ({
        cancelVisible: getComputedStyle(document.querySelector('#custom-modal-cancel')).display !== 'none',
        confirmLabel: document.querySelector('#custom-modal-confirm')?.textContent || ''
    }));
    assert.equal(confirmationState.cancelVisible, true, 'Destructive confirmation must expose a Cancel action');
    assert.equal(confirmationState.confirmLabel, 'Đồng ý');
    await page.locator('#custom-modal-cancel').click();
    await page.waitForFunction(() => document.querySelector('#custom-modal')?.open === false);
    const preservedOfflineCache = await page.evaluate(async () => {
        const cache = await caches.open('jadeverse-core-v0.0.3');
        return (await cache.keys()).some(request => request.url.includes('offline-ui-confirm-fixture.json'));
    });
    assert.equal(preservedOfflineCache, true, "Cancelling offline clear must preserve the user's downloaded cache");
    await page.locator('#btn-close-settings').click();
    await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === false);
    await page.evaluate(() => caches.delete('jadeverse-core-v0.0.3'));

    // Confirm offline-data deletion through the real settings UI. The
    // DictionaryDB transaction must succeed, the downloaded cache/version marker
    // must be removed, and the Service Worker app-shell cache must remain.
    await page.evaluate(async () => {
        localStorage.setItem('vandao_core_version', JSON.stringify({ files: { './data/offline-ui-clear-fixture.json': 'fixture' } }));
        const cache = await caches.open('jadeverse-core-v0.0.3');
        await cache.put(
            new URL('./data/offline-ui-clear-fixture.json', location.href).href,
            new Response('{}', { status: 200 })
        );
    });
    await page.locator('#btn-open-settings').click();
    await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === true);
    await page.locator('#offline-btn-clear').click();
    await page.waitForFunction(
        () => document.querySelector('#custom-modal')?.open === true
            && document.querySelector('#custom-modal-title')?.textContent === 'Xóa dữ liệu',
        null,
        { timeout: 10000 }
    );
    await page.locator('#custom-modal-confirm').click();
    await page.waitForFunction(
        () => document.querySelector('#custom-modal')?.open === true
            && document.querySelector('#custom-modal-title')?.textContent === 'Thành công',
        null,
        { timeout: 10000 }
    );
    const clearedOfflineState = await page.evaluate(async () => {
        const names = await caches.keys();
        return {
            marker: localStorage.getItem('vandao_core_version'),
            coreCacheExists: names.includes('jadeverse-core-v0.0.3'),
            staticCacheCount: names.filter(name => name.startsWith('jadeverse-static-')).length
        };
    });
    assert.equal(clearedOfflineState.marker, null, 'Confirmed offline clear must remove the offline version marker');
    assert.equal(clearedOfflineState.coreCacheExists, false, 'Confirmed offline clear must remove the downloaded data cache');
    assert.ok(clearedOfflineState.staticCacheCount > 0, 'Offline clear must preserve the Service Worker app-shell cache');
    await page.locator('#custom-modal-confirm').click();
    await page.waitForFunction(() => document.querySelector('#custom-modal')?.open === false);
    await page.locator('#btn-close-settings').click();
    await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === false);

    // Exercise the real conversation-memory confirmation flow: Cancel must
    // preserve history; Confirm must remove only the local conversation key.
    await page.locator('#btn-open-settings').click();
    await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === true);
    const memoryBeforeClear = await page.evaluate(() => localStorage.getItem('vandao_memory_v2'));
    assert.ok(memoryBeforeClear, 'The preceding multi-turn conversation should have persisted local memory');
    await page.locator('#memory-btn-clear').click();
    await page.waitForFunction(
        () => document.querySelector('#custom-modal')?.open === true
            && document.querySelector('#custom-modal-title')?.textContent === 'Xóa trí nhớ hội thoại',
        null,
        { timeout: 10000 }
    );
    await page.locator('#custom-modal-cancel').click();
    await page.waitForFunction(() => document.querySelector('#custom-modal')?.open === false);
    assert.equal(
        await page.evaluate(() => localStorage.getItem('vandao_memory_v2')),
        memoryBeforeClear,
        'Cancelling memory clear must preserve the conversation history'
    );
    await page.locator('#memory-btn-clear').click();
    await page.waitForFunction(
        () => document.querySelector('#custom-modal')?.open === true
            && document.querySelector('#custom-modal-title')?.textContent === 'Xóa trí nhớ hội thoại',
        null,
        { timeout: 10000 }
    );
    await page.locator('#custom-modal-confirm').click();
    await page.waitForFunction(
        () => document.querySelector('#custom-modal')?.open === true
            && document.querySelector('#custom-modal-title')?.textContent === 'Thành công',
        null,
        { timeout: 10000 }
    );
    assert.equal(
        await page.evaluate(() => localStorage.getItem('vandao_memory_v2')),
        null,
        'Confirming memory clear must remove the local conversation history'
    );
    await page.locator('#custom-modal-confirm').click();
    await page.waitForFunction(() => document.querySelector('#custom-modal')?.open === false);
    await page.locator('#btn-close-settings').click();
    await page.waitForFunction(() => document.querySelector('#settings-modal')?.open === false);

    // Verify the active controller revision, not merely the newest sw.js on disk.
    // Then wait for the matching cache and all mandatory shell modules to exist.
    await page.waitForFunction(
        async () => {
            const controller = navigator.serviceWorker?.controller;
            if (!controller) return false;

            const source = await fetch('./sw.js?moc-cache-check=' + Date.now(), {
                cache: 'no-store'
            }).then(response => response.text());
            const expectedVersion = source.match(/const CACHE_VERSION = ['"]([^'"]+)['"]/)?.[1];
            if (!expectedVersion) return false;

            const activeVersion = await new Promise(resolve => {
                const channel = new MessageChannel();
                const timeout = setTimeout(() => resolve(null), 3000);
                channel.port1.onmessage = event => {
                    clearTimeout(timeout);
                    resolve(event.data?.version || null);
                    channel.port1.close();
                };
                controller.postMessage({ type: 'MOC_GET_CACHE_VERSION' }, [channel.port2]);
            });
            if (activeVersion !== expectedVersion) return false;

            const cacheNames = await caches.keys();
            if (!cacheNames.includes('jadeverse-static-' + expectedVersion)) return false;
            const cache = await caches.open('jadeverse-static-' + expectedVersion);
            const absolute = path => new URL(path, location.href).href;
            const required = [
                './index.html',
                './js/config.js',
                './js/main.js',
                './js/ai.js',
                './js/ai/moc-master.js',
                './js/runtime/agentic-rag.js',
                './js/runtime/rag-engine.js',
                './js/network/data-hub.js'
            ];
            const matches = await Promise.all(required.map(path => cache.match(absolute(path))));
            return matches.every(Boolean);
        },
        null,
        { timeout: 60000 }
    );

    const cacheState = await page.evaluate(async () => {
        const source = await fetch('./sw.js?moc-cache-report=' + Date.now(), {
            cache: 'no-store'
        }).then(response => response.text());
        const version = source.match(/const CACHE_VERSION = ['"]([^'"]+)['"]/)?.[1];
        if (!version) return { version: null, activeVersion: null, appModule: false, masterModule: false };
        const activeVersion = await new Promise(resolve => {
            const channel = new MessageChannel();
            const timeout = setTimeout(() => resolve(null), 3000);
            channel.port1.onmessage = event => {
                clearTimeout(timeout);
                resolve(event.data?.version || null);
                channel.port1.close();
            };
            navigator.serviceWorker.controller.postMessage(
                { type: 'MOC_GET_CACHE_VERSION' }, [channel.port2]
            );
        });
        const cache = await caches.open('jadeverse-static-' + version);
        const absolute = path => new URL(path, location.href).href;
        return {
            version,
            activeVersion,
            config: Boolean(await cache.match(absolute('./js/config.js'))),
            main: Boolean(await cache.match(absolute('./js/main.js'))),
            appModule: Boolean(await cache.match(absolute('./js/ai.js'))),
            masterModule: Boolean(await cache.match(absolute('./js/ai/moc-master.js'))),
            agenticRag: Boolean(await cache.match(absolute('./js/runtime/agentic-rag.js'))),
            ragEngine: Boolean(await cache.match(absolute('./js/runtime/rag-engine.js'))),
            dataHub: Boolean(await cache.match(absolute('./js/network/data-hub.js'))),
            html: Boolean(await cache.match(absolute('./index.html')))
        };
    });
    assert.ok(cacheState.version, 'Could not read the deployed Service Worker cache version');
    assert.equal(cacheState.activeVersion, cacheState.version, 'Active Service Worker revision does not match deployed sw.js');
    assert.equal(cacheState.config, true, 'Mộc config is missing from static precache');
    assert.equal(cacheState.main, true, 'Mộc main entry is missing from static precache');
    assert.equal(cacheState.appModule, true, 'Mộc public facade is missing from static precache');
    assert.equal(cacheState.masterModule, true, 'Mộc orchestrator is missing from static precache');
    assert.equal(cacheState.agenticRag, true, 'Agentic RAG planner is missing from static precache');
    assert.equal(cacheState.ragEngine, true, 'Unified RAG runtime is missing from static precache');
    assert.equal(cacheState.dataHub, true, 'DataHub is missing from static precache');
    assert.equal(cacheState.html, true, 'Homepage is missing from static precache');

    // Warm the current page's data cache before simulating a network outage.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#view-home');
    await page.waitForFunction(async () => {
        const { APP_DATA, STATE } = await import(new URL('./js/config.js', location.href).href);
        return APP_DATA.WORKS_DATA.length > 0
            && APP_DATA.AUTHOR_DATA.length > 0
            && STATE.GLOBAL_RECORDS.length > 0;
    }, null, { timeout: 20000 });

    // Offline reload must still open the app shell and load the local Mộc facade.
    offlineFallbackActive = true;
    await page.context().setOffline(true);
    try {
        const offlineResponse = await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
        try {
            await page.waitForSelector('#view-home', { timeout: 10000 });
        } catch (error) {
            const diagnostics = await page.evaluate(async () => {
                const home = document.querySelector('#view-home');
                return {
                    url: location.href,
                    hasHome: Boolean(home),
                    homeDisplay: home ? getComputedStyle(home).display : null,
                    homeClass: home?.className || null,
                    bodyText: String(document.body?.innerText || '').slice(0, 300),
                    controllerScript: navigator.serviceWorker.controller?.scriptURL || null,
                    cacheNames: await caches.keys()
                };
            });
            throw new Error(`Offline reload did not restore the visible app shell (HTTP ${offlineResponse?.status() ?? 'unknown'}): ${JSON.stringify(diagnostics)}; ${error.message}`);
        }
        // Wait for this document's rendered bootstrap result. A module import
        // alone can observe state from a context that is being replaced.
        await page.waitForFunction(
            () => Boolean(document.querySelector('#encyclopedia-container')?.children.length > 0),
            null,
            { timeout: 30000 }
        );
        await page.waitForFunction(async () => {
            const { APP_DATA, STATE } = await import(new URL('./js/config.js', location.href).href);
            return APP_DATA.WORKS_DATA.length > 0
                && APP_DATA.AUTHOR_DATA.length > 0
                && STATE.GLOBAL_RECORDS.length > 0;
        }, null, { timeout: 20000 });

        const offlineRuntime = await page.evaluate(async () => {
            const [{ MocAI }, { APP_DATA, STATE }] = await Promise.all([
                import(new URL('./js/ai.js', location.href).href),
                import(new URL('./js/config.js', location.href).href)
            ]);
            const validation = MocAI.validate();
            const answer = await MocAI.dispatch('Ai viết Truyện Kiều?');
            return {
                online: navigator.onLine,
                valid: validation.ok,
                totalCapabilities: validation.totalCapabilities,
                works: APP_DATA.WORKS_DATA.length,
                authors: APP_DATA.AUTHOR_DATA.length,
                indexedRecords: STATE.GLOBAL_RECORDS.length,
                answer: String(answer?.answer || ''),
                source: String(answer?.source || '')
            };
        });
        assert.equal(offlineRuntime.online, false, 'Browser should be in offline mode');
        assert.equal(offlineRuntime.valid, true, 'Mộc facade did not load from cache while offline');
        assert.equal(offlineRuntime.totalCapabilities, 11);
        assert.ok(offlineRuntime.works > 0 && offlineRuntime.authors > 0 && offlineRuntime.indexedRecords > 0,
            'Offline bootstrap did not restore the local knowledge records: ' + JSON.stringify({ works: offlineRuntime.works, authors: offlineRuntime.authors, indexedRecords: offlineRuntime.indexedRecords }));
        assert.match(offlineRuntime.answer, /Nguyễn Du/i, 'Mộc could not answer a grounded factoid while offline');
        assert.ok(offlineRuntime.source, 'Offline Mộc response is missing its source label');
        report.answers.push({ stage: 'offline', question: 'Ai viết Truyện Kiều?', answer: offlineRuntime.answer, source: offlineRuntime.source });
    } finally {
        await page.context().setOffline(false);
        offlineFallbackActive = false;
    }

    assert.deepEqual(pageErrors, [], `Uncaught browser errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Browser console errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(resourceFailures, [], `First-party asset requests failed: ${JSON.stringify(resourceFailures)}`);
    console.log(JSON.stringify({
        status: 'passed',
        runtime,
        cardCount,
        memoryFlow: {
            firstSource: memoryFlow.firstSource,
            followUpAnswered: Boolean(memoryFlow.followUpAnswer.trim()),
            historyLength: memoryFlow.historyLength
        },
        ragFlow: { source: ragFlow.source, stages: ragFlow.stages },
        answers: report.answers,
        cacheVersion: cacheState.version,
        offlineCacheMissCount: offlineCacheMisses.length
    }));
} catch (error) {
    failed = true;
    report.status = 'failed';
    report.error = { name: error?.name || 'Error', message: error?.message || String(error), stack: error?.stack || '' };
    await mkdir(resultsDir + '/screenshots', { recursive: true });
    try { await page.screenshot({ path: resultsDir + '/screenshots/failure.png', fullPage: true }); } catch {}
    try { await context.tracing.stop({ path: resultsDir + '/trace.zip' }); } catch {}
    try { videoPath = await page.video()?.path(); } catch {}
    throw error;
} finally {
    report.finishedAt = new Date().toISOString();
    if (!failed) {
        report.status = 'passed';
        try { await context.tracing.stop(); } catch {}
        try { videoPath = await page.video()?.path(); } catch {}
    }
    try { await context.close(); } catch {}
    if (failed && videoPath) {
        try { await mkdir(resultsDir + '/videos', { recursive: true }); await copyFile(videoPath, resultsDir + '/videos/failure.webm'); } catch {}
    } else if (!failed) {
        await rm(resultsDir + '/videos', { recursive: true, force: true });
    }
    await browser.close();
    const json = JSON.stringify(report, null, 2);
    await writeFile(resultsDir + '/report.json', json);
    const escapeHtml = value => String(value).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
    const rows = [['Status', report.status], ['HTTP status', report.httpStatus ?? 'not recorded'], ['Page errors', pageErrors.length], ['Console errors', consoleErrors.length], ['Accessibility violations', report.accessibility?.violations?.length ?? 'not run'], ['Started', report.startedAt], ['Finished', report.finishedAt]].map(([label, value]) => '<tr><th>' + escapeHtml(label) + '</th><td>' + escapeHtml(value) + '</td></tr>').join('');
    const details = report.error ? '<h2>Failure</h2><pre>' + escapeHtml(report.error.stack || report.error.message) + '</pre>' : '';
    const a11y = report.accessibility ? '<h2>Accessibility findings</h2><pre>' + escapeHtml(JSON.stringify(report.accessibility, null, 2)) + '</pre>' : '';
    await writeFile(resultsDir + '/report.html', '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Browser E2E report</title><style>body{font:16px system-ui;max-width:960px;margin:40px auto;padding:0 20px;color:#18212b}table{border-collapse:collapse;width:100%}th,td{text-align:left;border:1px solid #d7dde5;padding:10px}th{width:240px;background:#f4f7fa}pre{white-space:pre-wrap;background:#f4f7fa;padding:16px;overflow:auto}.status{font-weight:700;color:' + (failed ? '#a32121' : '#176b43') + '}</style><h1>Browser E2E — Mộc and public UI</h1><p class="status">' + escapeHtml(report.status.toUpperCase()) + '</p><table>' + rows + '</table>' + details + a11y + '<h2>Raw report</h2><pre>' + escapeHtml(json) + '</pre></html>');
}
