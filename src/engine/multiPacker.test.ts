import { describe, it, expect } from 'vitest';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import containers from '../data/containers';
import { planContainers, deckKind, unitFitsContainer, isOverWide } from './multiPacker';
import type { PackingPlan } from './multiPacker';
import { checkPlan } from './planChecker';
import type { CargoItem } from './packingAlgorithm';
import { parseSheet, type CellValue } from './importParser';
import {
  LOT_INVOICE_BY_LOT,
  WIDE_FLATRACK_MINIMUM,
} from '../data/teamReference';

let idc = 0;
function item(partial: Partial<CargoItem> & Pick<CargoItem, 'length' | 'width' | 'height' | 'weight'>): CargoItem {
  return {
    id: partial.id ?? `t-${++idc}`,
    name: partial.name ?? 'Item',
    quantity: partial.quantity ?? 1,
    ...partial,
  };
}

function bucketOf(containerId: string): 'FR' | 'OT' | 'HC' | 'GP' | 'OTHER' {
  const c = containers.find((x) => x.id === containerId);
  if (!c) return 'OTHER';
  if (c.category === 'flatrack' || c.category === 'platform') return 'FR';
  if (c.category === 'open-top' || c.category === 'hardtop') return 'OT';
  if (c.type === 'High Cube') return 'HC';
  if (c.category === 'general-purpose') return 'GP';
  return 'OTHER';
}

function loadRealItems(): CargoItem[] {
  const path = fileURLToPath(new URL('../../../Copy of FINAL STUFFING PLAN.xlsx', import.meta.url));
  const wb = XLSX.read(readFileSync(path), { type: 'buffer', cellDates: true });
  const sheetName = wb.SheetNames.find((n) => n.trim().toUpperCase().includes('STUFFING'))!;
  const rows = XLSX.utils.sheet_to_json<CellValue[]>(wb.Sheets[sheetName], {
    header: 1, blankrows: false, defval: null, raw: true,
  });
  const parsed = parseSheet(rows);
  return parsed.items.map((it, i) => ({
    id: `${it.packageNo}-${i + 1}`,
    name: it.description || it.packageNo,
    length: it.length,
    width: it.width,
    height: it.height,
    weight: it.grossWeight,
    quantity: it.quantity,
    lot: it.lot,
    thisSideUp: it.thisSideUp,
    stackable: it.stackable,
    maxWeightOnTop: it.maxWeightOnTop,
    tempControlled: it.tempControlled,
  }));
}

describe('deckKind', () => {
  it('classifies the closed container types', () => {
    for (const id of ['20ft-std', '40ft-std', '40ft-hc', '45ft-hc', '20ft-hardtop', '40ft-hardtop', '40ft-hc-hardtop']) {
      expect(deckKind(containers.find((c) => c.id === id)!)).toBe('closed');
    }
  });

  it('classifies open tops, flatracks and platforms', () => {
    expect(deckKind(containers.find((c) => c.id === '40ft-open-top')!)).toBe('open-top');
    expect(deckKind(containers.find((c) => c.id === '20ft-flatrack')!)).toBe('flatrack');
    expect(deckKind(containers.find((c) => c.id === '40ft-platform')!)).toBe('platform');
  });

  it('never offers the reference-only tank container', () => {
    const tank = containers.find((c) => c.id === '20ft-tank')!;
    expect(unitFitsContainer(item({ length: 100, width: 100, height: 100, weight: 10 }), tank)).toBe(false);
  });
});

describe('rule 2 — cargo wider than 2.35 m both ways never enters a closed box / open top', () => {
  it('flags a two-sides-over-2.35 m package as over-wide', () => {
    expect(isOverWide(item({ length: 250, width: 240, height: 100, weight: 10 }))).toBe(true);
    // one big side only (can be rotated so the big side runs along the length)
    expect(isOverWide(item({ length: 400, width: 200, height: 100, weight: 10 }))).toBe(false);
  });

  it('refuses an over-wide package in every closed & open-top container type', () => {
    const wide = item({ length: 300, width: 260, height: 250, weight: 500 });
    for (const c of containers) {
      if (c.referenceOnly) continue;
      if (deckKind(c) === 'closed' || deckKind(c) === 'open-top') {
        expect(unitFitsContainer(wide, c)).toBe(false);
      }
    }
  });

  it('places an over-wide package on a flatrack (open deck)', () => {
    const wide = item({ length: 300, width: 260, height: 250, weight: 500, name: 'Wide load' });
    const plan = planContainers([wide], { containerIds: ['40ft-hc-flatrack'] });
    expect(plan.totalPlacedUnits).toBe(1);
    expect(plan.containers[0].deck).toBe('flatrack');
    expect(checkPlan(plan).ok).toBe(true);
  });
});

describe('rule 3 — platforms off unless enabled, no crosswise, nothing stacked', () => {
  it('never uses a platform by default', () => {
    const plan = planContainers([item({ length: 300, width: 250, height: 250, weight: 400 })]);
    expect(plan.containers.every((c) => c.deck !== 'platform')).toBe(true);
  });

  it('uses a platform when explicitly enabled and the cargo needs one', () => {
    // A package too long for a 40 ft flatrack deck but fitting a 40 ft platform.
    const long = item({ length: 1180, width: 250, height: 200, weight: 3000, name: 'Long load' });
    const withPlat = planContainers([long], { allowPlatforms: true, containerIds: ['40ft-platform'] });
    expect(withPlat.totalPlacedUnits).toBe(1);
    expect(withPlat.containers[0].deck).toBe('platform');
  });

  it('lays the longest side along the container length (never crosswise)', () => {
    const long = item({ length: 500, width: 100, height: 80, weight: 200, quantity: 2 });
    const plan = planContainers([long], { containerIds: ['40ft-std'] });
    for (const b of plan.containers[0].packed) {
      // The placed length extent must equal the item's longest side.
      expect(b.w).toBe(500);
    }
  });

  it('keeps everything on one layer (no stacking)', () => {
    const plan = planContainers([
      item({ length: 200, width: 150, height: 100, weight: 300, quantity: 6 }),
    ]);
    for (const c of plan.containers) for (const b of c.packed) expect(b.y).toBe(0);
    expect(checkPlan(plan).ok).toBe(true);
  });
});

describe('closed containers are preferred', () => {
  it('places a normal package in a closed container, not a special one', () => {
    const plan = planContainers([item({ length: 100, width: 100, height: 100, weight: 400, quantity: 3 })]);
    expect(plan.containers.length).toBeGreaterThan(0);
    expect(plan.containers.every((c) => c.deck === 'closed')).toBe(true);
    expect(plan.totalPlacedUnits).toBe(3);
  });
});

describe('flatrack: place and flag, never reject, never clamp', () => {
  it('places over-width cargo on a flatrack, flags it, keeps the real width', () => {
    const wide = item({ length: 300, width: 260, height: 250, weight: 500, name: 'Wide load' });
    const plan = planContainers([wide], { containerIds: ['20ft-flatrack'] });
    expect(plan.totalPlacedUnits).toBe(1);
    expect(plan.unplaced).toHaveLength(0);
    const cp = plan.containers[0];
    expect(cp.flags.some((f) => f.kind === 'over-width' && f.severity === 'approval')).toBe(true);
    // Real width (260 cm) is preserved — not clamped to the 219.4 cm deck.
    expect(cp.packed[0].trueWidth).toBe(260);
  });

  it('places over-height cargo on a flatrack, flags it and reports the cm over', () => {
    // Longest side (400 cm) runs along the deck; the 250 cm side stands vertically.
    const tall = item({ length: 400, width: 300, height: 250, weight: 200, name: 'Tall load' });
    const plan = planContainers([tall], { containerIds: ['20ft-flatrack'] });
    expect(plan.totalPlacedUnits).toBe(1);
    const flag = plan.containers[0].flags.find((f) => f.kind === 'over-height');
    expect(flag).toBeTruthy();
    // 250 cm cargo vs 2.219 m (221.9 cm) flatrack height ≈ 28 cm over.
    expect(flag!.message).toMatch(/cm/);
    expect(plan.containers[0].packed[0].trueHeight).toBe(250);
  });

  it('does not cap height on a platform and flags the open deck', () => {
    const tall = item({ length: 300, width: 200, height: 400, weight: 800, name: 'Tall platform load' });
    const plan = planContainers([tall], { allowPlatforms: true, containerIds: ['20ft-platform'] });
    expect(plan.totalPlacedUnits).toBe(1);
    const cp = plan.containers[0];
    expect(cp.deck).toBe('platform');
    expect(cp.flags.some((f) => f.kind === 'oversize')).toBe(true);
    // Placed with the real dimensions (no clamping) — a permutation of 300/200/400.
    const b = cp.packed[0];
    expect([b.trueLength, b.trueWidth, b.trueHeight].sort((x, y) => x - y)).toEqual([200, 300, 400]);
    expect(checkPlan(plan).ok).toBe(true);
  });
});

describe('packing rules', () => {
  it('never exceeds a container payload', () => {
    const heavy = item({ length: 100, width: 100, height: 100, weight: 15000, quantity: 3 });
    const plan = planContainers([heavy]);
    expect(plan.totalPlacedUnits).toBe(3);
    for (const cp of plan.containers) {
      expect(cp.loadedWeightKg).toBeLessThanOrEqual(cp.container.maxPayload + 0.001);
      expect(cp.payloadPercent).toBeLessThanOrEqual(100);
    }
    expect(checkPlan(plan).ok).toBe(true);
  });

  it('keeps lots in separate containers by default', () => {
    const plan = planContainers([
      item({ length: 100, width: 100, height: 100, weight: 100, lot: 'LOT A' }),
      item({ length: 100, width: 100, height: 100, weight: 100, lot: 'LOT B' }),
    ]);
    expect(plan.mixLots).toBe(false);
    const lots = new Set(plan.containers.map((c) => c.lot));
    expect(lots.has('LOT A')).toBe(true);
    expect(lots.has('LOT B')).toBe(true);
    expect(plan.containers).toHaveLength(2);
  });

  it('mixes lots into one container when asked', () => {
    const items = [
      item({ length: 100, width: 100, height: 100, weight: 100, lot: 'LOT A' }),
      item({ length: 100, width: 100, height: 100, weight: 100, lot: 'LOT B' }),
    ];
    const plan = planContainers(items, { separateLots: false });
    expect(plan.mixLots).toBe(true);
    expect(plan.containers).toHaveLength(1);
    expect(plan.containers[0].packed).toHaveLength(2);
  });

  it('sends temperature-controlled cargo to reefers only', () => {
    const plan = planContainers([
      item({ length: 100, width: 100, height: 100, weight: 200, tempControlled: true }),
    ]);
    expect(plan.containers.length).toBeGreaterThan(0);
    expect(plan.containers.every((c) => c.container.reefer)).toBe(true);
  });
});

// ─── Independent checker ─────────────────────────────────────────────────────

describe('independent checker catches broken plans', () => {
  const base = planContainers([item({ length: 200, width: 100, height: 100, weight: 500, quantity: 2 })], { containerIds: ['40ft-std'] });

  it('passes a clean plan', () => {
    expect(checkPlan(base).ok).toBe(true);
  });

  it('fails on overlap', () => {
    const broken: PackingPlan = structuredClone(base);
    broken.containers[0].packed[1].x = broken.containers[0].packed[0].x;
    broken.containers[0].packed[1].z = broken.containers[0].packed[0].z;
    const r = checkPlan(broken);
    expect(r.ok).toBe(false);
    expect(r.counts.overlap).toBeGreaterThan(0);
  });

  it('fails on stacking / floating', () => {
    const broken: PackingPlan = structuredClone(base);
    broken.containers[0].packed[0].y = 120;
    const r = checkPlan(broken);
    expect(r.ok).toBe(false);
    expect(r.counts.stacking).toBeGreaterThan(0);
  });

  it('fails on overweight', () => {
    const broken: PackingPlan = structuredClone(base);
    broken.containers[0].loadedWeightKg = broken.containers[0].container.maxPayload + 5000;
    const r = checkPlan(broken);
    expect(r.ok).toBe(false);
    expect(r.counts.overweight).toBeGreaterThan(0);
  });
});

// ─── Real packing list: all 121 packages ─────────────────────────────────────

describe('integration: 121-package stuffing plan', () => {
  const path = fileURLToPath(new URL('../../../Copy of FINAL STUFFING PLAN.xlsx', import.meta.url));
  const reportPath = fileURLToPath(new URL('../../../plan-report.csv', import.meta.url));

  it.skipIf(!existsSync(path))('places every package, satisfies the wide-flatrack minimums and passes the checker', () => {
    const items = loadRealItems();
    const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
    const totalWeight = items.reduce((s, i) => s + i.weight * i.quantity, 0);
    const wideCount = items.reduce((s, i) => s + (isOverWide(i) ? i.quantity : 0), 0);

    const plan = planContainers(items);
    const check = checkPlan(plan);

    // Ground truth from the customer's sheet.
    expect(totalUnits).toBe(121);
    expect(Math.round(totalWeight)).toBe(549604);
    expect(wideCount).toBe(31);

    // Independent checker must be clean.
    expect(check.ok, JSON.stringify(check.violations.slice(0, 5))).toBe(true);

    // Everything placed or explained.
    expect(plan.totalPlacedUnits + plan.unplaced.length).toBe(plan.totalUnits);
    expect(plan.unplaced).toHaveLength(0);

    // Accounting: no over-wide package inside a closed box / open top.
    for (const cp of plan.containers) {
      if (cp.deck === 'closed' || cp.deck === 'open-top') {
        for (const b of cp.packed) {
          const d = [b.trueLength, b.trueWidth, b.trueHeight].sort((x, y) => y - x);
          expect(d[1]).toBeLessThanOrEqual(235);
        }
      }
    }

    // Rule 4: per-lot 40 ft flatrack count must reach the wide-package minimum.
    const flatracksByLot = new Map<string, number>();
    for (const cp of plan.containers) {
      if (cp.containerId === '40ft-hc-flatrack') {
        flatracksByLot.set(cp.lot, (flatracksByLot.get(cp.lot) ?? 0) + 1);
      }
    }
    for (const [lot, min] of Object.entries(WIDE_FLATRACK_MINIMUM)) {
      expect(flatracksByLot.get(lot) ?? 0, `lot ${lot} needs ≥ ${min} 40 ft flatracks`).toBeGreaterThanOrEqual(min);
    }

    // ── Report: every container, every package (x, y, z, real L/W/H, kg) ──────
    const lines: string[] = ['container_index,container,lot,packages,weight_kg,item,x_cm,y_cm,z_cm,L_cm,width_cm,H_cm,weight_kg,overWidth,overHeight'];
    plan.containers.forEach((cp, ci) => {
      for (const b of cp.packed) {
        lines.push([
          ci + 1, cp.containerName, cp.lot, cp.packed.length, cp.loadedWeightKg.toFixed(0),
          `"${b.itemName}"`, b.x.toFixed(0), b.y.toFixed(0), b.z.toFixed(0),
          b.trueLength.toFixed(0), b.trueWidth.toFixed(0), b.trueHeight.toFixed(0), b.weight.toFixed(0),
          b.overWidth ? 'Y' : '', b.overHeight ? 'Y' : '',
        ].join(','));
      }
    });
    writeFileSync(reportPath, lines.join('\n'), 'utf8');

    // ── Report: per-lot comparison against LOT - INVOICE ──────────────────────
    const perLot = new Map<string, Record<string, number>>();
    for (const cp of plan.containers) {
      if (!perLot.has(cp.lot)) perLot.set(cp.lot, { FR: 0, OT: 0, HC: 0, GP: 0, OTHER: 0 });
      perLot.get(cp.lot)![bucketOf(cp.containerId)]++;
    }
    const comparison = Array.from(perLot.entries()).map(([lot, counts]) => {
      const team = LOT_INVOICE_BY_LOT.find((r) => r.lot === lot);
      return {
        lot,
        plan: counts,
        team: team ? { fr: team.fr, ot: team.ot, hc: team.hc } : null,
        total: Object.values(counts).reduce((s, n) => s + n, 0),
      };
    });

    const summary = {
      items: items.length,
      units: totalUnits,
      weightKg: totalWeight,
      widePackages: wideCount,
      containers: plan.totalContainers,
      counts: plan.containerCounts.map((c) => `${c.name} × ${c.count}`),
      flatracksByLot: Object.fromEntries(flatracksByLot),
      checker: { ok: check.ok, ...check.counts },
      comparison,
    };
    console.log('[121-package plan]\n' + JSON.stringify(summary, null, 2));
  });
});
