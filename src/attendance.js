import '@fontsource/tajawal/400.css';
import '@fontsource/tajawal/500.css';
import '@fontsource/tajawal/700.css';
import '@fontsource/tajawal/800.css';
import './attendance.css';
import { checkIn, getAttendee } from './attendance-api.js';

const loadingMessage = document.querySelector('#loading-message');
const errorMessage = document.querySelector('#error-message');
const attendeePanel = document.querySelector('#attendee-panel');
const successMessage = document.querySelector('#success-message');
const attendeeName = document.querySelector('#attendee-name');
const buttons = [...document.querySelectorAll('[data-session]')];
const attendeeId = new URL(window.location.href).searchParams.get('id')?.trim() ?? '';
const sessionOpenings = {
  theory: {
    time: Date.parse('2026-12-14T16:00:00+03:00'),
    message: 'يفتح التحضير يوم الإثنين الساعة ٤:٠٠ مساءً بتوقيت السعودية.'
  },
  practical: {
    time: Date.parse('2026-12-15T16:00:00+03:00'),
    message: 'يفتح التحضير يوم الثلاثاء الساعة ٤:٠٠ مساءً بتوقيت السعودية.'
  }
};
let attendee;
let serverTimeAtLoad;
let pageClockAtLoad;

function setError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

function setSessionStatus(session) {
  const attended = session === 'theory'
    ? attendee.theoryAttended
    : attendee.practicalAttended;
  const statusElement = document.querySelector(`#${session}-status`);
  const button = document.querySelector(`[data-session="${session}"]`);
  statusElement.classList.toggle('is-attended', attended);
  if (attended) {
    statusElement.textContent = 'تم تسجيل حضورك ✅';
    button.disabled = true;
    button.textContent = 'تم تأكيد الحضور ✅';
    return;
  }

  const opening = sessionOpenings[session];
  const remaining = opening.time - (serverTimeAtLoad + performance.now() - pageClockAtLoad);
  if (remaining > 0) {
    statusElement.textContent = opening.message;
    button.disabled = true;
    setTimeout(() => setSessionStatus(session), Math.min(remaining, 2147483647));
  } else {
    statusElement.textContent = 'لم يُسجل الحضور بعد';
    button.disabled = false;
  }
}

function renderAttendee(record) {
  attendee = record;
  serverTimeAtLoad = record.serverTime;
  pageClockAtLoad = performance.now();
  attendeeName.textContent = record.name;
  attendeePanel.hidden = false;
  setSessionStatus('theory');
  setSessionStatus('practical');
}

async function handleCheckIn(button) {
  const session = button.dataset.session;
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'جارٍ تسجيل الحضور…';
  setError('');
  successMessage.hidden = true;

  try {
    await checkIn(attendeeId, session);
    if (session === 'theory') attendee.theoryAttended = true;
    else attendee.practicalAttended = true;
    const status = document.querySelector(`#${session}-status`);
    status.classList.add('is-attended');
    status.textContent = 'تم تسجيل حضورك ✅';
    button.textContent = 'تم تأكيد الحضور ✅';
    button.disabled = true;
    successMessage.textContent = 'تم تسجيل حضورك ✅';
    successMessage.hidden = false;
  } catch (error) {
    button.disabled = false;
    button.textContent = originalText;
    setError(error.message);
  }
}

if (!/^[\w-]{1,120}$/u.test(attendeeId)) {
  loadingMessage.hidden = true;
  setError('رابط بطاقة التحضير غير مكتمل أو غير صالح.');
} else {
  for (const button of buttons) {
    button.addEventListener('click', () => handleCheckIn(button));
  }
  getAttendee(attendeeId)
    .then((record) => {
      loadingMessage.hidden = true;
      renderAttendee(record);
    })
    .catch((error) => {
      loadingMessage.hidden = true;
      setError(error.message);
    });
}
