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
