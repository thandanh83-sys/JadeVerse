import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readRepoFile = relativePath =>
    readFileSync(new URL(relativePath, import.meta.url), 'utf8');

test('application release version is consistent across VERSION, HTML and PWA manifest', () => {
    const releaseVersion = readRepoFile('../VERSION').trim();
    const html = readRepoFile('../index.html');
    const manifest = JSON.parse(readRepoFile('../manifest.json'));

    const runtimeVersion = html.match(/window\.VD_APP_VERSION\s*=\s*['"]([^'"]+)['"]/)?.[1];
    const metadataVersion = html.match(/<meta\s+name=['"]app-version['"]\s+content=['"]([^'"]+)['"]\s*\/?\s*>/i)?.[1];

    assert.match(releaseVersion, /^\d+\.\d+\.\d+$/, 'VERSION must contain a semantic release version');
    assert.equal(runtimeVersion, releaseVersion, 'window.VD_APP_VERSION must match VERSION');
    assert.equal(metadataVersion, releaseVersion, 'app-version metadata must match VERSION');
    assert.equal(manifest.version, releaseVersion, 'PWA manifest version must match VERSION');
});

test('offline download and Service Worker use the same offline cache namespace', () => {
    const offline = readRepoFile('../js/offline.js');
    const serviceWorker = readRepoFile('../sw.js');

    const downloadCache = offline.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/)?.[1];
    const serviceWorkerCache = serviceWorker.match(/const\s+OFFLINE_CACHE\s*=\s*['"]([^'"]+)['"]/)?.[1];

    assert.ok(downloadCache, 'offline download cache name must be declared');
    assert.ok(serviceWorkerCache, 'Service Worker offline cache name must be declared');
    assert.equal(serviceWorkerCache, downloadCache,
        'offline downloads and Service Worker must share the same cache namespace');
});

test('viewport metadata must preserve pinch zoom for accessibility', () => {
    const html = readRepoFile('../index.html');
    const viewport = html.match(/<meta\s+name=['"]viewport['"][^>]*>/i)?.[0];

    assert.ok(viewport, 'viewport metadata must exist');
    assert.doesNotMatch(viewport, /user-scalable\s*=\s*no/i,
        'the page must not disable user zoom');
    assert.doesNotMatch(viewport, /maximum-scale\s*=\s*1(?:\.0)?/i,
        'the page must not cap zoom at the initial scale');
});

test('document and installed PWA advertise the implemented light color scheme consistently', () => {
    const html = readRepoFile('../index.html');
    const manifest = JSON.parse(readRepoFile('../manifest.json'));
    const colorScheme = html.match(/<meta\s+name=['"]color-scheme['"]\s+content=['"]([^'"]+)['"]/i)?.[1];
    const themeColor = html.match(/<meta\s+name=['"]theme-color['"]\s+content=['"]([^'"]+)['"]/i)?.[1];

    assert.equal(colorScheme, 'light');
    assert.equal(themeColor, manifest.theme_color);
    assert.equal(themeColor, '#f7fcf9');
    assert.doesNotMatch(html, /prefers-color-scheme:\s*dark/i,
        'the document must not advertise an unimplemented dark theme');
});

test('PWA icon declarations resolve to existing repository assets', () => {
    const manifest = JSON.parse(readRepoFile('../manifest.json'));
    const icons = [
        ...(Array.isArray(manifest.icons) ? manifest.icons : []),
        ...(Array.isArray(manifest.shortcuts) ? manifest.shortcuts.flatMap(item => item.icons || []) : [])
    ];
    assert.ok(icons.length > 0, 'PWA manifest must declare at least one icon');
    for (const icon of icons) {
        assert.equal(typeof icon.src, 'string');
        assert.doesNotThrow(
            () => readFileSync(new URL('../' + icon.src, import.meta.url)),
            `PWA icon asset is missing: ${icon.src}`
        );
    }
});
