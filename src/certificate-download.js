import { jsPDF } from 'jspdf';
import QRCodeStyling from 'qr-code-styling';

const scale = 8;
const pageWidth = 297;
const pageHeight = 210;

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Certificate image could not be loaded.'));
    image.src = url;
  });
}

function drawContained(ctx, image, x, y, width, height) {
  const ratio = Math.min(width / image.width, height / image.height);
  const drawnWidth = image.width * ratio;
  const drawnHeight = image.height * ratio;
  ctx.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight);
}

function drawText(ctx, text, y, size, color, maxWidth = 255, x = pageWidth / 2) {
  ctx.font = `700 ${size}px Tajawal`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText(text, x, y, maxWidth);
}

function drawRule(ctx, y) {
  ctx.fillStyle = '#1452aa';
  ctx.fillRect((pageWidth - 80) / 2, y, 80, 0.25);
}

export async function createCertificatePdf(name, verificationUrl) {
  await Promise.all([
    document.fonts.load('700 30px Tajawal', name),
    document.fonts.load('700 30px Tajawal', 'شهادة حضور برنامج تدريبي')
  ]);
  const qr = new QRCodeStyling({
    width: 600,
    height: 600,
    type: 'canvas',
    data: verificationUrl,
    margin: 24,
    qrOptions: { errorCorrectionLevel: 'M' },
    dotsOptions: { color: '#103c3a', type: 'square' },
    backgroundOptions: { color: 'transparent' }
  });
  const [logo, stamp, qrBlob] = await Promise.all([
    loadImage('/assets/logo.png'),
    loadImage('/assets/certificate-stamp.png'),
    qr.getRawData('png')
  ]);
  if (!qrBlob) throw new Error('Certificate QR code could not be generated.');
  const qrUrl = URL.createObjectURL(qrBlob);
  let qrImage;
  try {
    qrImage = await loadImage(qrUrl);
  } finally {
    URL.revokeObjectURL(qrUrl);
  }

  const canvas = document.createElement('canvas');
  canvas.width = pageWidth * scale;
  canvas.height = pageHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Certificate canvas is unavailable.');
  ctx.scale(scale, scale);

  const background = ctx.createRadialGradient(148.5, 65, 5, 148.5, 65, 180);
  background.addColorStop(0, '#ffffff');
  background.addColorStop(0.55, '#fbfcfa');
  background.addColorStop(1, '#eef6f3');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, pageWidth, pageHeight);
  ctx.strokeStyle = '#d4e5e0';
  ctx.lineWidth = 0.25;
  ctx.strokeRect(9, 9, pageWidth - 18, pageHeight - 18);

  ctx.save();
  ctx.globalAlpha = 0.09;
  for (const [x, y] of [[15, 5], [282, 205]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-42 * Math.PI / 180);
    drawContained(ctx, logo, -55, -28, 110, 56);
    ctx.restore();
  }
  ctx.restore();
  drawContained(ctx, logo, 240, 14, 39, 20);

  drawText(ctx, 'شهادة حضور برنامج تدريبي', 46, 13, '#b90000', 190);
  drawRule(ctx, 55);
  drawText(ctx, 'تشهد جمعية رحمة لإكرام الموتى بالبكيرية بأن', 68, 8, '#229e8c');
  drawText(ctx, `أ.${name}`, 84, 11, '#084eae');
  drawRule(ctx, 97);

  ctx.font = '700 8px Tajawal';
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const prefix = 'قد أتم حضور البرنامج التدريبي ';
  const course = '(تغسيل وتكفين الميت)';
  const prefixWidth = ctx.measureText(prefix).width;
  const courseWidth = ctx.measureText(course).width;
  const start = (pageWidth + prefixWidth + courseWidth) / 2;
  ctx.fillStyle = '#229e8c';
  ctx.fillText(prefix, start, 111);
  ctx.fillStyle = '#084eae';
  ctx.fillText(course, start - prefixWidth, 111);

  drawText(ctx, 'بتاريخ ٥ - ٦ / ٧ / ١٤٤٨ هـ الموافق ١٤ - ١٥ / ١٢ / ٢٠٢٦ م', 128, 7, '#b90000');
  drawText(ctx, 'نسأل الله العلي القدير له التوفيق والسداد', 143, 7, '#229e8c');
  drawRule(ctx, 153);
  drawContained(ctx, stamp, 111, 164, 32, 32);
  drawText(ctx, 'التحقق من الشهادة', 160, 3.2, '#075f59', 34, 168);
  ctx.drawImage(qrImage, 151, 164, 34, 34);

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  pdf.addImage(canvas, 'PNG', 0, 0, pageWidth, pageHeight);
  pdf.link(151, 160, 34, 38, { url: verificationUrl });
  return pdf;
}
