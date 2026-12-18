// Headless Chrome smoke test for the FANUC VAMP demo.
// Usage: npm run preview (in web/), then: node tests/smoke.cjs [url]
// Set CHROME_PATH to use a specific Chrome/Chromium binary.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const path = require('node:path');
const outDir = process.env.SMOKE_OUT_DIR || path.join(__dirname, 'output');
require('node:fs').mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', error => errors.push(error.message));
    page.on('requestfailed', req => errors.push(req.url() + ' ' + req.failure().errorText));
    const binary = page.waitForResponse(response => response.url().endsWith('.wasm'));
    const url = process.argv[2] ?? 'http://127.0.0.1:4175/';
    await page.goto(url);
    assert.equal((await binary).status(), 200);
    const status = page.locator('#status');
    await page.waitForFunction(() => document.getElementById('plan').disabled === false);
    await page.getByRole('button', { name: 'Plan path' }).click();
    assert.match(await status.textContent(), /waypoints.*direct motion blocked/);
    console.log(await status.textContent());
    await page.screenshot({ path: path.join(outDir, 'fanuc-workcell.png') });

    await page.getByLabel('Show collision spheres').check();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => Number(document.getElementById('progress').value) > 200);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    const progress = await page.locator('#progress').inputValue();
    assert.ok(Number(progress) < 1000);
    console.log('Playback paused at slider value', progress);
    await page.screenshot({ path: path.join(outDir, 'fanuc-browser.png') });
    await page.getByRole('button', { name: 'Reset pose' }).click();
    assert.equal(await page.locator('#progress').inputValue(), '0');

    await page.getByLabel('Include obstacle').uncheck();
    await page.getByRole('button', { name: 'Plan path' }).click();
    assert.match(await status.textContent(), /waypoints.*direct motion clear/);
    console.log(await status.textContent());
    assert.match(await (await page.request.get(await page.locator('aside a').evaluate(a => a.href))).text(), /TU Delft Robotics Institute/);
    assert.deepEqual(errors, []);
    console.log('WASM, robot assets, playback, collision overlay, obstacle toggle, reset and license passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

