import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readExclusions, readGuests, toCsv } from './lib/guests.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultSource = path.resolve(
  projectDir,
  '..',
  'دعوة المسجلين',
  'دورة تغسيل و تكفين الميت (الردود).xlsx'
);
const sourcePath = process.argv[2] ? path.resolve(process.argv[2]) : defaultSource;
const outputPath = path.join(projectDir, 'guests.csv');
const guests = await readGuests(sourcePath, {
  year: 2026,
  exclude: await readExclusions(projectDir)
});

await fs.writeFile(outputPath, toCsv(guests), 'utf8');
console.log(`Prepared ${guests.length} eligible 2026 guests in guests.csv.`);
