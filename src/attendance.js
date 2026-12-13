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
let attendee;

function setError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = !message;
}

function setSessionStatus(session, time) {
  const attended = session === 'theory'
    ? attendee.theoryAttended
    : attendee.practicalAttended;
  const statusElement = document.querySelector(`#${session}-status`);
  const button = document.querySelector(`[data-session="${session}"]`);
  statusElement.classList.toggle('is-attended', attended);
  statusElement.textContent = attended
    ? `تم تسجيل الحضور${time ? ` — ${time}` : ''} ✅`
    : 'لم يُسجل الحضور بعد';
  button.disabled = attended;
  if (attended) button.textContent = 'تم تأكيد الحضور ✅';
}

function renderAttendee(record) {
  attendee = record;
  attendeeName.textContent = record.name;
  attendeePanel.hidden = false;
  setSessionStatus('theory', record.theoryTime);
  setSessionStatus('practical', record.practicalTime);
}

async function handleCheckIn(button) {
  const session = button.dataset.session;
  const originalText = button.textContent;
  const sessionName = session === 'theory' ? 'النظري' : 'التطبيقي';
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
    status.textContent = 'تم تسجيل الحضور بنجاح ✅';
    button.textContent = 'تم تأكيد الحضور ✅';
    button.disabled = true;
    successMessage.textContent =
      `تم تسجيل حضور ${attendee.name} في الجانب ${sessionName} بنجاح ✅`;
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
