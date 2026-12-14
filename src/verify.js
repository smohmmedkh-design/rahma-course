import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import './verify.css';
import publicKey from './certificate-key.json';

const status = document.querySelector('#verification-status');
const page = document.querySelector('#verification-page');
const title = document.querySelector('#verify-title');
const intro = document.querySelector('#verify-intro');
let verificationAttempt = 0;

function decodeBase64Url(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid encoding');
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
}

async function verifyCertificate(hash) {
  const parts = hash.slice(1).split('.');
  if (parts.length !== 3 || parts[0] !== 'v1' || parts[1].length > 700) {
    throw new Error('Invalid certificate');
  }
  const name = new TextDecoder('utf-8', { fatal: true }).decode(decodeBase64Url(parts[1]));
  const signature = decodeBase64Url(parts[2]);
  if (!name.trim() || name.length > 120 || signature.length !== 64) {
    throw new Error('Invalid certificate');
  }
  const key = await crypto.subtle.importKey('jwk', publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const message = new TextEncoder().encode(`rahmah-certificate-v1\n${name}`);
  const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, signature, message);
  if (!valid) throw new Error('Invalid certificate');

  return name;
}

async function updateVerification() {
  const attempt = ++verificationAttempt;
  const details = document.querySelector('#certificate-details');
  details.hidden = true;
  document.querySelector('#attendee-name').textContent = '';
  page.classList.remove('is-verified');
  title.textContent = 'يا هلا بك في رحاب رحمة';
  intro.textContent = 'نفتح لك باب الاطمئنان؛ لحظات ونتأكد من أصالة شهادتك.';
  status.classList.remove('success-message', 'notice-error');
  status.textContent = 'جارٍ التحقق من الشهادة…';
  try {
    const name = await verifyCertificate(window.location.hash);
    if (attempt !== verificationAttempt) return;
    document.querySelector('#attendee-name').textContent = name;
    details.hidden = false;
    page.classList.add('is-verified');
    title.textContent = 'يا مرحبًا بك';
    intro.textContent = 'شهادتك موثّقة، ونفخر بأنك جزء من هذا الأثر الطيب.';
    status.textContent = 'الشهادة موثّقة ✅';
    status.classList.add('success-message');
  } catch {
    if (attempt !== verificationAttempt) return;
    status.textContent = 'تعذر التحقق من الشهادة؛ الرابط غير صالح أو الجهاز لا يدعم التحقق.';
    status.classList.add('notice-error');
  }
}

window.addEventListener('hashchange', updateVerification);
updateVerification();
