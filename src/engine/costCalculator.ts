// ─────────────────────────────────────────────────────────────────────────────
// Cost estimate engine (Step 5)
// ---------------------------------------------------------------------------
// Costs are computed ONLY from rates the user enters. Nothing is prefilled:
//   • one ocean-freight rate per container type used in the plan
//   • one out-of-gauge (OOG) surcharge, charged once per flatrack, platform or
//     open top that carries over-width or over-height cargo
// If any required rate is missing the total is reported as INCOMPLETE (never 0),
// so a blank rate can never masquerade as a free shipment.
// ─────────────────────────────────────────────────────────────────────────────

import type { ContainerPlan, PackingPlan } from './multiPacker';

export type Currency = 'INR' | 'USD' | 'EUR';

export const CURRENCIES: Currency[] = ['INR', 'USD', 'EUR'];

const CURRENCY_LOCALE: Record<Currency, string> = { INR: 'en-IN', USD: 'en-US', EUR: 'de-DE' };

/** Format an amount in the chosen currency (no decimals — freight is quoted in whole units). */
export function formatMoney(amount: number, currency: Currency): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency] ?? 'en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface RateCard {
  currency: Currency;
  /** Ocean freight per container type, keyed by container id. Absent = not entered. */
  freight: Record<string, number | undefined>;
  /** Out-of-gauge surcharge per qualifying open-deck container. Absent = not entered. */
  oogSurcharge?: number;
}

export interface TypeRateLine {
  containerId: string;
  containerName: string;
  count: number;
  rate: number | undefined;
  subtotal: number | undefined;
}

export interface ContainerCostLine {
  index: number;
  containerId: string;
  containerName: string;
  lot: string;
  overSize: boolean;
  freightRate: number | undefined;
  /** True when an OOG surcharge applies to this container. */
  oogApplies: boolean;
  oogRate: number | undefined;
  total: number | undefined;
}

export interface CostEstimate {
  currency: Currency;
  perType: TypeRateLine[];
  lines: ContainerCostLine[];
  freightSubtotal: number | undefined;
  oogCount: number;
  oogSubtotal: number | undefined;
  total: number | undefined;
  missingRates: string[];
  complete: boolean;
}

/** Does this container carry over-width or over-height cargo? Uses real extents. */
export function containerHasOverSize(cp: ContainerPlan): boolean {
  const c = cp.container;
  const Wcm = Math.round(c.internalWidth * 100);
  const Hcm = Math.round(c.internalHeight * 100);
  return cp.packed.some((b) => b.trueWidth > Wcm + 1 || b.trueHeight > Hcm + 1);
}

/** Only open decks (flatrack / platform / open top) attract an OOG surcharge. */
function qualifiesForOog(cp: ContainerPlan): boolean {
  return cp.deck !== 'closed' && containerHasOverSize(cp);
}

export function computeCostEstimate(plan: PackingPlan, card: RateCard): CostEstimate {
  const currency: Currency = card.currency ?? 'INR';

  // Ocean freight grouped by container type (in first-seen order).
  const order: string[] = [];
  const countByType = new Map<string, number>();
  const nameByType = new Map<string, string>();
  for (const cp of plan.containers) {
    if (!countByType.has(cp.containerId)) {
      order.push(cp.containerId);
      nameByType.set(cp.containerId, cp.containerName);
    }
    countByType.set(cp.containerId, (countByType.get(cp.containerId) ?? 0) + 1);
  }

  const missingRates: string[] = [];
  const perType: TypeRateLine[] = order.map((id) => {
    const count = countByType.get(id)!;
    const rate = card.freight[id];
    if (rate === undefined || !Number.isFinite(rate)) missingRates.push(`Freight rate for ${nameByType.get(id)}`);
    return {
      containerId: id,
      containerName: nameByType.get(id)!,
      count,
      rate,
      subtotal: rate === undefined || !Number.isFinite(rate) ? undefined : rate * count,
    };
  });

  const oogRate = card.oogSurcharge;
  const oogRateValid = oogRate !== undefined && Number.isFinite(oogRate);

  const lines: ContainerCostLine[] = plan.containers.map((cp, index) => {
    const overSize = containerHasOverSize(cp);
    const oogApplies = qualifiesForOog(cp);
    const freightRate = card.freight[cp.containerId];
    const freightKnown = freightRate !== undefined && Number.isFinite(freightRate);
    const lineOog = oogApplies ? (oogRateValid ? oogRate! : undefined) : 0;
    const total = !freightKnown || lineOog === undefined ? undefined : freightRate! + lineOog;
    return {
      index,
      containerId: cp.containerId,
      containerName: cp.containerName,
      lot: cp.lot,
      overSize,
      freightRate,
      oogApplies,
      oogRate: oogApplies ? oogRate : undefined,
      total,
    };
  });

  const oogCount = lines.filter((l) => l.oogApplies).length;
  if (oogCount > 0 && !oogRateValid) missingRates.push('Out-of-gauge surcharge');

  const freightComplete = perType.every((t) => t.subtotal !== undefined);
  const freightSubtotal = freightComplete ? perType.reduce((s, t) => s + (t.subtotal ?? 0), 0) : undefined;
  const oogSubtotal = oogCount === 0 ? 0 : (oogRateValid ? oogRate! * oogCount : undefined);
  const complete = missingRates.length === 0;
  const total = complete ? (freightSubtotal ?? 0) + (oogSubtotal ?? 0) : undefined;

  return { currency, perType, lines, freightSubtotal, oogCount, oogSubtotal, total, missingRates, complete };
}
