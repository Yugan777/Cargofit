import { describe, it, expect } from 'vitest';
import { planContainers } from './multiPacker';
import { computeCostEstimate, formatMoney } from './costCalculator';
import type { CargoItem } from './packingAlgorithm';

function item(over: Partial<CargoItem>): CargoItem {
  return {
    id: 'i1', name: 'Item', length: 200, width: 100, height: 100,
    weight: 100, quantity: 1, color: '#00d4ff', lot: 'L1', ...over,
  };
}

/** Two dims over 2.35 m → can only travel on an open deck (flatrack). */
const WIDE = item({ id: 'wide', name: 'Wide', length: 500, width: 240, height: 100, weight: 5000 });

function rateEveryType(plan: ReturnType<typeof planContainers>, value = 100000): Record<string, number> {
  const freight: Record<string, number> = {};
  for (const t of plan.containerCounts) freight[t.containerId] = value;
  return freight;
}

describe('cost estimate — rates are never invented', () => {
  it('reports INCOMPLETE (not zero) when no rates are entered', () => {
    const plan = planContainers([item({})]);
    expect(plan.totalContainers).toBeGreaterThan(0);

    const est = computeCostEstimate(plan, { currency: 'INR', freight: {} });
    expect(est.complete).toBe(false);
    expect(est.total).toBeUndefined();
    expect(est.freightSubtotal).toBeUndefined();
    expect(est.missingRates.length).toBeGreaterThanOrEqual(1);
    expect(est.missingRates.some((m) => m.startsWith('Freight rate'))).toBe(true);
  });

  it('is complete once every used container type has a rate', () => {
    const plan = planContainers([item({})]);
    const est = computeCostEstimate(plan, { currency: 'INR', freight: rateEveryType(plan) });
    expect(est.complete).toBe(true);
    expect(est.oogCount).toBe(0);
    expect(est.oogSubtotal).toBe(0);
    expect(est.total).toBe(plan.totalContainers * 100000);
  });
});

describe('cost estimate — out-of-gauge surcharge', () => {
  it('applies only to open decks carrying over-size cargo', () => {
    const plan = planContainers([WIDE, item({ id: 'norm', name: 'Norm' })]);
    const flatIndex = plan.containers.findIndex((cp) => cp.deck !== 'closed');
    const closedIndex = plan.containers.findIndex((cp) => cp.deck === 'closed');
    expect(flatIndex).toBeGreaterThanOrEqual(0);
    expect(closedIndex).toBeGreaterThanOrEqual(0);

    const est = computeCostEstimate(plan, {
      currency: 'INR', freight: rateEveryType(plan), oogSurcharge: 50000,
    });
    expect(est.lines[flatIndex].overSize).toBe(true);
    expect(est.lines[flatIndex].oogApplies).toBe(true);
    expect(est.lines[closedIndex].oogApplies).toBe(false);
    expect(est.oogCount).toBe(1);
    expect(est.oogSubtotal).toBe(50000);
    expect(est.complete).toBe(true);
    expect(est.total).toBe((est.freightSubtotal ?? 0) + 50000);
  });

  it('stays incomplete when freight is filled but the OOG surcharge is missing', () => {
    const plan = planContainers([WIDE]);
    const est = computeCostEstimate(plan, { currency: 'INR', freight: rateEveryType(plan) });
    expect(est.oogCount).toBeGreaterThan(0);
    expect(est.complete).toBe(false);
    expect(est.missingRates).toContain('Out-of-gauge surcharge');
    expect(est.total).toBeUndefined();
    expect(est.oogSubtotal).toBeUndefined();
  });
});

describe('cost estimate — currency formatting', () => {
  it('formats an amount in the chosen currency', () => {
    const out = formatMoney(1234567, 'INR');
    expect(typeof out).toBe('string');
    expect(out).toContain('₹');
    expect(out).toMatch(/12,34,567|1,234,567/);
  });
});
