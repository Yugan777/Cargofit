import { describe, it, expect } from 'vitest';
import { planContainers } from './multiPacker';
import {
  containerPlanSheet, containerSummarySheet, costSheet, buildWorkbook,
} from './exportPlan';
import type { CargoItem } from './packingAlgorithm';

function item(over: Partial<CargoItem>): CargoItem {
  return {
    id: 'i1', name: 'Item', length: 200, width: 100, height: 100,
    weight: 100, quantity: 1, color: '#00d4ff', lot: 'L1', ...over,
  };
}

describe('export — workbook sheets', () => {
  it('container plan has one row per placed package plus a header', () => {
    const plan = planContainers([item({ quantity: 3 })]);
    const sheet = containerPlanSheet(plan);
    expect(sheet.name).toBe('Container Plan');
    expect(sheet.rows.length).toBe(1 + plan.totalPlacedUnits);
    expect(sheet.rows[0][0]).toBe('Container #');
    for (const h of ['x_cm', 'y_cm', 'z_cm', 'L_cm', 'W_cm', 'H_cm', 'Weight_kg']) {
      expect(sheet.rows[0]).toContain(h);
    }
    // Every data row carries a real L/W/H and a weight.
    const dataRow = sheet.rows[1];
    expect(Number(dataRow[9])).toBeGreaterThan(0);
    expect(Number(dataRow[12])).toBe(100);
  });

  it('container summary has one row per container plus header and a totals row', () => {
    const plan = planContainers([item({ quantity: 3 })]);
    const sheet = containerSummarySheet(plan);
    expect(sheet.rows.length).toBe(1 + plan.totalContainers + 1);
    expect(sheet.rows[sheet.rows.length - 1]).toContain('TOTAL');
  });

  it('cost sheet stays INCOMPLETE while rates are missing', () => {
    const plan = planContainers([item({})]);
    const sheet = costSheet(plan, { currency: 'INR', freight: {} });
    expect(sheet.rows.flat()).toContain('INCOMPLETE');
  });

  it('cost sheet reports a numeric total once rates are entered', () => {
    const plan = planContainers([item({})]);
    const freight: Record<string, number> = {};
    for (const t of plan.containerCounts) freight[t.containerId] = 100000;
    const sheet = costSheet(plan, { currency: 'INR', freight });
    expect(sheet.rows.flat()).not.toContain('INCOMPLETE');
    expect(sheet.rows.flat()).toContain(plan.totalContainers * 100000);
  });

  it('workbook includes the cost sheet only when asked', () => {
    const plan = planContainers([item({})]);
    const base = buildWorkbook(plan, {});
    expect(base.SheetNames).toEqual(['Container Plan', 'Container Summary']);

    const withCost = buildWorkbook(plan, {
      includeCost: true, rateCard: { currency: 'INR', freight: {} },
    });
    expect(withCost.SheetNames).toContain('Cost Estimate');
  });
});
