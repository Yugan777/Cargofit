// ─────────────────────────────────────────────────────────────────────────────
// Independent plan checker
// ---------------------------------------------------------------------------
// Deliberately standalone: it reads ONLY a finished PackingPlan (each package's
// reported x / y / z, real L / W / H and weight) and re-derives violations from
// scratch. It shares no code with the packing engine, so it can catch the engine's
// own mistakes. It fails on:
//   • overlap                — two packages' real boxes intersect
//   • overhang into a neighbour — an overhanging package shares its length strip
//                                 with another package, or pokes past the box/door
//   • floating               — a package sits above the floor with nothing under it
//   • stacking               — a package rests on top of another (single-layer rule)
//   • overweight             — the loaded weight exceeds the container payload
// ─────────────────────────────────────────────────────────────────────────────

import type { PackingPlan } from './multiPacker';

export type ViolationKind =
  | 'overlap'
  | 'overhang-neighbour'
  | 'floating'
  | 'stacking'
  | 'overweight';

export interface CheckViolation {
  containerIndex: number;
  containerId: string;
  kind: ViolationKind;
  message: string;
}

export interface CheckResult {
  ok: boolean;
  violations: CheckViolation[];
  counts: Record<ViolationKind, number>;
  checked: { containers: number; packages: number };
}

const TOL = 0.5; // cm / kg tolerance

export function checkPlan(plan: PackingPlan): CheckResult {
  const violations: CheckViolation[] = [];

  plan.containers.forEach((cp, ci) => {
    const base = { containerIndex: ci, containerId: cp.containerId };
    const boxes = cp.packed;
    const Lcm = Math.round(cp.container.internalLength * 100);
    const Wcm = Math.round(cp.container.internalWidth * 100);
    const Hcm = Math.round(cp.container.internalHeight * 100);
    const openDeck = cp.deck === 'flatrack' || cp.deck === 'platform';
    const openTop = cp.deck === 'open-top';
    const allowsHeightOver = openDeck || openTop;

    // ── Per-package checks ────────────────────────────────────────────────────
    for (const b of boxes) {
      // Floating / stacking: this plan is single-layer, so every package must
      // rest on the floor (y === 0).
      if (b.y > TOL) {
        violations.push({
          ...base,
          kind: 'stacking',
          message: `${b.itemName} sits at y = ${b.y.toFixed(1)} cm — it is stacked on / floating above another package.`,
        });
      }

      // A package may never run past the container length.
      if (b.x + b.w > Lcm + TOL) {
        violations.push({
          ...base,
          kind: 'overhang-neighbour',
          message: `${b.itemName} runs ${(b.x + b.w - Lcm).toFixed(1)} cm past the container length (${Lcm} cm).`,
        });
      }

      // Width overhang is only legal on an open deck.
      const overW = b.trueWidth - Wcm;
      if (overW > TOL && !openDeck) {
        violations.push({
          ...base,
          kind: 'overhang-neighbour',
          message: `${b.itemName} overhangs the ${cp.deck} container width by ${overW.toFixed(1)} cm.`,
        });
      }

      // Height overage is only legal on an open top / deck (and where a height exists).
      const overH = b.trueHeight - Hcm;
      if (Hcm > 0 && overH > TOL && !allowsHeightOver) {
        violations.push({
          ...base,
          kind: 'overhang-neighbour',
          message: `${b.itemName} stands ${overH.toFixed(1)} cm above the closed container height.`,
        });
      }
    }

    // ── Pairwise checks ───────────────────────────────────────────────────────
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];

        const overlapX = a.x < b.x + b.w - TOL && b.x < a.x + a.w - TOL;
        const overlapY = a.y < b.y + b.h - TOL && b.y < a.y + a.h - TOL;
        const overlapZ = a.z < b.z + b.d - TOL && b.z < a.z + a.d - TOL;

        if (overlapX && overlapY && overlapZ) {
          violations.push({
            ...base,
            kind: 'overlap',
            message: `${a.itemName} and ${b.itemName} overlap in 3-D.`,
          });
          continue;
        }

        // An overhanging package fills a full-width strip of its own, so nothing
        // else may share its length range.
        const aOver = a.trueWidth > Wcm + TOL;
        const bOver = b.trueWidth > Wcm + TOL;
        if ((aOver || bOver) && overlapX) {
          violations.push({
            ...base,
            kind: 'overhang-neighbour',
            message:
              `An overhanging package (${aOver ? a.itemName : b.itemName}) shares its length strip ` +
              `with ${aOver ? b.itemName : a.itemName}.`,
          });
        }
      }
    }

    // ── Overweight ────────────────────────────────────────────────────────────
    if (cp.loadedWeightKg > cp.container.maxPayload + TOL) {
      violations.push({
        ...base,
        kind: 'overweight',
        message:
          `Loaded ${cp.loadedWeightKg.toFixed(0)} kg exceeds the ${cp.container.maxPayload} kg payload.`,
      });
    }
    const sumWeight = boxes.reduce((s, b) => s + b.weight, 0);
    if (Math.abs(sumWeight - cp.loadedWeightKg) > TOL) {
      violations.push({
        ...base,
        kind: 'overweight',
        message: `Reported load ${cp.loadedWeightKg.toFixed(0)} kg does not match the sum of its packages (${sumWeight.toFixed(0)} kg).`,
      });
    }
  });

  const counts: Record<ViolationKind, number> = {
    overlap: 0, 'overhang-neighbour': 0, floating: 0, stacking: 0, overweight: 0,
  };
  for (const v of violations) counts[v.kind]++;

  return {
    ok: violations.length === 0,
    violations,
    counts,
    checked: {
      containers: plan.containers.length,
      packages: plan.containers.reduce((s, c) => s + c.packed.length, 0),
    },
  };
}
