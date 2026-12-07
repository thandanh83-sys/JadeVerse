import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('generated static manifest includes the nested Mộc capability registry', () => {
    const manifest = JSON.parse(readRepoFile('../data/manifests/static-assets.json'));
    const updateTool = readRepoFile('../tools/update_manifests.py');

    assert.ok(
        manifest.js_ai.includes('./js/ai/capabilities/index.js'),
        'static-assets.json must precache js/ai/capabilities/index.js'
    );
    assert.match(
        updateTool,
        /scan_glob\(["']js\/ai\/capabilities["'],\s*["']\*\.js["']\)/,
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
        './js/ai/agents/agent-semantics.js'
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

test('GitHub Pages deploys again after the automatic manifest workflow updates main', () => {
    const deployWorkflow = readRepoFile('../.github/workflows/deploy.yml');

    assert.match(
        deployWorkflow,
        /workflow_run:\s+workflows:\s+\[\"Auto Update Manifests\"\]\s+types:\s+\[completed\]\s+branches:\s+\[main\]/,
        'deploy workflow must listen for completed Auto Update Manifests runs'
    );
    assert.match(
        deployWorkflow,
        /if:\s*github\.event_name\s*!=\s*'workflow_run'\s*\|\|\s*github\.event\.workflow_run\.conclusion\s*==\s*'success'/,
        'workflow_run deployment must be gated on successful manifest generation'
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
        assert.match(workflow, /add: "data\/tac-(?:gia|pham) data\/data-tac-(?:gia|pham)\.json"/);
        assert.match(workflow, /Master source is preserved/);
    }
});
