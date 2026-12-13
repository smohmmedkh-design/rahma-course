import config from '../config.json';

function valueFor(record, keys) {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return '';
}

function unwrap(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('استجابة خدمة التسجيل غير صالحة.');
  }
  if (payload.success === false || payload.ok === false || payload.status === 'error') {
    throw new Error(payload.message || 'تعذر إكمال الطلب.');
  }
  return payload.data ?? payload.attendee ?? payload.trainee ?? payload.result ?? payload;
}

async function requestJson(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error('تعذر الاتصال بخدمة التسجيل. تحقق من اتصال الإنترنت.');
  }

  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(
      response.ok
        ? 'استجابة خدمة التسجيل ليست JSON صالحًا.'
        : `تعذر الاتصال بخدمة التسجيل (HTTP ${response.status}).`
    );
  }
  if (!response.ok) {
    throw new Error(payload.message || `تعذر الاتصال بخدمة التسجيل (HTTP ${response.status}).`);
  }
  return payload;
}

function isAttended(status, time) {
  if (typeof status === 'boolean') return status;
  if (typeof status === 'number') return status > 0;
  const value = String(status ?? '').trim().toLocaleLowerCase();
  if (['true', '1', 'yes', 'present', 'نعم', 'حاضر', 'تم', '✅'].includes(value)) return true;
  return Boolean(String(time ?? '').trim());
}

function attendeeFrom(payload, requestedId) {
  const record = unwrap(payload);
  const theoryTime = valueFor(record, ['theoryTime', 'theory_time', 'وقت النظري']);
  const practicalTime = valueFor(record, ['practicalTime', 'practical_time', 'وقت التطبيقي']);
  const name = String(valueFor(record, ['name', 'fullName', 'full_name', 'الاسم الكامل'])).trim();
  if (!name) throw new Error('لم يُعثر على اسم المتدرب في استجابة الخدمة.');
  if (!Number.isFinite(record.serverTime)) {
    throw new Error('تعذر التحقق من وقت خدمة الحضور. يرجى المحاولة لاحقًا.');
  }

  return {
    id: String(valueFor(record, ['id', 'ID', 'المعرف (ID)']) || requestedId),
    name,
    serverTime: record.serverTime,
    theoryAttended: isAttended(
      valueFor(record, ['theory', 'theoryAttended', 'theoryAttendance', 'الجانب النظري (الإثنين)']),
      theoryTime
    ),
    theoryTime: String(theoryTime ?? ''),
    practicalAttended: isAttended(
      valueFor(record, ['practical', 'practicalAttended', 'practicalAttendance', 'الجانب التطبيقي (الثلاثاء)']),
      practicalTime
    ),
    practicalTime: String(practicalTime ?? '')
  };
}

function endpointUrl() {
  const endpoint = String(config.attendanceApiUrl ?? '').trim();
  if (!endpoint) throw new Error('رابط خدمة التسجيل غير مضبوط.');
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') throw new Error();
    return url;
  } catch {
    throw new Error('رابط خدمة التسجيل غير صالح.');
  }
}

export async function getAttendee(id) {
  const url = endpointUrl();
  url.searchParams.set('id', id);
  const payload = await requestJson(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store'
  });
  return attendeeFrom(payload, id);
}

async function postAction(payload) {
  const result = await requestJson(endpointUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  const data = unwrap(result);
  const successful =
    result.success === true ||
    result.ok === true ||
    result.status === 'success' ||
    data.success === true ||
    data.ok === true;
  if (!successful) {
    throw new Error(result.message || data.message || 'لم تؤكد خدمة التسجيل نجاح العملية.');
  }
  return data;
}

export async function checkIn(id, session) {
  return postAction({ action: 'checkin', id, session });
}

export async function registerAttendee(name, phone) {
  const result = await postAction({ action: 'register', name, phone });
  const id = String(valueFor(result, ['id', 'ID', 'المعرف (ID)'])).trim();
  if (!id) throw new Error('تم استلام الرد دون رقم المتدرب؛ لم يظهر رابط التحضير.');
  return {
    id,
    name: String(valueFor(result, ['name', 'fullName', 'الاسم الكامل']) || name).trim()
  };
}
