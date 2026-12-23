/**
 * Figures taken from the customer's own spreadsheets
 * ("Copy of FINAL STUFFING PLAN.xlsx") so the app can compare its plan against
 * the team's manual plan. These are NOT container specifications — they are the
 * team's own booking decisions, reproduced here for comparison only.
 *
 *  - "FR consolidation" sheet: the flatrack consolidation the team built.
 *  - "LOT - INVOICE" sheet: the per-lot container counts the team booked.
 */

export interface TeamContainerCount {
  id: string;
  label: string;
  count: number;
}

export const FR_CONSOLIDATION: TeamContainerCount[] = [
  { id: '40ft-hc-flatrack', label: "40' Flatrack (FR)", count: 19 },
  { id: '40ft-hc', label: "40' High Cube (HC)", count: 2 },
];

export const LOT_INVOICE_TOTALS: TeamContainerCount[] = [
  { id: '40ft-hc-flatrack', label: 'FR (flatrack)', count: 19 },
  { id: '40ft-open-top', label: 'OT (open top)', count: 15 },
  { id: '40ft-hc', label: 'HC (high cube)', count: 7 },
];

/** Per-lot booking the team recorded on the LOT - INVOICE sheet. */
export const LOT_INVOICE_BY_LOT: { lot: string; fr: number; ot: number; hc: number }[] = [
  { lot: '01 ST LOT', fr: 5, ot: 2, hc: 3 },
  { lot: '02 ND LOT', fr: 4, ot: 2, hc: 2 },
  { lot: '3 RD LOT', fr: 8, ot: 11, hc: 2 },
  { lot: '04 TH LOT', fr: 2, ot: 0, hc: 0 },
];

/**
 * Fewest 40 ft flatracks the lot's WIDE packages need (they run single-file along a
 * 40 ft deck). Lot 1-4 need at least 5 / 4 / 6 / 2 — a plan that reports fewer is a bug.
 */
export const WIDE_FLATRACK_MINIMUM: Record<string, number> = {
  '01 ST LOT': 5,
  '02 ND LOT': 4,
  '3 RD LOT': 6,
  '04 TH LOT': 2,
};

export function teamTotal(rows: TeamContainerCount[]): number {
  return rows.reduce((s, r) => s + r.count, 0);
}
