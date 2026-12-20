import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { clearOfflineData, isSafeOfflineAssetUrl, downloadAllOffline, cancelDownload, isDownloadingNow } from '../js/offline.js';
import { DictionaryDB } from '../js/network/dictionary-db.js';
import { readFileSync } from 'node:fs';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

const OFFLINE_MODULE_URL = new URL('../js/offline.js', import.meta.url);
const APP_ASSET_BASE_URL = new URL('../', OFFLINE_MODULE_URL);
const absoluteAssetUrl = url => new URL(url, APP_ASSET_BASE_URL).href;

function gitBlobHash(value) {
    const bytes = Buffer.from(value);
    return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

test('generated static manifest includes the nested Mộc capability registry', () => {
    const manifest = JSON.parse(readRepoFile('../data/manifests/static-assets.json'));
    const updateTool = readRepoFile('../tools/update_manifests.py');

    assert.ok(
        manifest.js_ai.includes('./js/ai/capabilities/index.js'),
        'static-assets.json must precache js/ai/capabilities/index.js'
    );
    assert.match(
        updateTool,
        /scan_glob\(["']js\/ai\/capabilities["'],\s*["']\*\.js["'](?:,\s*recursive=True)?\)/,
        'manifest generator must scan the capabilities directory'
    );
});

test('Service Worker fallback contains the complete Mộc startup dependency set', () => {
    const serviceWorker = readRepoFile('../sw.js');
    const requiredFallbackAssets = [
        './js/ai/moc-master.js',
        './js/ai/capabilities/index.js',
        './js/ai/input-understanding.js',
        './js/ai/language-adaptation.js',
        './js/ai/capabilities/semantics.js'
    ];

    for (const asset of requiredFallbackAssets) {
        assert.ok(
            serviceWorker.includes(`'${asset}'`),
            `Service Worker fallback must include ${asset}`
        );
    }
});

test('manifest workflow builds the system map after finalizing data-version paths', () => {
    const workflow = readRepoFile('../.github/workflows/auto-update-manifests.yml');
    const firstManifestPass = workflow.indexOf('python "${{ env.SCRIPT_PATH }}" --verbose');
    const mapBuild = workflow.indexOf('python tools/build_data_map.py', firstManifestPass + 1);
    const secondManifestPass = workflow.indexOf('python "${{ env.SCRIPT_PATH }}" --verbose', mapBuild);
    const mapCheck = workflow.indexOf('python tools/build_data_map.py --check', secondManifestPass);

    assert.ok(firstManifestPass >= 0, 'workflow must generate static/data-version manifests');
    assert.ok(mapBuild > firstManifestPass, 'system map must be built after data-version paths are finalized');
    assert.ok(secondManifestPass > mapBuild, 'data-version must refresh the system-map blob token');
    assert.ok(mapCheck > secondManifestPass, 'system map must remain stable after the hash refresh');
    assert.match(workflow, /missing_revision_edges/, 'workflow must verify graph edges for every tracked file');
    assert.match(
        workflow,
        /\.github\/workflows\/auto-update-manifests\.yml/,
        'changes to the manifest workflow itself must execute its validation path'
    );
});


test('repository file-map validation is dispatched only after manifest generation', () => {
    const workflow = readRepoFile('../.github/workflows/validate-data.yml');
    const manifestWorkflow = readRepoFile('../.github/workflows/auto-update-manifests.yml');
    const stepStart = workflow.indexOf('name: Verify repository-wide file and path map is current');
    assert.ok(stepStart >= 0, 'data validation must retain the strict repository map check');
    const step = workflow.slice(stepStart, workflow.indexOf('run: python tools/build_repository_map.py --check --strict', stepStart) + 90);
    assert.doesNotMatch(workflow, /^\s*workflow_run:/m,
        'validation must not run for stale workflow_run events from older manifest jobs');
    assert.match(step, /github\.event_name == 'workflow_dispatch'/,
        'post-generation validation must check the finalized main branch');
    assert.match(step, /github\.event_name == 'pull_request'/,
        'pull request validation must still check the current repository map');
    assert.match(step, /hashFiles\('docs\/repository-file-map\.json'\)/,
        'the strict map check must remain conditional on the map being present');

    const dispatchIndex = manifestWorkflow.indexOf("name: '11. Dispatch read-only data validation after manifest generation'");
    const commitIndex = manifestWorkflow.indexOf("name: '10. Commit and Push'");
    assert.ok(commitIndex >= 0 && dispatchIndex > commitIndex,
        'the data validation dispatch must follow manifest generation and commit/push');
    assert.match(manifestWorkflow, /gh workflow run validate-data\.yml --ref main/,
        'manifest workflow must dispatch data validation against finalized main');
    assert.match(manifestWorkflow, /id: commit-push/,
        'manifest publication must expose whether this run actually pushed a new commit');
    assert.match(manifestWorkflow, /echo "updated=false" >> "\$GITHUB_OUTPUT"/,
        'a no-op regeneration must explicitly report that no manifest was published');
    assert.match(manifestWorkflow, /echo "updated=true" >> "\$GITHUB_OUTPUT"/,
        'a successful manifest push must report that the generated map was published');
    assert.match(manifestWorkflow, /steps\.commit-push\.outputs\.updated == 'true'/,
        'push-triggered validation must run only after this run publishes a new manifest commit');
});

test('GitHub Pages deploys only after Native Runtime validates the exact commit', () => {
    const deployWorkflow = readRepoFile('../.github/workflows/deploy.yml');

    assert.match(
        deployWorkflow,
        /workflow_run:\s+workflows:\s+\[\"Validate JadeVerse Mộc native runtime\"\]\s+types:\s+\[completed\]\s+branches:\s+\[main\]/,
        'deploy workflow must listen for completed runtime validation'
    );
    assert.match(
        deployWorkflow,
        /if:\s*github\.event_name\s*!=\s*'workflow_run'\s*\|\|\s*github\.event\.workflow_run\.conclusion\s*==\s*'success'/,
        'deployment must be gated on successful runtime validation'
    );
    assert.match(
        deployWorkflow,
        /ref:\s*\$\{\{\s*github\.event\.workflow_run\.head_sha\s*\|\|\s*github\.sha\s*\}\}/,
        'deployment must publish the exact commit that passed runtime validation'
    );
});

test('offline version manifest uses the bounded retry/timeout fetch helper', () => {
    const offline = readRepoFile('../js/offline.js');
    assert.match(offline, /fetchWithRetry\(VERSION_URL, CONFIG\.RETRY_PER_FILE, \{ cache: 'no-store' \}\)/);
    assert.doesNotMatch(offline, /fetch\(VERSION_URL,\s*\{\s*cache:\s*'no-store'/);
});


test('auto-split workflows detect new files and stage only generated data', () => {
    const authors = readRepoFile('../.github/workflows/auto-split-authors.yml');
    const works = readRepoFile('../.github/workflows/auto-split-works.yml');
    for (const workflow of [authors, works]) {
        assert.match(workflow, /git status --porcelain --untracked-files=all/);
        assert.match(workflow, /Master source is preserved/);
    }
    assert.ok(authors.includes('add: "data/van/tac-gia data/van/tac-gia/danh-muc.json"'));
    assert.ok(works.includes('add: "data/van/tac-pham/danh-gia data/van/tac-pham/danh-muc.json data/van/the-loai"'));
});


test('clearOfflineData removes only user-downloaded core caches and preserves app caches', async () => {
    const originals = {
        window: globalThis.window,
        caches: globalThis.caches,
        localStorage: globalThis.localStorage,
        document: globalThis.document,
        count: DictionaryDB.count,
        clear: DictionaryDB.clear
    };
    const deleted = [];
    const events = [];
    const removedKeys = [];
    globalThis.window = { caches: true };
    globalThis.caches = {
        keys: async () => [
            'jadeverse-static-v0.0.3',
            'jadeverse-html-v0.0.3',
            'jadeverse-data-v0.0.3',
            'jadeverse-runtime-v0.0.3',
            'jadeverse-core-v0.0.3',
            'unrelated-cache'
        ],
        delete: async name => { deleted.push(name); events.push('cache-delete'); return true; }
    };
    globalThis.localStorage = { removeItem: key => { removedKeys.push(key); events.push('version-remove'); } };
    globalThis.document = { getElementById: () => null };
    DictionaryDB.count = async () => { events.push('dictionary-count'); return 12; };
    DictionaryDB.clear = async () => { events.push('dictionary-clear'); };
    try {
        assert.equal(await clearOfflineData(), true);
        assert.deepEqual(deleted, ['jadeverse-core-v0.0.3']);
        assert.deepEqual(removedKeys, ['vandao_core_version']);
        assert.ok(events.indexOf('dictionary-clear') < events.indexOf('cache-delete'));
        assert.ok(events.indexOf('cache-delete') < events.indexOf('version-remove'));
    } finally {
        for (const key of ['window', 'caches', 'localStorage', 'document']) {
            if (originals[key] === undefined) delete globalThis[key];
            else globalThis[key] = originals[key];
        }
        DictionaryDB.count = originals.count;
        DictionaryDB.clear = originals.clear;
    }
});

test('clearOfflineData does not delete caches or version marker when IndexedDB clear fails', async () => {
    const originals = {
        window: globalThis.window,
        caches: globalThis.caches,
        localStorage: globalThis.localStorage,
        document: globalThis.document,
        count: DictionaryDB.count,
        clear: DictionaryDB.clear
    };
    const deleted = [];
    const removedKeys = [];
    globalThis.window = { caches: true };
    globalThis.caches = {
        keys: async () => ['jadeverse-core-v0.0.3', 'jadeverse-static-v0.0.3'],
        delete: async name => { deleted.push(name); return true; }
    };
    globalThis.localStorage = { removeItem: key => removedKeys.push(key) };
    globalThis.document = { getElementById: () => null };
    DictionaryDB.count = async () => 12;
    DictionaryDB.clear = async () => { throw new Error('IndexedDB transaction failed'); };
    try {
        assert.equal(await clearOfflineData(), false);
        assert.deepEqual(deleted, []);
        assert.deepEqual(removedKeys, []);
    } finally {
        for (const key of ['window', 'caches', 'localStorage', 'document']) {
            if (originals[key] === undefined) delete globalThis[key];
            else globalThis[key] = originals[key];
        }
        DictionaryDB.count = originals.count;
        DictionaryDB.clear = originals.clear;
    }
});

test('offline manifest paths must remain relative to the application base', () => {
    assert.equal(isSafeOfflineAssetUrl('./data/example.json'), true);
    assert.equal(isSafeOfflineAssetUrl('data/manifests/index.json'), true);
    assert.equal(isSafeOfflineAssetUrl('https://outside.example/file.json'), false);
    assert.equal(isSafeOfflineAssetUrl('../outside.json'), false);
    assert.equal(isSafeOfflineAssetUrl('%2e%2e%2foutside.json'), false);
    assert.equal(isSafeOfflineAssetUrl('..\\\\outside.json'), false);
});


test('offline download cancellation stops before the next batch and does not commit the version marker', async () => {
    const globalKeys = ['window', 'caches', 'localStorage', 'document', 'navigator', 'fetch'];
    const originals = new Map(globalKeys.map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
    const storageValues = new Map();
    const cacheEntries = new Map();
    const cacheWrites = [];

    const storage = {
        getItem: key => storageValues.has(key) ? storageValues.get(key) : null,
        setItem: (key, value) => storageValues.set(key, String(value)),
        removeItem: key => storageValues.delete(key)
    };
    const cache = {
        async match(url) { return cacheEntries.get(url) || null; },
        async put(url, response) {
            cacheEntries.set(url, response);
            cacheWrites.push(url);
        }
    };
    const cacheApi = {
        async open() { return cache; },
        async keys() { return ['jadeverse-core-v0.0.3']; },
        async delete() { return true; }
    };
    const fixtureUrls = Array.from(
        { length: 8 },
        (_, index) => './data/cancel-fixture-' + index + '.json'
    );
    const fixtureBodies = new Map(fixtureUrls.map(url => {
        const absoluteUrl = absoluteAssetUrl(url);
        return [absoluteUrl, JSON.stringify({ asset: absoluteUrl })];
    }));
    const files = Object.fromEntries(
        fixtureUrls.map(url => {
            const absoluteUrl = absoluteAssetUrl(url);
            return [url, gitBlobHash(fixtureBodies.get(absoluteUrl))];
        })
    );

    const replacements = {
        window: { caches: cacheApi },
        caches: cacheApi,
        localStorage: storage,
        document: { getElementById: () => null },
        navigator: { storage: { estimate: async () => ({ usage: 1024, quota: 1024 * 1024 }) } },
        fetch: async url => {
            if (String(url).includes('data-version.json')) {
                return new Response(JSON.stringify({ version: 'cancel-fixture', hashAlgorithm: 'git-blob-sha1', files }), { status: 200 });
            }
            return new Response(fixtureBodies.get(String(url)) || JSON.stringify({ asset: String(url) }), { status: 200 });
        }
    };

    for (const [key, value] of Object.entries(replacements)) {
        Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    }

    try {
        const progress = [];
        const result = await downloadAllOffline((percent, completed, total, failed) => {
            progress.push({ percent, completed, total, failed });
            if (completed >= 5) cancelDownload();
        });

        assert.equal(result.status, 'cancelled');
        assert.equal(result.success, false);
        assert.equal(result.total, 8);
        assert.equal(result.completed, 5);
        assert.equal(result.failed, 0);
        assert.deepEqual(progress, [{ percent: 63, completed: 5, total: 8, failed: 0 }]);
        assert.equal(cacheWrites.length, 5, 'cancellation must stop before downloading the second batch');
        assert.equal(storage.getItem('vandao_core_version'), null, 'cancelled downloads must not commit a complete version marker');
        assert.equal(isDownloadingNow(), false, 'download state must reset after cancellation');
    } finally {
        for (const key of globalKeys) {
            const descriptor = originals.get(key);
            if (descriptor) Object.defineProperty(globalThis, key, descriptor);
            else delete globalThis[key];
        }
    }
});
