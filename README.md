# نظام دعوات وتحضير جمعية رحمة

يحتوي المستودع على صفحات ثابتة لـGitHub Pages، مع حفظ بيانات التسجيل والحضور عبر Google Apps Script:

- `/` بطاقة التحضير للمتدرب (`?id=...`).
- `/register.html` تسجيل متدرب جديد وإظهار رابط وQR التحضير.
- `/invitation-preview.html` معاينة البطاقة ومصدر توليد الدعوات.
- `/verify.html` التحقق من الشهادة وتحميل نسخة PDF بدون رقم الهوية بعد التحقق. يُنشأ الملف داخل المتصفح ولا تُرفع ملفات الشهادات أو أرقام الهوية إلى الموقع.

## الإعداد والنشر

1. ثبّت Node.js 22.13 أو أحدث، ثم نفّذ `npm ci`.
2. اضبط `attendanceApiUrl` و`attendanceBaseUrl` في `config.json`.
3. أعد نشر Google Apps Script بحيث يقبل الوصول العام ويرجع JSON صالحًا.
4. في إعدادات المستودع، اختر GitHub Actions مصدرًا لـGitHub Pages. سير العمل في `.github/workflows/deploy-pages.yml` يبني الموقع وينشره.
5. يحتفظ `CNAME` بجذر المستودع وبنسخة في `public/CNAME` لكي يُضمّن النطاق في مجلد البناء.

## عقد Google Apps Script

تُرسل عمليات الحضور والتسجيل بـ`Content-Type: text/plain;charset=utf-8`:

```json
{"action":"checkin","id":"ATTENDEE_ID","session":"theory"}
{"action":"checkin","id":"ATTENDEE_ID","session":"practical"}
{"action":"register","name":"الاسم الرباعي","phone":"05xxxxxxxx"}
```

استعلام التحضير هو `GET ?id=ATTENDEE_ID`. على الخدمة إرجاع JSON يتضمن الاسم الكامل وحالتي الحضور وأوقاتهما؛ مثال:

```json
{
  "success": true,
  "data": {
    "id": "ATTENDEE_ID",
    "name": "الاسم الكامل",
    "theoryAttended": false,
    "theoryTime": "",
    "practicalAttended": false,
    "practicalTime": ""
  }
}
```

ينبغي أن تُرجع عمليات `POST` قيمة نجاح صريحة (`success: true` أو `ok: true` أو `status: "success"`). على التسجيل إرجاع `id` ورقم المتدرب الذي ستُنشأ منه بطاقة التحضير.

لا يوضع أي رمز سري في صفحات الويب العامة. بيانات الجوال وقائمة الترحيل لا تُضمّن في بناء الموقع أو Git.

## قائمة المتدربين الحاليين

قبل تشغيل أوامر المتدربين، أنشئ ملفًا محليًا باسم `private-exclusions.json` يحتوي مصفوفة JSON بأسماء أو عبارات الاستبعاد. الملف خاص ومستثنى من Git.

```powershell
npm run export-attendance
```

ينشئ الأمر `attendance_import.csv` محليًا، بأعمدة ورقة Attendance المطلوبة. يحمل أرقام الجوال المتوفرة في ملف الردود، ويترك البقية فارغة. الملف مستثنى من Git؛ الصقه يدويًا في Google Sheets. المعرّفات هي نفسها الموجودة في QR الدعوات.

يُنشأ `guests.csv` من ملف الردود باستخدام:

```powershell
npm run prepare-guests
```

## المعاينة وتوليد الدعوات

شغّل `npm run dev` ثم افتح `/invitation-preview.html` للمعاينة. لتصدير PDF لكل اسم:

```powershell
npm run generate
```

تحفظ الملفات في `output_invitations/`، وهو مجلد مستثنى من Git.
