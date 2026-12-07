import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));

try {
    const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
    assert.ok(response?.ok(), `Homepage returned HTTP ${response?.status()}`);
    await page.waitForSelector('#view-home');

    // Wait for the real application bootstrap, not merely the static HTML shell.
    // The encyclopedia is rendered during background bootstrap; the heritage
    // grid is rendered only after the user enters that view.
    await page.waitForFunction(
        () => Boolean(document.querySelector('#encyclopedia-container')?.children.length > 0),
        null,
        { timeout: 30000 }
    );

    const runtime = await page.evaluate(async () => {
        const [{ MocAI }, { APP_DATA, STATE }] = await Promise.all([
            import('/js/ai.js'),
            import('/js/config.js')
        ]);
        const validation = MocAI.validate();
        return {
            valid: validation.ok,
            totalCapabilities: validation.totalCapabilities,
            totalAgents: validation.totalAgents,
            errors: validation.errors,
            works: APP_DATA.WORKS_DATA.length,
            authors: APP_DATA.AUTHOR_DATA.length,
            indexedRecords: STATE.GLOBAL_RECORDS.length
        };
    });
    assert.equal(runtime.valid, true, `Mộc validation failed: ${runtime.errors.join('; ')}`);
    assert.equal(runtime.totalCapabilities, 11, 'Mộc must expose all 11 registered capabilities');
    assert.ok(runtime.totalAgents > 0, 'Mộc agent compatibility registry is empty');
    assert.ok(runtime.works > 0 && runtime.authors > 0 && runtime.indexedRecords > 0, 'Application data did not finish bootstrapping: ' + JSON.stringify(runtime));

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

    // Verify a grounded factoid and a subsequent entity-reference turn.
    const memoryFlow = await page.evaluate(async () => {
        const [{ MocAI }, { MemoryEngine }] = await Promise.all([
            import('/js/ai.js'),
            import('/js/ai/memory-engine.js')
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
    assert.ok(memoryFlow.context?.isFollowUp, 'Conversation memory did not resolve the work reference');
    assert.ok(memoryFlow.followUpAnswer.trim(), 'Mộc returned an empty follow-up answer');
    assert.ok(memoryFlow.historyLength >= 2, 'Conversation turns were not persisted locally');

    // Verify that Mộc owns the RAG route and emits retrieval progress.
    const ragFlow = await page.evaluate(async () => {
        const [{ MocAI }, { RagEngine }] = await Promise.all([
            import('/js/ai.js'),
            import('/js/runtime/rag-engine.js')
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

    // Compare the production literary-analysis and daily-poem UI paths with the
    // broader smoke coverage used in the experimental repository.
    await page.locator('#nav-analyze').click();
    await page.waitForFunction(
        () => document.querySelector('#view-analyze')?.classList.contains('active'),
        null,
        { timeout: 7000 }
    );
    const samplePoem = `Trăm năm trong cõi người ta
Chữ tài chữ mệnh khéo là ghét nhau`;
    await page.locator('#analyze-input').fill(samplePoem);
    await page.locator('#btn-analyze').click();
    await page.waitForFunction(
        () => document.querySelectorAll('#analyze-result .result-step').length >= 5,
        null,
        { timeout: 20000 }
    );
    const analysisText = await page.locator('#analyze-result').innerText();
    assert.match(analysisText, /THỂ THƠ & VẦN/i);
    assert.match(analysisText, /Khúc Tán Thưởng/i);
    assert.match(analysisText, /Lời Gợi Mở/i);
    assert.match(analysisText, /Trăm năm trong cõi người ta/);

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

    // Service Worker cache validation uses the version actually declared by sw.js.
    await page.waitForFunction(
        () => Boolean(navigator.serviceWorker?.controller),
        null,
        { timeout: 30000 }
    );
    const cacheState = await page.evaluate(async () => {
        const source = await fetch('./sw.js', { cache: 'no-store' }).then(response => response.text());
        const version = source.match(/const CACHE_VERSION = ['"]([^'"]+)['"]/)?.[1];
        if (!version) return { version: null, staticCache: false, appModule: false, masterModule: false };
        const cache = await caches.open(`vandao-static-${version}`);
        const absolute = path => new URL(path, location.href).href;
        return {
            version,
            staticCache: true,
            appModule: Boolean(await cache.match(absolute('./js/ai.js'))),
            masterModule: Boolean(await cache.match(absolute('./js/ai/moc-master.js'))),
            html: Boolean(await cache.match(absolute('./index.html')))
        };
    });
    assert.ok(cacheState.version, 'Could not read the active Service Worker cache version');
    assert.equal(cacheState.appModule, true, 'Mộc public facade is missing from static precache');
    assert.equal(cacheState.masterModule, true, 'Mộc orchestrator is missing from static precache');
    assert.equal(cacheState.html, true, 'Homepage is missing from static precache');

    // Offline reload must still open the app shell and load the local Mộc facade.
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
        const offlineRuntime = await page.evaluate(async () => {
            const { MocAI } = await import('/js/ai.js');
            const validation = MocAI.validate();
            return {
                online: navigator.onLine,
                valid: validation.ok,
                totalCapabilities: validation.totalCapabilities
            };
        });
        assert.equal(offlineRuntime.online, false, 'Browser should be in offline mode');
        assert.equal(offlineRuntime.valid, true, 'Mộc facade did not load from cache while offline');
        assert.equal(offlineRuntime.totalCapabilities, 11);
    } finally {
        await page.context().setOffline(false);
    }

    assert.deepEqual(pageErrors, [], `Uncaught browser errors: ${pageErrors.join('; ')}`);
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
        cacheVersion: cacheState.version
    }));
} finally {
    await browser.close();
}
