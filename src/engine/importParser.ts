// ─────────────────────────────────────────────────────────────────────────────
// Packing-list import engine
// Parses .xlsx / .csv packing lists into cargo items.
// Units: sizes in centimetres (cm), weights in kilograms (kg).
// Quantity defaults to 1 when the sheet has no quantity column.
// ─────────────────────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';

export type CellValue = string | number | boolean | Date | null | undefined;

export interface SheetData {
  name: string;
  /** Raw rows (array of arrays), as returned by the spreadsheet library. */
  rows: CellValue[][];
}

export type FieldKey =
  | 'packageNo'
  | 'description'
  | 'length'
  | 'width'
  | 'height'
  | 'grossWeight'
  | 'quantity'
  | 'lot'
  | 'thisSideUp'
  | 'stackable'
  | 'maxWeightOnTop'
  | 'tempControlled';

/** Maps each logical field to a column index in the sheet (undefined = not present). */
export type ColumnMapping = Partial<Record<FieldKey, number>>;

export interface SkippedRow {
  /** 1-based row number in the spreadsheet (header row is included in counting). */
  rowNumber: number;
  reason: string;
  raw: CellValue[];
}

export interface ParsedItem {
  packageNo: string;
  description: string;
  length: number;
  width: number;
  height: number;
  grossWeight: number;
  quantity: number;
  /** Lot / batch label (from a dedicated column or an in-sheet lot header row). */
  lot?: string;
  /** "This side up" — keep the item's height vertical. */
  thisSideUp?: boolean;
  /** May cargo be stacked on top of this package? */
  stackable?: boolean;
  /** Maximum weight (kg) allowed on top of this package. */
  maxWeightOnTop?: number;
  /** Temperature-controlled cargo — reefers only. */
  tempControlled?: boolean;
}

export interface ParseResult {
  items: ParsedItem[];
  skipped: SkippedRow[];
  headerRowIndex: number;
  headers: string[];
  mapping: ColumnMapping;
}

export const FIELD_LABELS: Record<FieldKey, string> = {
  packageNo: 'Package No',
  description: 'Description',
  length: 'Length (cm)',
  width: 'Width (cm)',
  height: 'Height (cm)',
  grossWeight: 'Gross Weight (kg)',
  quantity: 'Quantity',
  lot: 'Lot / Batch',
  thisSideUp: 'This side up',
  stackable: 'Stackable',
  maxWeightOnTop: 'Max weight on top (kg)',
  tempControlled: 'Temperature controlled',
};

export const ALL_FIELDS: FieldKey[] = [
  'packageNo',
  'description',
  'length',
  'width',
  'height',
  'grossWeight',
  'quantity',
  'lot',
  'thisSideUp',
  'stackable',
  'maxWeightOnTop',
  'tempControlled',
];

// ─── Value helpers ────────────────────────────────────────────────────────────

function normalizeHeader(v: CellValue): string {
  return valueToString(v).toLowerCase().replace(/[\s*()\n\r]+/g, ' ').trim();
}

function valueToString(v: CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  return String(v).trim();
}

/** Parse a cell into a finite number, tolerating "1,234", "12.5 kg", "12,5" etc. */
export function toNumber(v: CellValue): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (v === null || v === undefined || v instanceof Date) return NaN;
  let s = String(v).trim();
  if (!s) return NaN;
  // Drop everything that is not a digit, separator, sign or dot.
  s = s.replace(/[^0-9.,\-]/g, '');
  // Treat single comma as a decimal separator when no dot is present.
  if (s.includes(',') && !s.includes('.')) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number.parseFloat(s);
  return Number.isFinite(n) ? n : NaN;
}

function cellAt(row: CellValue[], index: number | undefined): CellValue {
  if (index === undefined || index < 0) return null;
  return row[index] ?? null;
}

/** Parse a cell into a boolean flag (yes/no, true/false, 1/0, x …). undefined = not stated. */
export function toBool(v: CellValue): boolean | undefined {
  if (typeof v === 'boolean') return v;
  const s = valueToString(v).toLowerCase();
  if (!s) return undefined;
  if (['yes', 'y', 'true', '1', 'x', '✓', '✔', 'stackable', 'this side up'].includes(s)) return true;
  if (['no', 'n', 'false', '0', 'nil', '-'].includes(s)) return false;
  return undefined;
}

function isBlankRow(row: CellValue[]): boolean {
  return row.every((c) => c === null || c === undefined || String(c).trim() === '');
}

// ─── Header + column detection ────────────────────────────────────────────────

/**
 * Score how well a header cell matches a logical field. Higher is better, 0 = no match.
 * "gross" is strongly preferred for weight; "net" is rejected so Net Weight is never chosen.
 */
function scoreHeader(header: string, field: FieldKey): number {
  const h = header;
  if (!h) return 0;
  const has = (kw: string) => h === kw || h.includes(kw);

  switch (field) {
    case 'grossWeight':
      if (has('net')) return 0;
      if (has('gross')) return 100;
      if (has('weight') || has('wt') || has('kg')) return 40;
      return 0;
    case 'packageNo':
      if (has('package no') || has('pkg no') || has('package number')) return 100;
      if (has('package') || has('pkg')) return 70;
      if (has('item no') || has('mark') || has('serial')) return 50;
      if (has('sl no') || has('s no') || has('sl')) return 30;
      return 0;
    case 'description':
      if (has('description')) return 100;
      if (has('descrip')) return 80;
      if (has('desc')) return 70;
      if (has('goods') || has('commodity') || has('material')) return 60;
      return 0;
    case 'length':
      if (has('length')) return 100;
      if (h === 'l' || has('l cm')) return 30;
      return 0;
    case 'width':
      if (has('width')) return 100;
      if (h === 'w' || has('w cm')) return 30;
      return 0;
    case 'height':
      if (has('height')) return 100;
      if (h === 'h' || has('h cm')) return 30;
      return 0;
    case 'quantity':
      if (has('quantity')) return 100;
      if (has('qty')) return 100;
      if (has('pcs') || has('pieces') || has('units') || has('nos')) return 60;
      return 0;
    case 'lot':
      if (has('lot')) return 100;
      if (has('batch')) return 90;
      if (has('group')) return 60;
      return 0;
    case 'thisSideUp':
      if (has('this side up') || has('side up')) return 100;
      if (has('upright') || has('orientation')) return 60;
      return 0;
    case 'stackable':
      if (has('stackable') || has('stacking')) return 100;
      if (has('stack')) return 80;
      return 0;
    case 'maxWeightOnTop':
      if (has('weight on top')) return 100;
      if (has('on top') || has('top load')) return 90;
      if (has('max weight')) return 70;
      return 0;
    case 'tempControlled':
      if (has('temperature') || has('temp controlled') || has('reefer')) return 100;
      if (has('temp') || has('refrig') || has('cold')) return 80;
      return 0;
    default:
      return 0;
  }
}

/** Detect the column for each field from a header row. Each column is used at most once. */
export function autoDetectMapping(headers: string[]): ColumnMapping {
  const normalized = headers.map(normalizeHeader);
  const used = new Set<number>();
  const mapping: ColumnMapping = {};

  // Assign in priority order so distinctive fields claim their column first.
  const order: FieldKey[] = [
    'grossWeight',
    'packageNo',
    'description',
    'length',
    'width',
    'height',
    'quantity',
    'lot',
    'thisSideUp',
    'stackable',
    'maxWeightOnTop',
    'tempControlled',
  ];

  for (const field of order) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < normalized.length; i++) {
      if (used.has(i)) continue;
      const s = scoreHeader(normalized[i], field);
      if (s > bestScore) {
        bestScore = s;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      mapping[field] = bestIdx;
      used.add(bestIdx);
    }
  }

  return mapping;
}

/** Find the most likely header row within the first `searchLimit` rows. */
export function detectHeaderRow(rows: CellValue[][], searchLimit = 20): number {
  let bestIdx = 0;
  let bestCount = 0;

  const limit = Math.min(rows.length, searchLimit);
  for (let i = 0; i < limit; i++) {
    const headers = rows[i].map(valueToString);
    const mapping = autoDetectMapping(headers);
    // A usable header needs at least the three dimensions plus one of weight/description.
    const count = Object.keys(mapping).length;
    const hasCore =
      mapping.length !== undefined &&
      mapping.width !== undefined &&
      mapping.height !== undefined &&
      (mapping.grossWeight !== undefined || mapping.description !== undefined);
    if (hasCore && count > bestCount) {
      bestCount = count;
      bestIdx = i;
    }
  }
  return bestIdx;
}

// ─── Row parsing ──────────────────────────────────────────────────────────────

/** Parse a sheet (or any row grid) into cargo items, collecting skipped rows with reasons. */
export function parseRows(
  rows: CellValue[][],
  mapping: ColumnMapping,
  headerRowIndex: number,
): ParseResult {
  const headers = (rows[headerRowIndex] ?? []).map(valueToString);
  const items: ParsedItem[] = [];
  const skipped: SkippedRow[] = [];

  // Lot section rows ("01 ST LOT", "2 ND LOT" …) set the lot for the rows that follow.
  let currentLot = '';

  for (let r = headerRowIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    // Completely blank rows are not data and are not reported.
    if (!row || isBlankRow(row)) continue;

    const rowNumber = r + 1; // 1-based
    const packageNo = valueToString(cellAt(row, mapping.packageNo));
    const description = valueToString(cellAt(row, mapping.description));
    const length = toNumber(cellAt(row, mapping.length));
    const width = toNumber(cellAt(row, mapping.width));
    const height = toNumber(cellAt(row, mapping.height));
    const rawWeight = toNumber(cellAt(row, mapping.grossWeight));
    const rawQty = toNumber(cellAt(row, mapping.quantity));

    // Section / header rows inside the sheet (e.g. "01 ST LOT", "INVOICE NO - ...")
    // have text in one column but no usable dimensions.
    const hasAnyDim = Number.isFinite(length) || Number.isFinite(width) || Number.isFinite(height);

    if (!hasAnyDim) {
      // A row that mentions "lot" starts a new lot group for the rows beneath it.
      const lotCell = row.map(valueToString).find((v) => /\blot\b/i.test(v));
      if (lotCell) currentLot = lotCell.trim();
      skipped.push({
        rowNumber,
        reason: 'No dimensions — treated as a section/header row',
        raw: row,
      });
      continue;
    }

    if (!(length > 0) || !(width > 0) || !(height > 0)) {
      skipped.push({
        rowNumber,
        reason: 'Missing or invalid dimensions (length/width/height must be > 0)',
        raw: row,
      });
      continue;
    }

    if (!Number.isFinite(rawWeight)) {
      skipped.push({
        rowNumber,
        reason: 'Missing or invalid gross weight',
        raw: row,
      });
      continue;
    }

    if (rawWeight < 0) {
      skipped.push({
        rowNumber,
        reason: 'Negative gross weight',
        raw: row,
      });
      continue;
    }

    const quantity = Number.isFinite(rawQty) && rawQty >= 1 ? Math.floor(rawQty) : 1;

    const explicitLot = valueToString(cellAt(row, mapping.lot));
    const rawTop = toNumber(cellAt(row, mapping.maxWeightOnTop));

    items.push({
      packageNo: packageNo || `Row ${rowNumber}`,
      description,
      length,
      width,
      height,
      grossWeight: rawWeight,
      quantity,
      lot: explicitLot || currentLot || undefined,
      thisSideUp: toBool(cellAt(row, mapping.thisSideUp)),
      stackable: toBool(cellAt(row, mapping.stackable)),
      maxWeightOnTop: Number.isFinite(rawTop) && rawTop >= 0 ? rawTop : undefined,
      tempControlled: toBool(cellAt(row, mapping.tempControlled)),
    });
  }

  return { items, skipped, headerRowIndex, headers, mapping };
}

/** Convenience: auto-detect header + mapping, then parse. */
export function parseSheet(rows: CellValue[][]): ParseResult {
  const headerRowIndex = detectHeaderRow(rows);
  const headers = (rows[headerRowIndex] ?? []).map(valueToString);
  const mapping = autoDetectMapping(headers);
  return parseRows(rows, mapping, headerRowIndex);
}

// ─── File reading ─────────────────────────────────────────────────────────────

/** Read a .xlsx/.xls/.csv file into one entry per sheet. */
export async function readSpreadsheet(file: File): Promise<SheetData[]> {
  const buf = await file.arrayBuffer();
  const isCsv = /\.csv$/i.test(file.name);
  const wb = isCsv
    ? XLSX.read(new TextDecoder('utf-8').decode(buf), { type: 'string', cellDates: true })
    : XLSX.read(buf, { type: 'array', cellDates: true });

  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<CellValue[]>(ws, {
      header: 1,
      blankrows: false,
      defval: null,
      raw: true,
    });
    return { name, rows };
  });
}
