import path from 'node:path';
import { unzipSync } from 'fflate';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseAttributeValue: false,
  trimValues: false
});

function asArray(value) {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function textContent(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(textContent).join('');
  if (!value || typeof value !== 'object') return '';
  return Object.entries(value)
    .filter(([key]) => key === 't' || key === '#text')
    .map(([, part]) => textContent(part))
    .join('');
}

function cellValue(cell, sharedStrings) {
  const type = cell['@_t'];
  if (type === 'inlineStr') return textContent(cell.is);
  const value = cell.v ?? '';
  if (type === 's') return sharedStrings[Number(value)] ?? '';
  return value;
}

function columnName(reference) {
  return String(reference).replace(/\d/g, '');
}

function sheetEntry(files, workbook, relationships) {
  const sheets = asArray(workbook.workbook?.sheets?.sheet);
  if (!sheets.length) throw new Error('ملف Excel لا يحتوي على ورقة عمل.');
  const relationshipId = sheets[0]['@_r:id'];
  const rels = asArray(relationships.Relationships?.Relationship);
  const relation = rels.find((item) => item['@_Id'] === relationshipId);
  if (!relation?.['@_Target']) throw new Error('تعذر تحديد ورقة العمل في ملف Excel.');

  const target = relation['@_Target'].replace(/^\/+/, '');
  const entryName = target.startsWith('xl/')
    ? target
    : path.posix.normalize(path.posix.join('xl', target));
  if (!files[entryName]) throw new Error(`ورقة العمل غير موجودة: ${entryName}`);
  return files[entryName];
}

export function readFirstWorksheet(buffer) {
  const files = unzipSync(new Uint8Array(buffer));
  const workbookBytes = files['xl/workbook.xml'];
  const relationshipsBytes = files['xl/_rels/workbook.xml.rels'];
  if (!workbookBytes || !relationshipsBytes) {
    throw new Error('الملف ليس ملف Excel بصيغة XLSX صالحًا.');
  }

  const workbook = parser.parse(new TextDecoder().decode(workbookBytes));
  const relationships = parser.parse(new TextDecoder().decode(relationshipsBytes));
  const sharedStringsBytes = files['xl/sharedStrings.xml'];
  const sharedStrings = sharedStringsBytes
    ? asArray(parser.parse(new TextDecoder().decode(sharedStringsBytes)).sst?.si).map(textContent)
    : [];
  const worksheetBytes = sheetEntry(files, workbook, relationships);
  const worksheet = parser.parse(new TextDecoder().decode(worksheetBytes));
  const rows = asArray(worksheet.worksheet?.sheetData?.row);

  return rows.map((row) => {
    const cells = {};
    for (const cell of asArray(row.c)) {
      const reference = cell['@_r'];
      if (reference) cells[columnName(reference)] = cellValue(cell, sharedStrings);
    }
    return cells;
  });
}
