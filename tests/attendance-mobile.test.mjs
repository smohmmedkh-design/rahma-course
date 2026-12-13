import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const projectDir = fileURLToPath(new URL('..', import.meta.url));

test('attendance page remains readable on small screens and restores the button after an error', async () => {
  const candidates = [
    process.env.BROWSER_EXECUTABLE,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  let executablePath;
  for (const candidate of candidates) {
    try {
      await access(candidate);
      executablePath = candidate;
      break;
    } catch {
      continue;
    }
  }
  assert.ok(executablePath, 'A Chrome or Edge executable is required for the mobile layout test.');

  const server = await createServer({
    configFile: false,
    root: projectDir,
    server: { host: '127.0.0.1', port: 0 },
    logLevel: 'error'
  });
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ executablePath, headless: true });
    const url = `http://127.0.0.1:${server.httpServer.address().port}/?id=test`;
    for (const width of [320, 375, 393, 430]) {
      const page = await browser.newPage({ viewport: { width, height: 844 } });
      await page.route('https://script.google.com/**', (route) => {
        const body = route.request().method() === 'GET'
          ? {
              found: true,
              name: 'محمد صالح محمد العتيبي',
              serverTime: Date.parse('2026-12-16T12:00:00+03:00'),
              theory: false,
              practical: false
            }
          : { success: false, message: 'تعذر تسجيل الحضور.' };
        return route.fulfill({ json: body });
      });
      await page.goto(url);
      await page.waitForSelector('#attendee-panel:not([hidden])');
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const lines = (selector) => {
          const range = document.createRange();
          range.selectNodeContents(document.querySelector(selector));
          return new Set([...range.getClientRects()]
            .filter((rect) => rect.width > 0 && rect.height > 0)
            .map((rect) => Math.round(rect.top))).size;
        };
        return {
          title: lines('#course-title'),
          name: lines('#attendee-name'),
          theory: lines('#theory-button'),
          practical: lines('#practical-button'),
          overflow: document.documentElement.scrollWidth > window.innerWidth
        };
      });
      assert.deepEqual(layout, { title: 1, name: 1, theory: 1, practical: 1, overflow: false },
        `Unexpected layout at ${width}px`);
      await page.locator('#theory-button').click();
      await page.waitForSelector('#error-message:not([hidden])');
      assert.equal(await page.locator('#theory-button .button-date').count(), 1);
      assert.equal(await page.locator('#theory-button .button-date').isVisible(), false);
      assert.equal(await page.locator('#theory-button').isEnabled(), true);
      await page.setViewportSize({ width: 800, height: 844 });
      assert.equal(await page.locator('#theory-button .button-date').isVisible(), true);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
});
