// ─────────────────────────────────────────────────────────────────────────────
// Export engine (Step 6)
// ---------------------------------------------------------------------------
// Turns the finished booking plan into a downloadable workbook:
//   • Container Plan     — one row per package with x, y, z, real L/W/H, weight
//   • Container Summary  — one row per container (payload, usage, flags)
//   • Cost Estimate      — only if rates were entered (never fabricated)
// Also offers a plain CSV of the per-package plan.
// ─────────────────────────────────────────────────────────────────────────────

import * as XLSX from 'xlsx';
import type { PackingPlan } from './multiPacker';
import type { RateCard } from './costCalculator';
import { computeCostEstimate } from './costCalculator';

export type Cell = string | number;

export interface SheetSpec {
  name: string;
  rows: Cell[][];
}

const r = (n: number) => Math.round(n);

/** One row per package, with its position, real size and weight. */
export function containerPlanSheet(plan: PackingPlan): SheetSpec {
  const rows: Cell[][] = [[
    'Container #', 'Container', 'Lot', 'Deck', 'Pkg #', 'Item',
    'x_cm', 'y_cm', 'z_cm', 'L_cm', 'W_cm', 'H_cm', 'Weight_kg', 'OverWidth', 'OverHeight',
  ]];
  plan.containers.forEach((cp, i) => {
    cp.packed.forEach((b, j) => {
      rows.push([
        i + 1, cp.containerName, cp.lot, cp.deck, j + 1, b.itemName,
        r(b.x), r(b.y), r(b.z), r(b.trueLength), r(b.trueWidth), r(b.trueHeight),
        r(b.weight), b.overWidth ? 'YES' : '', b.overHeight ? 'YES' : '',
      ]);
    });
  });
  return { name: 'Container Plan', rows };
}

/** One row per container plus a totals row. */
export function containerSummarySheet(plan: PackingPlan): SheetSpec {
  const rows: Cell[][] = [[
    'Container #', 'Container', 'Lot', 'Deck', 'Packages', 'Weight_kg',
    'Payload_%', 'Volume_%', 'Used_Length_cm', 'Remaining_Length_cm', 'Flags',
  ]];
  plan.containers.forEach((cp, i) => {
    rows.push([
      i + 1, cp.containerName, cp.lot, cp.deck, cp.packed.length,
      r(cp.loadedWeightKg), r(cp.payloadPercent), r(cp.usagePercent),
      r(cp.usedLengthCm), r(cp.remainingLengthCm),
      cp.flags.map((f) => f.kind).join('; '),
    ]);
  });
  rows.push([
    '', 'TOTAL', '', '', plan.totalPlacedUnits, r(plan.totalLoadedWeightKg),
    '', '', '', '', '',
  ]);
  return { name: 'Container Summary', rows };
}

/** Cost estimate sheet — reflects the user's rates only. */
export function costSheet(plan: PackingPlan, card: RateCard): SheetSpec {
  const est = computeCostEstimate(plan, card);
  const rows: Cell[][] = [];
  rows.push(['Cost estimate', `Currency: ${est.currency}`]);
  rows.push([]);
  rows.push(['Container type', 'Count', 'Rate / container', 'Subtotal']);
  for (const t of est.perType) {
    rows.push([t.containerName, t.count, t.rate ?? '', t.subtotal ?? '']);
  }
  rows.push(['Freight subtotal', '', '', est.freightSubtotal ?? 'INCOMPLETE']);
  rows.push([]);
  rows.push([
    `Out-of-gauge surcharge (${est.oogCount} container(s))`,
    est.oogCount, card.oogSurcharge ?? '', est.oogSubtotal ?? 'INCOMPLETE',
  ]);
  rows.push(['TOTAL', '', '', est.complete ? (est.total ?? '') : 'INCOMPLETE']);
  if (!est.complete) {
    rows.push([]);
    rows.push(['Missing rates:', est.missingRates.join('; ')]);
  }
  return { name: 'Cost Estimate', rows };
}

export interface WorkbookOptions {
  rateCard?: RateCard;
  includeCost?: boolean;
}

export function buildWorkbook(plan: PackingPlan, opts: WorkbookOptions = {}): XLSX.WorkBook {
  const sheets: SheetSpec[] = [containerPlanSheet(plan), containerSummarySheet(plan)];
  if (opts.includeCost && opts.rateCard) sheets.push(costSheet(plan, opts.rateCard));

  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(s.rows), s.name);
  }
  return wb;
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

/** Trigger a download of the multi-sheet Excel workbook. */
export function downloadWorkbook(plan: PackingPlan, opts: WorkbookOptions = {}): void {
  XLSX.writeFile(buildWorkbook(plan, opts), `cargofit-plan-${stamp()}.xlsx`);
}

/** Trigger a download of just the per-package plan as CSV. */
export function downloadPlanCsv(plan: PackingPlan): void {
  const ws = XLSX.utils.aoa_to_sheet(containerPlanSheet(plan).rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Container Plan');
  XLSX.writeFile(wb, `cargofit-plan-${stamp()}.csv`);
}
