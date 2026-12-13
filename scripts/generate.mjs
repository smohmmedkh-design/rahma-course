import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { guestId, readExclusions, readGuests } from './lib/guests.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const previewMode = process.argv.includes('--preview');
const option = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
};
const configPath = path.resolve(projectDir, option('config', 'config.json'));
const sourcePath = path.resolve(projectDir, option('source', 'guests.csv'));
const outputPath = path.resolve(projectDir, option('output', 'output_invitations'));
const previewPath = path.resolve(projectDir, option('preview-file', 'preview.pdf'));
const config = JSON.parse(await fs.readFile(configPath, 'utf8'));

function validateConfig() {
  const required = [
    ['courseTitle', 'عنوان الدورة'],
    ['date', 'الموعد'],
    ['time', 'الوقت'],
    ['venue', 'المكان'],
    ['mapUrl', 'رابط الموقع']
  ];
  const missing = required
    .filter(([key]) => !String(config[key] ?? '').trim())
    .map(([, label]) => label);
  for (const [key, label] of [
    ['mapUrl', 'رابط الموقع'],
    ...(config.attendanceBaseUrl ? [['attendanceBaseUrl', 'رابط صفحة التحضير']] : [])
  ]) {
    if (!config[key]) continue;
    try {
      const url = new URL(config[key]);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
    } catch {
      missing.push(`${label} غير صالح`);
    }
  }
  if (missing.length) {
    throw new Error(`أكمل هذه البيانات في config.json قبل التوليد: ${missing.join('، ')}.`);
  }
}

function safeFilename(value) {
  const safe = String(value)
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 90)
    .replace(/^[\s.]+|[\s.]+$/g, '');
  return safe || 'مدعو';
}

function nameWithoutGrandfather(name) {
  const words = String(name).trim().split(/\s+/);
  const components = [];

  for (let index = 0; index < words.length; index += 1) {
    if (words[index] === 'بن' && words[index + 1]) {
      const start = index + 1;
      let end = start + 1;
      if (words[start] === 'عبد' && words[end]) end += 1;
      components.push({ start, end, connector: index });
      index = end - 1;
      continue;
    }

    let end = index + 1;
    if (words[index] === 'عبد' && words[end]) end += 1;
    components.push({ start: index, end, connector: null });
    index = end - 1;
  }

  if (components.length < 4) return words.join(' ');
  const grandfather = components[2];
  const removeFrom = grandfather.connector ?? grandfather.start;
  return [...words.slice(0, removeFrom), ...words.slice(grandfather.end)].join(' ');
}

async function findBrowser() {
  const configured = process.env.BROWSER_EXECUTABLE;
  const candidates = [
    configured,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome'
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      continue;
    }
  }
  return undefined;
}

async function loadGuests() {
  return readGuests(sourcePath, {
    year: 2026,
    exclude: await readExclusions(projectDir)
  });
}

if (!previewMode) validateConfig();
const guests = previewMode
  ? [{ honorific: '', name: '' }]
  : await loadGuests();
if (!previewMode && guests.length === 0) {
  throw new Error('لم يتم العثور على مدعوين مستوفين لشروط عام 2026.');
}
if (!previewMode && !config.attendanceBaseUrl) {
  console.warn('رابط التحضير غير مضبوط؛ زر التحضير ورمزه سيبقيان معطلين.');
}

const executablePath = await findBrowser();
if (!executablePath) {
  throw new Error('تعذر العثور على Chrome أو Edge. عيّن BROWSER_EXECUTABLE لمسار المتصفح.');
}

await fs.mkdir(previewMode ? projectDir : outputPath, { recursive: true });
const server = await createServer({
  configFile: false,
  root: projectDir,
  server: { host: '127.0.0.1', port: 0, strictPort: false },
  logLevel: 'error'
});

let browser;
try {
  await server.listen();
  const address = server.httpServer.address();
  const pageUrl = `http://127.0.0.1:${address.port}/invitation-preview.html`;
  browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--force-color-profile=srgb', '--disable-gpu-rasterization']
  });
  const page = await browser.newPage({
    viewport: { width: 1080, height: 1520 },
    deviceScaleFactor: 3
  });
  await page.goto(pageUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  const usedNames = new Map();
  for (const guest of guests) {
    const id = guestId(guest);
    const data = {
      ...config,
      honorific: guest.honorific,
      name: nameWithoutGrandfather(guest.name),
      id
    };
    await page.evaluate(async (invitation) => {
      await window.renderInvitation(invitation);
    }, data);
    await page.locator('#map-qr svg').waitFor({ state: 'attached' });
    const mapQrMarkupSize = await page.locator('#map-qr svg').evaluate((svg) => svg.outerHTML.length);
    if (mapQrMarkupSize < 1000) {
      throw new Error(`تعذر إنشاء رمز موقع صالح للمدعو "${guest.name}".`);
    }
    if (config.attendanceBaseUrl) {
      await page.locator('#attendance-qr svg').waitFor({ state: 'attached' });
      const attendanceUrl = new URL(config.attendanceBaseUrl);
      attendanceUrl.searchParams.set('id', id);
      const renderedAttendanceUrl = await page
        .locator('#attendance-direct-link')
        .getAttribute('href');
      if (renderedAttendanceUrl !== attendanceUrl.toString()) {
        throw new Error(`رابط التحضير غير مطابق للمدعو "${guest.name}".`);
      }
    }

    const baseName = previewMode
      ? 'preview'
      : guest.name
        ? `دعوة ${safeFilename([guest.honorific, guest.name].filter(Boolean).join(' '))}`
        : 'دعوة عامة';
    const nextIndex = (usedNames.get(baseName) ?? 0) + 1;
    usedNames.set(baseName, nextIndex);
    const suffix = nextIndex === 1 ? '' : ` ${String(nextIndex).padStart(2, '0')}`;
    const basePath = previewMode
      ? previewPath.replace(/\.pdf$/i, '')
      : path.join(outputPath, `${baseName}${suffix}`);

    await page.emulateMedia({ media: 'print' });
    await page.pdf({
      path: `${basePath}.pdf`,
      printBackground: true,
      preferCSSPageSize: true
    });
  }
  console.log(
    previewMode
      ? `Created ${path.basename(previewPath)}.`
      : `Created ${guests.length} invitation PDFs in ${outputPath}.`
  );
} finally {
  if (browser) await browser.close();
  await server.close();
}
