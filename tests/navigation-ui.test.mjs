import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveEncyclopediaTarget, switchView } from '../js/router.js';
import { STATE } from '../js/config.js';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

function extractCssBlock(source, marker) {
    const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
    const start = css.indexOf(marker);
    assert.notEqual(start, -1, `missing CSS block: ${marker}`);

    const open = css.indexOf('{', start);
    assert.notEqual(open, -1, `missing opening brace for: ${marker}`);

    let depth = 0;
    for (let index = open; index < css.length; index += 1) {
        if (css[index] === '{') depth += 1;
        if (css[index] === '}') depth -= 1;
        if (depth === 0) return css.slice(open + 1, index);
    }

    throw new Error(`unclosed CSS block: ${marker}`);
}

test('responsive navigation rules stay inside the mobile media query', () => {
    const css = readRepoFile('../css/layouts.css');
    const mobileRules = extractCssBlock(css, '@media (max-width: 850px)');

    assert.match(mobileRules, /\.navbar\s*\{/);
    assert.match(mobileRules, /\.mobile-menu-btn\s*\{\s*display:\s*block;/);
    assert.match(mobileRules, /\.nav-links\s*\{[^}]*opacity:\s*0[^}]*pointer-events:\s*none/);
    assert.match(mobileRules, /\.nav-links\.show\s*\{[^}]*pointer-events:\s*auto/);
    assert.match(mobileRules, /\.nav-btn:hover,\s*\.nav-btn\.active/);
});

test('mobile hamburger is wired before asynchronous startup and bootstrap survives late module execution', () => {
    const main = readRepoFile('../js/main.js');
    const readyStart = main.indexOf('const initializeApplication = async () => {');
    assert.notEqual(readyStart, -1, 'main bootstrap function must exist');

    const readyHandler = main.slice(readyStart);
    const bindingIndex = readyHandler.indexOf("mobileMenuButton?.addEventListener('click', toggleMobileMenu)");
    const firstAwaitIndex = readyHandler.indexOf('await ');
    assert.ok(bindingIndex >= 0, 'mobile-menu button must call toggleMobileMenu');
    assert.ok(firstAwaitIndex < 0 || bindingIndex < firstAwaitIndex,
        'mobile menu must be bound before asynchronous startup can delay initialization');

    assert.match(main, /if \(document\.readyState === 'loading'\)\s*\{\s*document\.addEventListener\('DOMContentLoaded', initializeApplication, \{ once: true \}\);\s*\}\s*else\s*\{\s*void initializeApplication\(\);\s*\}/,
        'bootstrap must run immediately when DOMContentLoaded has already fired');
});

test('navigation markup, home actions and cache-busted entry assets remain connected', () => {
    const html = readRepoFile('../index.html');
    const main = readRepoFile('../js/main.js');
    const sw = readRepoFile('../sw.js');

    assert.equal((html.match(/<header id="app-header">/g) || []).length, 1);
    for (const view of ['home', 'heritage', 'encyclopedia', 'games']) {
        assert.match(html, new RegExp(`id="nav-${view}"`));
        assert.match(html, new RegExp(`window\\.switchView\\('${view}'\\)`));
        assert.match(html, new RegExp(`id="view-${view}"`));
    }

    assert.match(html, /id="mobile-menu-btn"[^>]*aria-controls="navMenu"[^>]*aria-expanded="false"/);
        assert.match(html, /src="js\/main\.js\?v=0\.0\.3"/);
    assert.match(html, /href="css\/layouts\.css\?v=0\.0\.2"/);
    assert.ok(main.includes('window.switchView = viewId => MocAI.switchView(viewId);'));
    assert.match(main, /window\.randomPoem\s*=\s*randomPoem/);
    const cacheVersion = sw.match(/const CACHE_VERSION = '(v\d+\.\d+\.\d+)';/)?.[1];
    assert.ok(cacheVersion);
    assert.ok(main.includes(`navigator.serviceWorker.register('./sw.js?v=${cacheVersion.slice(1)}')`));
});


test('deep navigation is wired to cancel in-flight encyclopedia Mộc searches', () => {
    const main = readRepoFile('../js/main.js');
    const router = readRepoFile('../js/router.js');
    assert.ok(main.includes('MocAI.connectWorkspace({'));
    assert.ok(main.includes('setCancelNavigationSearch: setCancelSearch'));
    assert.ok(main.includes('MocAI.setNavigationSearchCanceller(() => {'));
    assert.match(main, /inputId === 'encyclopedia-search'/);
    assert.match(router, /cancelPendingEncyclopediaSearch\(\)/);
    assert.match(router, /cancelPendingEncyclopediaSearch\(\);/);
});


test('deep-link resolver reports which matching rule selected the record', () => {
    const originalRecords = STATE.GLOBAL_RECORDS;
    STATE.GLOBAL_RECORDS = [{
        id: 'work-route-a',
        group: 'tinh-hoa',
        data: { title: 'Tác phẩm A', author: 'Tác giả A' }
    }];
    try {
        assert.equal(resolveEncyclopediaTarget({ id: 'work-route-a' }).matchedBy, 'id');
        assert.equal(resolveEncyclopediaTarget({ title: 'Tác phẩm A' }).matchedBy, 'title');
        assert.equal(resolveEncyclopediaTarget({ title: 'Tác phẩm A', author: 'Tác giả A' }).matchedBy, 'author-title');
    } finally {
        STATE.GLOBAL_RECORDS = originalRecords;
    }
});

test('switching views resets the mobile menu expanded state', () => {
    const router = readRepoFile('../js/router.js');
    assert.match(router, /navMenu\.classList\.remove\('show'\)[\s\S]*?mobile-menu-btn[\s\S]*?setAttribute\('aria-expanded', 'false'\)/);
});


test('selecting the already active view closes the mobile menu and resets aria-expanded', async () => {
    const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const removedClasses = [];
    const attributes = {};
    const targetView = { id: 'view-home' };
    const navMenu = { classList: { remove: value => removedClasses.push(value) } };
    const mobileButton = { setAttribute: (name, value) => { attributes[name] = value; } };

    Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
            getElementById(id) {
                if (id === 'view-home') return targetView;
                if (id === 'navMenu') return navMenu;
                if (id === 'mobile-menu-btn') return mobileButton;
                return null;
            },
            querySelector(selector) {
                return selector === '.view.active' ? targetView : null;
            }
        }
    });

    try {
        assert.equal(await switchView('home'), true);
        assert.deepEqual(removedClasses, ['show']);
        assert.equal(attributes['aria-expanded'], 'false');
    } finally {
        if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
        else delete globalThis.document;
    }
});
