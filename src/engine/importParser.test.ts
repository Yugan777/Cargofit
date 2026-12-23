import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import {
  autoDetectMapping,
  detectHeaderRow,
  parseRows,
  type CellValue,
} from './importParser';

// Header exactly as it appears in "Copy of FINAL STUFFING PLAN.xlsx" (row 1).
const STUFFING_HEADER: CellValue[] = [
  'SL No.',
  'Package No*',
  'Descriptions',
  'Length\nin cm*',
  'Width\nin cm*',
  'Height\nin cm*',
  'Gross Weight\nin kg*',
  'Net Weight\nin kg*',
  'FR Stuffing Plan',
];

describe('autoDetectMapping', () => {
  it('maps the stuffing-plan columns correctly', () => {
    const m = autoDetectMapping(STUFFING_HEADER.map((c) => String(c)));
    expect(m.packageNo).toBe(1);
    expect(m.description).toBe(2);
    expect(m.length).toBe(3);
    expect(m.width).toBe(4);
    expect(m.height).toBe(5);
    expect(m.grossWeight).toBe(6); // Gross Weight, never Net Weight (col 7)
    expect(m.quantity).toBeUndefined();
  });

  it('prefers Gross Weight over Net Weight regardless of order', () => {
    const m = autoDetectMapping(['Net Weight (kg)', 'Gross Weight (kg)']);
    expect(m.grossWeight).toBe(1);
  });

  it('never maps a Net Weight column as gross weight', () => {
    const m = autoDetectMapping(['Description', 'Net Weight']);
    expect(m.grossWeight).toBeUndefined();
  });
});

describe('detectHeaderRow', () => {
  it('finds the header when preceded by title rows', () => {
    const rows: CellValue[][] = [
      ['PACKING LIST', null, null, null, null],
      [null, null, null, null, null],
      ['Package No', 'Description', 'Length', 'Width', 'Height', 'Gross Weight'],
      ['P1', 'Widget', 10, 20, 30, 5],
    ];
    expect(detectHeaderRow(rows)).toBe(2);
  });
});

describe('parseRows', () => {
  const rows: CellValue[][] = [
    STUFFING_HEADER,
    ['01 ST LOT', null, null, null, null, null, null, null, null],
    [1, 'PRIM-CCM/019/0063', 'Discharge roller table', 693, 340, 140, 11031, 8681, '1 ST FR'],
    ['INVOICE NO - 2724002197 - 03 PKGS', null, null, 'Tundish cover', null, null, null, null, null],
    [2, 'PRIM-CCM/019/0320', 'Tundish Cover', 380, 280, 186, 4261, 3911, '1 ST FR PART'],
    [null, null, null, null, null, null, null, null, null], // blank row
    [3, 'PRIM-CCM/019/XXXX', 'Bad row: no dims', 0, 0, 0, 100, 90, null],
    [4, 'PRIM-CCM/019/YYYY', 'Bad row: no weight', 100, 100, 100, null, null, null],
  ];

  const headers = STUFFING_HEADER.map((c) => String(c));
  const mapping = autoDetectMapping(headers);
  const result = parseRows(rows, mapping, 0);

  it('parses valid data rows', () => {
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      packageNo: 'PRIM-CCM/019/0063',
      description: 'Discharge roller table',
      length: 693,
      width: 340,
      height: 140,
      grossWeight: 11031,
      quantity: 1,
    });
  });

  it('defaults quantity to 1 when there is no quantity column', () => {
    expect(result.items.every((i) => i.quantity === 1)).toBe(true);
  });

  it('skips section/header rows with a reason', () => {
    // Rows 2 and 4 are section/header rows inside the sheet.
    const sectionRows = result.skipped.filter((s) => s.reason.includes('section'));
    expect(sectionRows.map((s) => s.rowNumber)).toEqual([2, 4]);
  });

  it('skips rows with invalid dimensions and missing weight', () => {
    const rowNums = result.skipped.map((s) => s.rowNumber);
    expect(rowNums).toContain(7); // zero dims
    expect(rowNums).toContain(8); // missing weight
    expect(result.skipped).toHaveLength(4);
  });

  it('ignores completely blank rows', () => {
    expect(result.skipped.map((s) => s.rowNumber)).not.toContain(6);
  });
});

describe('integration: real stuffing plan file', () => {
  const fileUrl = new URL('../../../Copy of FINAL STUFFING PLAN.xlsx', import.meta.url);
  const path = fileURLToPath(fileUrl);

  it.skipIf(!existsSync(path))('parses the FINAL STUFFING PLAN sheet', () => {
    const wb = XLSX.read(readFileSync(path), { type: 'buffer', cellDates: true });
    // The sheet name in the file has a trailing space.
    const sheetName = wb.SheetNames.find((n) => n.trim().toUpperCase().includes('STUFFING'));
    expect(sheetName).toBeTruthy();
    const ws = wb.Sheets[sheetName!];
    const rows = XLSX.utils.sheet_to_json<CellValue[]>(ws, {
      header: 1,
      blankrows: false,
      defval: null,
      raw: true,
    });

    const headerRowIndex = detectHeaderRow(rows);
    const headers = rows[headerRowIndex].map((c) => (c == null ? '' : String(c)));
    const mapping = autoDetectMapping(headers);
    const result = parseRows(rows, mapping, headerRowIndex);

    // Every parsed item must be physically valid.
    expect(result.items.length).toBeGreaterThan(0);
    for (const it of result.items) {
      expect(it.length).toBeGreaterThan(0);
      expect(it.width).toBeGreaterThan(0);
      expect(it.height).toBeGreaterThan(0);
      expect(it.grossWeight).toBeGreaterThanOrEqual(0);
    }
    // Section rows must be reported, not silently dropped.
    expect(result.skipped.length).toBeGreaterThan(0);

    // Surface a short human-readable summary in the test output.
    console.log(
      `[stuffing plan] items=${result.items.length} skipped=${result.skipped.length} ` +
        `headerRow=${headerRowIndex + 1} grossCol=${mapping.grossWeight}`,
    );
  });
});
