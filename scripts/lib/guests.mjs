import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { readFirstWorksheet } from './xlsx.mjs';

export async function readExclusions(projectDir) {
  const file = path.join(projectDir, 'private-exclusions.json');
  const exclusions = JSON.parse(await fs.readFile(file, 'utf8'));
  if (!Array.isArray(exclusions) || !exclusions.every((value) => typeof value === 'string')) {
    throw new Error('يجب أن يحتوي private-exclusions.json على قائمة نصوص صالحة.');
  }
  return exclusions;
}

function parseDate(value) {
  if (value instanceof Date && !Number.isNaN(value.valueOf())) return value;
  if (typeof value === 'number' || /^\d+(?:\.\d+)?$/.test(String(value).trim())) {
    const serial = Number(value);
    if (serial > 0 && serial < 100000) {
      return new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
    }
  }

  const text = String(value ?? '').trim();
  const dayFirst = text.match(/^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})/);
  if (dayFirst) {
    const [, day, month, year] = dayFirst;
    const parsed = new Date(Number(year), Number(month) - 1, Number(day));
    if (!Number.isNaN(parsed.valueOf())) return parsed;
  }

  const parsed = new Date(text);
  return Number.isNaN(parsed.valueOf()) ? null : parsed;
}

function headerIndex(headers, pattern) {
  return headers.findIndex((header) => pattern.test(String(header ?? '').trim()));
}

function findHeaderColumn(headers, pattern) {
  return Object.keys(headers).find((column) => pattern.test(String(headers[column] ?? '').trim()));
}

function rowFromWorksheet(cells, headerColumns) {
  return {
    name: cells[headerColumns.name] ?? '',
    honorific: cells[headerColumns.honorific] ?? '',
    registeredAt: cells[headerColumns.registeredAt] ?? '',
    phone: cells[headerColumns.phone] ?? ''
  };
}

function readWorkbook(buffer) {
  const rows = readFirstWorksheet(buffer);
  const headers = rows[0] ?? {};
  const headerColumns = {
    name: findHeaderColumn(headers, /الاسم|name/i),
    honorific: findHeaderColumn(headers, /اللقب|honorific|title/i),
    registeredAt: findHeaderColumn(headers, /طابع زمني|timestamp|date/i),
    phone: findHeaderColumn(headers, /رقم\s*الجوال|phone|mobile/i)
  };
  if (!headerColumns.name) throw new Error('لم يتم العثور على عمود الاسم في ملف Excel.');
  return rows.slice(1).map((cells) => rowFromWorksheet(cells, headerColumns));
}

function readCsv(text) {
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    bom: true,
    trim: true
  });
  return records.map((record) => ({
    name: record.name ?? record['الاسم'] ?? record['الاسم رباعي  ؟'] ?? '',
    honorific: record.honorific ?? record.title ?? record['اللقب'] ?? '',
    registeredAt:
      record.registered_at ?? record.timestamp ?? record['طابع زمني'] ?? '',
    phone: record.phone ?? record['رقم الجوال'] ?? record['رقم الجوال  ؟'] ?? ''
  }));
}

export function guestId({ name, registeredAt }) {
  return createHash('sha256')
    .update(`${name}\0${registeredAt}`)
    .digest('hex')
    .slice(0, 12);
}

export async function readGuests(
  sourcePath,
  { year = 2026, exclude = [] } = {}
) {
  const extension = path.extname(sourcePath).toLowerCase();
  const buffer = await fs.readFile(sourcePath);
  const rows = extension === '.xlsx'
    ? readWorkbook(buffer)
    : extension === '.csv'
      ? readCsv(buffer.toString('utf8'))
      : (() => {
          throw new Error('صيغة المصدر يجب أن تكون XLSX أو CSV.');
        })();

  const guests = [];
  const excludedNames = (Array.isArray(exclude) ? exclude : [exclude])
    .map((term) => String(term ?? '').trim().toLocaleLowerCase())
    .filter(Boolean);
  for (const row of rows) {
    const name = String(row.name ?? '').trim();
    const honorific = String(row.honorific ?? '').trim();
    if (!name && !String(row.registeredAt ?? '').trim()) continue;
    if (!name) throw new Error('يوجد صف بيانات بدون اسم مدعو.');
    if (excludedNames.some((term) => name.toLocaleLowerCase().includes(term))) continue;

    const registeredAt = String(row.registeredAt ?? '').trim();
    if (registeredAt) {
      const date = parseDate(registeredAt);
      if (!date) throw new Error(`تعذر قراءة تاريخ تسجيل أحد الصفوف (${registeredAt}).`);
      if (year && date.getFullYear() !== Number(year)) continue;
    }
    guests.push({
      honorific,
      name,
      registeredAt: parseDate(registeredAt)?.toISOString() ?? '',
      phone: String(row.phone ?? '').trim()
    });
  }
  return guests;
}

export function toCsv(rows) {
  const escape = (value) => {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const header = ['honorific', 'name', 'registered_at'];
  return [
    header.join(','),
    ...rows.map((row) => [row.honorific, row.name, row.registeredAt].map(escape).join(','))
  ].join('\r\n') + '\r\n';
}
