import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import QRCodeStyling from 'qr-code-styling';
import config from '../config.json';
import './attendance.css';
import { registerAttendee } from './attendance-api.js';

const form = document.querySelector('#register-form');
const button = document.querySelector('#register-button');
const errorMessage = document.querySelector('#register-error');
const successPanel = document.querySelector('#registration-success');
const attendanceLink = document.querySelector('#attendance-link');
const qrContainer = document.querySelector('#registration-qr');

function attendanceUrl(id) {
  const url = new URL(config.attendanceBaseUrl);
  url.searchParams.set('id', id);
  return url.toString();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;

  const name = form.elements.namedItem('name').value.trim().replace(/\s+/g, ' ');
  const phone = form.elements.namedItem('phone').value.trim();
  const digits = phone.replace(/\D/g, '');
  if (name.split(' ').length < 4) {
    errorMessage.textContent = 'يرجى إدخال الاسم الرباعي كاملًا.';
    errorMessage.hidden = false;
    return;
  }
  if (digits.length < 8 || digits.length > 15) {
    errorMessage.textContent = 'تحقق من رقم الجوال وأعد المحاولة.';
    errorMessage.hidden = false;
    return;
  }

  button.disabled = true;
  button.textContent = 'جارٍ إتمام التسجيل…';
  try {
    const registrant = await registerAttendee(name, phone);
    const link = attendanceUrl(registrant.id);
    attendanceLink.href = link;
    attendanceLink.textContent = link;
    qrContainer.replaceChildren();
    const qr = new QRCodeStyling({
      width: 220,
      height: 220,
      type: 'svg',
      data: link,
      margin: 4,
      qrOptions: { errorCorrectionLevel: 'H' },
      dotsOptions: { type: 'rounded', color: config.brand?.deep || '#103C3A' },
      cornersSquareOptions: { type: 'extra-rounded', color: config.brand?.primary || '#00A79D' },
      cornersDotOptions: { type: 'dot', color: config.brand?.deep || '#103C3A' },
      backgroundOptions: { color: '#FFFFFF' },
      image: '/assets/logo.png',
      imageOptions: {
        hideBackgroundDots: true,
        imageSize: 0.19,
        margin: 5,
        crossOrigin: 'anonymous'
      }
    });
    qr.append(qrContainer);
    form.hidden = true;
    successPanel.hidden = false;
  } catch (error) {
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = 'إتمام التسجيل';
  }
});
