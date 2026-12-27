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
        return Boolean(window.mocGraphViewer) || Boolean(error && !error.hidden) || Boolean(loading && loading.hidden);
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

    await page.locator('#scenario-select').selectOption('analysis');
    await page.locator('#simulation-play').click();
    await page.waitForFunction(() => document.querySelector('#simulation-status')?.textContent.includes('ĐANG PHÁT'), null, { timeout: 5000 });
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
