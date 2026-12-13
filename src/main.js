import initialConfig from '../config.json';
import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import QRCodeStyling from 'qr-code-styling';
import './style.css';

const form = document.querySelector('#preview-form');
const field = (name) => form.elements.namedItem(name);
const config = initialConfig;

function setText(id, value, fallback) {
  document.getElementById(id).textContent = value?.trim() || fallback;
}

function fitGuestName() {
  const element = document.getElementById('guest-name');
  let fontSize = 54;
  element.style.whiteSpace = 'nowrap';
  element.style.fontSize = `${fontSize}px`;
  while (element.scrollWidth > element.clientWidth && fontSize > 20) {
    fontSize -= 1;
    element.style.fontSize = `${fontSize}px`;
  }
}

function renderQr({
  containerId,
  url,
  captionId,
  placeholder,
  linkedCaption = 'امسح الرمز للتفاصيل',
  directLinkId
}) {
  const container = document.getElementById(containerId);
  const caption = document.getElementById(captionId);
  const directLink = directLinkId ? document.getElementById(directLinkId) : null;
  container.replaceChildren();
  directLink?.removeAttribute('href');
  directLink?.setAttribute('aria-disabled', 'true');

  if (!url?.trim()) {
    const empty = document.createElement('div');
    empty.className = 'qr-empty';
    empty.textContent = 'QR';
    container.append(empty);
    caption.textContent = placeholder;
    return;
  }

  try {
    const parsedUrl = new URL(url);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error();
  } catch {
    const empty = document.createElement('div');
    empty.className = 'qr-empty';
    empty.textContent = 'رابط غير صالح';
    container.append(empty);
    caption.textContent = 'تحقق من الرابط';
    return;
  }

  if (directLink) {
    directLink.href = url.trim();
    directLink.removeAttribute('aria-disabled');
  }

  const qr = new QRCodeStyling({
    width: 220,
    height: 220,
    type: 'svg',
    data: url.trim(),
    margin: 4,
    qrOptions: {
      errorCorrectionLevel: 'H'
    },
    dotsOptions: {
      type: 'rounded',
      color: config.brand?.deep || '#103C3A'
    },
    cornersSquareOptions: {
      type: 'extra-rounded',
      color: config.brand?.primary || '#00A79D'
    },
    cornersDotOptions: {
      type: 'dot',
      color: config.brand?.deep || '#103C3A'
    },
    backgroundOptions: {
      color: '#FFFFFF'
    },
    image: '/assets/logo.png',
    imageOptions: {
      hideBackgroundDots: true,
      imageSize: 0.19,
      margin: 5,
      crossOrigin: 'anonymous'
    }
  });
  qr.append(container);
  caption.textContent = linkedCaption;
}

function getAttendanceUrl(data) {
  if (data.attendanceUrl) return data.attendanceUrl;
  if (!data.attendanceBaseUrl || !data.id) return '';

  const url = new URL(data.attendanceBaseUrl);
  url.searchParams.set('id', data.id);
  return url.toString();
}

window.renderInvitation = async (data) => {
  setText('course-title', data.courseTitle, 'دورة تغسيل وتكفين الميت');
  setText('guest-caption', data.honorific, 'الأستاذ');
  setText('guest-name', data.name, 'ضيفنا الكريم');
  await document.fonts.ready;
  fitGuestName();
  setText('event-date', data.date, 'يحدد لاحقًا');
  setText('event-time', data.time, 'يحدد لاحقًا');
  setText('event-venue', data.venue, 'يحدد لاحقًا');
  setText('venue-note', data.venueNote, '');

  renderQr({
    containerId: 'map-qr',
    url: data.mapUrl,
    captionId: 'map-caption',
    placeholder: 'يضاف رابط الموقع',
    directLinkId: 'map-direct-link',
    linkedCaption: 'امسح الرمز لفتح الموقع'
  });
  renderQr({
    containerId: 'attendance-qr',
    url: getAttendanceUrl(data),
    captionId: 'attendance-caption',
    placeholder: 'يُمسح عند الحضور',
    directLinkId: 'attendance-direct-link',
    linkedCaption: 'يُمسح عند الحضور'
  });
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
};

function renderForm() {
  window.renderInvitation({
    ...config,
    name: field('name').value,
    honorific: field('honorific').value,
    courseTitle: field('courseTitle').value,
    date: field('date').value,
    time: field('time').value,
    venue: field('venue').value,
    mapUrl: field('mapUrl').value,
    attendanceBaseUrl: field('attendanceBaseUrl').value
  });
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  renderForm();
});

field('courseTitle').value = config.courseTitle || '';
field('date').value = config.date || '';
field('time').value = config.time || '';
field('venue').value = config.venue || '';
field('mapUrl').value = config.mapUrl || '';
field('attendanceBaseUrl').value = config.attendanceBaseUrl || '';
await window.renderInvitation(config);
