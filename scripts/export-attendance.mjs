import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { guestId, readExclusions, readGuests } from './lib/guests.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultSource = path.resolve(
  projectDir,
  '..',
  'دعوة المسجلين',
  'دورة تغسيل و تكفين الميت (الردود).xlsx'
);
const sourcePath = process.argv[2] ? path.resolve(process.argv[2]) : defaultSource;
const outputPath = path.join(projectDir, 'attendance_import.csv');
const guests = await readGuests(sourcePath, {
  year: 2026,
  exclude: await readExclusions(projectDir)
});

const columns = [
  'المعرف (ID)',
  'الاسم الكامل',
  'رقم الجوال',
  'الجانب النظري (الإثنين)',
  'وقت النظري',
  'الجانب التطبيقي (الثلاثاء)',
  'وقت التطبيقي'
];
const escape = (value) => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const records = guests.map((guest) => [
  guestId(guest),
  guest.name,
  guest.phone,
  '',
  '',
  '',
  ''
]);
const csv = [
  columns.map(escape).join(','),
  ...records.map((record) => record.map(escape).join(','))
].join('\r\n');

await fs.writeFile(outputPath, `\uFEFF${csv}\r\n`, 'utf8');
console.log(
  `Exported ${guests.length} attendees (${guests.filter((guest) => guest.phone).length} with phone numbers) to ${outputPath}.`
);
