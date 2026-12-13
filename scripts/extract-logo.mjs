import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.resolve(
  projectDir,
  '..',
  'الشعارات',
  'الشعار بجودة عالية.pdf'
);
const outputDir = path.join(projectDir, 'public', 'assets');
const outputPath = path.join(outputDir, 'logo.png');
const brandPath = path.join(outputDir, 'brand.json');

const source = new Uint8Array(await fs.readFile(sourcePath));
const loadingTask = getDocument({
  data: source,
  useSystemFonts: true,
  isEvalSupported: false
});
const pdf = await loadingTask.promise;

try {
  if (pdf.numPages !== 1) {
    throw new Error(`توقعنا صفحة واحدة في ملف الشعار، ووجدنا ${pdf.numPages}.`);
  }

  const page = await pdf.getPage(1);
  const scale = 9;
  const artBox = [79.8719, 36.1727, 543.75, 275.638];
  const viewport = page.getViewport({ scale });
  const pageCanvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const context = pageCanvas.getContext('2d');
  context.clearRect(0, 0, pageCanvas.width, pageCanvas.height);
  await page.render({
    canvasContext: context,
    viewport,
    background: 'rgba(0,0,0,0)'
  }).promise;

  const cropX = Math.round(artBox[0] * scale);
  const cropY = Math.round((page.view[3] - artBox[3]) * scale);
  const cropWidth = Math.round((artBox[2] - artBox[0]) * scale);
  const cropHeight = Math.round((artBox[3] - artBox[1]) * scale);
  const canvas = createCanvas(cropWidth, cropHeight);
  canvas.getContext('2d').drawImage(
    pageCanvas,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    0,
    0,
    cropWidth,
    cropHeight
  );

  await fs.mkdir(outputDir, { recursive: true });
  await fs.writeFile(outputPath, canvas.toBuffer('image/png'));
  await fs.writeFile(
    brandPath,
    `${JSON.stringify({
      extractedFrom: path.basename(sourcePath),
      colors: {
        primary: { hex: '#00A79D', source: 'PDF vector RGB 0 0.655 0.616' },
        white: { hex: '#FFFFFF', source: 'PDF vector RGB 1 1 1' }
      },
      designAccents: {
        deep: '#103C3A',
        copper: '#C5A675',
        ivory: '#F7F4EC'
      },
      logo: {
        file: 'logo.png',
        format: 'PNG',
        transparent: true,
        width: canvas.width,
        height: canvas.height
      }
    }, null, 2)}\n`,
    'utf8'
  );
  console.log(`Extracted transparent ${canvas.width}x${canvas.height} logo to public/assets/logo.png`);
} finally {
  await loadingTask.destroy();
}
