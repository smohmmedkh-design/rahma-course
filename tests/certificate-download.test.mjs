import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createCanvas, DOMMatrix, ImageData, Path2D } from '@napi-rs/canvas';
import jsQR from 'jsqr';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

globalThis.DOMMatrix = DOMMatrix;
globalThis.ImageData = ImageData;
globalThis.Path2D = Path2D;
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const root = fileURLToPath(new URL('..', import.meta.url));

test('verified visitors can download an A4 certificate with a working QR', async (t) => {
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
  if (!executablePath) return t.skip('Chrome or Edge is required for the browser test.');

  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const name = 'اسم تجريبي';
  const signature = sign('sha256', Buffer.from(`rahmah-certificate-v1\n${name}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363'
  }).toString('base64url');
  const hash = `#v1.${Buffer.from(name).toString('base64url')}.${signature}`;
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{
      name: 'test-certificate-key',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === './certificate-key.json' && importer?.endsWith('verify.js')) return '\0test-certificate-key';
      },
      load(id) {
        if (id === '\0test-certificate-key') return `export default ${JSON.stringify(publicKey.export({ format: 'jwk' }))}`;
      }
    }]
  });
  let browser;
  try {
    await server.listen();
    const url = `http://127.0.0.1:${server.httpServer.address().port}/verify.html`;
    browser = await chromium.launch({ executablePath, headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
    await page.goto(`${url}${hash}`);
    await page.waitForSelector('#verification-status.success-message');
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 60000 }),
      page.locator('#certificate-download').click()
    ]);
    const task = pdfjs.getDocument({ data: new Uint8Array(await readFile(await download.path())) });
    try {
      const pdf = await task.promise;
      assert.equal(pdf.numPages, 1);
      const pdfPage = await pdf.getPage(1);
      assert.ok(Math.abs(pdfPage.view[2] - 841.89) < 1);
      assert.ok(Math.abs(pdfPage.view[3] - 595.28) < 1);
      const link = (await pdfPage.getAnnotations()).find((annotation) => annotation.url?.includes('/verify.html#v1.'));
      assert.ok(link);
      assert.equal(link.url, `${url}${hash}`);

      const viewport = pdfPage.getViewport({ scale: 2 });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      await pdfPage.render({ canvasContext: ctx, viewport }).promise;
      const [x0, y0, x1, y1] = link.rect;
      const image = ctx.getImageData(
        Math.floor(x0 * 2), Math.floor((pdfPage.view[3] - y1) * 2),
        Math.ceil((x1 - x0) * 2), Math.ceil((y1 - y0) * 2)
      );
      assert.equal(jsQR(image.data, image.width, image.height)?.data, link.url);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally {
      await task.destroy();
    }

    await page.goto(`${url}#invalid`);
    await page.waitForSelector('#verification-status.notice-error');
    assert.equal(await page.locator('#certificate-download').isVisible(), false);

    await page.route('**/assets/certificate-stamp.png', (route) => route.abort());
    await page.goto(`${url}${hash}`);
    await page.waitForSelector('#verification-status.success-message');
    await page.locator('#certificate-download').click();
    await page.waitForSelector('#download-error:not([hidden])');
    assert.equal(await page.locator('#certificate-download').isEnabled(), true);
  } finally {
    if (browser) await browser.close();
    await server.close();
  }
});
