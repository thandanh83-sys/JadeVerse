import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = (process.env.BASE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const browser = await chromium.launch({
    headless: true,
    args: [
        '--enable-webgl',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader'
    ]
});

try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(baseUrl + '/graph3d.html', { waitUntil: 'domcontentloaded', timeout: 30000 });

    await page.waitForFunction(() => {
        const loading = document.querySelector('#graph-loading');
        const error = document.querySelector('#graph-error');
        return (Boolean(window.mocGraphViewer) && Boolean(window.mocGraphUI)) || Boolean(error && !error.hidden);
    }, null, { timeout: 90000 });

    const startupError = await page.locator('#graph-error').textContent();
    assert.ok(await page.evaluate(() => Boolean(window.mocGraphViewer)), 'Three.js viewer did not initialize: ' + startupError);
    assert.match(await page.locator('#graph-mode-label').textContent(), /TOÀN BỘ TỆP/);
    assert.match(await page.locator('#graph-stats').textContent(), /tệp/);

    const canvasEngine = await page.locator('#graph-canvas').getAttribute('data-engine');
    assert.match(canvasEngine || '', /three\.js r188/i, 'Canvas does not report the pinned Three.js renderer.');

    const bodyParts = await page.evaluate(() => {
        const names = [];
        window.mocGraphViewer.avatar.traverse(object => {
            if (object.userData?.bodyPart?.name) names.push(object.userData.bodyPart.name);
        });
        return names;
    });
    for (const required of ['Đầu ngọc', 'Thân trên', 'Cánh tay trái', 'Cẳng tay phải', 'Đùi trái', 'Bàn chân phải']) {
        assert.ok(bodyParts.includes(required), 'Mộc avatar is missing body part: ' + required);
    }

    await page.locator('#mode-moc').click();
    await page.waitForFunction(() => document.querySelector('#graph-mode-label')?.textContent.includes('TRÍ TUỆ MỘC'));
    assert.match(await page.locator('#graph-stats').textContent(), /14 năng lực/);
    assert.equal(await page.locator('#sim-dock').isHidden(), false);

    const footPoint = await page.evaluate(() => {
        let foot = null;
        window.mocGraphViewer.avatar.traverse(object => {
            if (object.userData?.bodyPart?.name === 'Bàn chân trái') foot = object;
        });
        if (!foot) return null;
        const camera = window.mocGraphViewer.camera;
        const point = foot.getWorldPosition(new camera.position.constructor()).project(camera);
        const rect = document.querySelector('#graph-canvas').getBoundingClientRect();
        return {
            x: rect.left + ((point.x + 1) / 2) * rect.width,
            y: rect.top + ((1 - point.y) / 2) * rect.height
        };
    });
    assert.ok(footPoint, 'Could not locate the left foot mesh for picking.');
    const raycastCheck = await page.evaluate(point => {
        const viewer = window.mocGraphViewer;
        const rect = document.querySelector('#graph-canvas').getBoundingClientRect();
        viewer.pointer.set(((point.x - rect.left) / rect.width) * 2 - 1,
            -((point.y - rect.top) / rect.height) * 2 + 1);
        viewer.raycaster.setFromCamera(viewer.pointer, viewer.camera);
        const bodyHits = viewer.raycaster.intersectObject(viewer.avatar, true)
            .filter(hit => hit.object.userData?.bodyPart)
            .slice(0, 8)
            .map(hit => ({ name: hit.object.userData.bodyPart.name, distance: hit.distance }));
        const nodeHits = viewer.nodeInstances
            ? viewer.raycaster.intersectObject(viewer.nodeInstances, false).slice(0, 4).map(hit => ({
                id: viewer.graphNodes[hit.instanceId]?.id, distance: hit.distance
            }))
            : [];
        const target = document.elementFromPoint(point.x, point.y);
        return {
            bodyHits, nodeHits,
            target: target ? { id: target.id, className: String(target.className || ''), tagName: target.tagName } : null,
            avatarVisible: viewer.avatar.visible,
            withinCanvas: point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom
        };
    }, footPoint);
    assert.ok(raycastCheck.bodyHits.some(hit => hit.name === 'Bàn chân trái'),
        'Body raycast missed the foot mesh: ' + JSON.stringify(raycastCheck));
    await page.evaluate(() => {
        const canvas = document.querySelector('#graph-canvas');
        window.__graph3dTestPointerEvents = [];
        canvas.addEventListener('pointerdown', event => window.__graph3dTestPointerEvents.push({ type: 'down', x: event.clientX, y: event.clientY }));
        canvas.addEventListener('pointerup', event => window.__graph3dTestPointerEvents.push({ type: 'up', x: event.clientX, y: event.clientY }));
    });
    await page.mouse.click(footPoint.x, footPoint.y);
    await page.waitForFunction(() => document.querySelector('#detail-title')?.textContent === 'Bàn chân trái', null, { timeout: 5000 }).catch(async error => {
        const events = await page.evaluate(() => window.__graph3dTestPointerEvents || []);
        const detail = await page.locator('#detail-title').textContent();
        const rendererPick = await page.evaluate(() => ({
            lastPick: window.mocGraphViewer.lastPick,
            mode: window.mocGraphViewer.mode,
            uiReady: Boolean(window.mocGraphUI && typeof window.mocGraphUI.showDetails === 'function')
        }));
        throw new Error(error.message + ' | body click diagnostics: ' + JSON.stringify({ raycastCheck, footPoint, events, detail, rendererPick }));
    });

    const bodyInspector = await page.locator('#detail-meta').innerText();
    assert.match(bodyInspector, /left_leg/);
    assert.match(bodyInspector, /MocCognitiveGraph/);
    assert.ok(bodyInspector.includes('moc/agent/cognitive_graph.py'));


    await page.locator('#scenario-select').selectOption('analysis');
    await page.locator('#simulation-play').click();
    const simulationStart = await page.evaluate(() => ({
        playing: window.mocGraphViewer.simulation.playing,
        path: window.mocGraphViewer.simulation.path,
        status: document.querySelector('#simulation-status')?.textContent
    }));
    assert.equal(simulationStart.playing, true,
        'Play control did not start the route: ' + JSON.stringify(simulationStart));
    assert.match(simulationStart.status || '', /ĐANG PHÁT/,
        'Simulator UI did not reflect the running state: ' + JSON.stringify(simulationStart));
    await page.locator('#simulation-next').click();
    assert.match(await page.locator('#simulation-progress').textContent(), /Bước/);

    await page.locator('#mode-files').click();
    await page.waitForFunction(() => document.querySelector('#graph-mode-label')?.textContent.includes('TOÀN BỘ TỆP'));
    assert.equal(await page.locator('#sim-dock').isHidden(), true);
    assert.deepEqual(pageErrors, [], 'Browser runtime errors: ' + pageErrors.join(' | '));
    await page.close();
} finally {
    await browser.close();
}
