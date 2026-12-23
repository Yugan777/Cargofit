// ─────────────────────────────────────────────────────────────────────────────
// Multi-container packing planner
// ---------------------------------------------------------------------------
// Turns a list of cargo items into a full booking plan:
//   • as many containers as needed until every package is placed or explained
//   • payload, door / roof and floor-load checks
//   • closed containers are preferred; open tops / flatracks / platforms are
//     only used when a package cannot fit a closed container
//   • a package WIDER THAN 2.35 m BOTH WAYS can never enter a closed box or an
//     open top — it goes on an open deck (flatrack), placed and flagged
//   • over-width / over-height deck cargo is PLACED and FLAGGED (never clamped)
//   • lots are kept in separate containers by default (mixLots to override)
//   • platforms are OFF unless explicitly enabled
// ---------------------------------------------------------------------------

import containers from '../data/containers';
import type { ContainerSpec } from '../data/containers';
import {
  packUnits, getRotations, itemPassesDoor, isOverWide, WIDE_LIMIT_CM,
} from './packingAlgorithm';
import type { CargoItem, PackUnit, PackedBox } from './packingAlgorithm';

export type DeckKind = 'closed' | 'open-top' | 'flatrack' | 'platform';

export { isOverWide, WIDE_LIMIT_CM };

export interface PlanFlag {
  kind: 'over-width' | 'over-height' | 'door' | 'floor-load' | 'off-centre' | 'oversize';
  severity: 'info' | 'warning' | 'approval';
  message: string;
  itemIds?: string[];
}

export interface ContainerPlan {
  containerId: string;
  containerName: string;
  container: ContainerSpec;
  deck: DeckKind;
  lot: string;
  packed: PackedBox[];
  usedVolumeCm3: number;
  capacityVolumeCm3: number;
  usagePercent: number;
  loadedWeightKg: number;
  remainingPayloadKg: number;
  payloadPercent: number;
  usedLengthCm: number;
  remainingLengthCm: number;
  cogCm: { x: number; y: number; z: number };
  flags: PlanFlag[];
}

export interface UnplacedUnit {
  item: CargoItem;
  lot: string;
  reason: string;
}

export interface PackingPlan {
  containers: ContainerPlan[];
  unplaced: UnplacedUnit[];
  mixLots: boolean;
  totalContainers: number;
  containerCounts: { containerId: string; name: string; count: number }[];
  totalPlacedUnits: number;
  totalUnits: number;
  totalLoadedWeightKg: number;
}

export interface PlanOptions {
  /** Keep each lot in its own containers (default true). */
  separateLots?: boolean;
  /** Restrict planning to these container ids (e.g. lock to a selected container). */
  containerIds?: string[];
  /** Use platform containers. OFF by default — only enabled on request. */
  allowPlatforms?: boolean;
}

// ─── Container behaviour helpers ─────────────────────────────────────────────

export function deckKind(c: ContainerSpec): DeckKind {
  switch (c.category) {
    case 'flatrack': return 'flatrack';
    case 'platform': return 'platform';
    case 'open-top': return 'open-top';
    default: return 'closed';
  }
}

interface Envelope {
  lengthCm: number;
  widthCm: number;
  heightCm: number;      // Infinity when the deck has no practical height limit
  allowOverhang: boolean;
  allowOverHeight: boolean;
  /** Closed box / open top: two-sides-over-2.35 m packages are refused. */
  rejectOverWide: boolean;
}

function envelopeOf(c: ContainerSpec): Envelope {
  const L = Math.round(c.internalLength * 100);
  const W = Math.round(c.internalWidth * 100);
  const H = Math.round(c.internalHeight * 100);
  switch (deckKind(c)) {
    case 'closed':
      return { lengthCm: L, widthCm: W, heightCm: H, allowOverhang: false, allowOverHeight: false, rejectOverWide: true };
    case 'open-top':
      // Walls limit length & width; the roof is open so cargo may stand above the wall height.
      return { lengthCm: L, widthCm: W, heightCm: H, allowOverhang: false, allowOverHeight: true, rejectOverWide: true };
    case 'flatrack':
      // Open deck: single layer — cargo may overhang the width and rise above the nominal height.
      return { lengthCm: L, widthCm: W, heightCm: Infinity, allowOverhang: true, allowOverHeight: true, rejectOverWide: false };
    case 'platform':
      return { lengthCm: L, widthCm: W, heightCm: Infinity, allowOverhang: true, allowOverHeight: true, rejectOverWide: false };
  }
}

/**
 * Can this package physically be loaded into the container (ignoring payload)?
 * Door clearance is required only for containers without a roof opening.
 */
export function unitFitsContainer(item: CargoItem, c: ContainerSpec): boolean {
  if (c.referenceOnly) return false;
  const env = envelopeOf(c);
  if (env.rejectOverWide && isOverWide(item)) return false;

  const needsDoor = c.hasDoor && !c.roofOpeningLength;
  const doorW = needsDoor ? Math.round(c.doorWidth * 100) : Infinity;
  const doorH = needsDoor ? Math.round(c.doorHeight * 100) : Infinity;
  if (needsDoor && !itemPassesDoor(item, doorW, doorH)) return false;

  for (const [rw, rh, rd] of getRotations(item.length, item.height, item.width)) {
    if (item.thisSideUp && rh !== item.height) continue;
    if (rw > env.lengthCm + 0.001) continue;
    if (rd > env.widthCm + 0.001 && !env.allowOverhang) continue;
    if (rh > env.heightCm + 0.001 && !env.allowOverHeight) continue;
    return true;
  }
  return false;
}

function unitVolume(u: PackUnit): number {
  return u.item.length * u.item.width * u.item.height;
}

function byVolumeDesc(a: PackUnit, b: PackUnit): number {
  const d = unitVolume(b) - unitVolume(a);
  return d !== 0 ? d : b.item.weight - a.item.weight;
}

function simulate(units: PackUnit[], c: ContainerSpec) {
  const env = envelopeOf(c);
  return {
    env,
    outcome: packUnits(units, env.lengthCm, env.widthCm, env.heightCm, {
      allowOverhang: env.allowOverhang,
      allowOverHeight: env.allowOverHeight,
      rejectOverWide: env.rejectOverWide,
      maxWeightKg: c.maxPayload,
    }),
  };
}

interface Fit {
  container: ContainerSpec;
  env: Envelope;
  outcome: ReturnType<typeof packUnits>;
}

/**
 * Pick the candidate that places the most packages, then the heaviest load, then the
 * largest container (fewer containers overall). Larger-container ties push the plan
 * towards 40 ft units instead of splitting across many 20 ft ones.
 */
function bestFit(units: PackUnit[], candidates: ContainerSpec[]): Fit | null {
  let best: Fit | null = null;
  for (const c of candidates) {
    const { env, outcome } = simulate(units, c);
    if (outcome.packed.length === 0) continue;
    if (!best) { best = { container: c, env, outcome }; continue; }
    const a = outcome.packed.length;
    const b = best.outcome.packed.length;
    if (a > b) { best = { container: c, env, outcome }; continue; }
    if (a === b) {
      if (outcome.loadedWeightKg > best.outcome.loadedWeightKg + 0.001) {
        best = { container: c, env, outcome };
      } else if (Math.abs(outcome.loadedWeightKg - best.outcome.loadedWeightKg) <= 0.001 &&
                 c.internalLength > best.container.internalLength) {
        best = { container: c, env, outcome };
      }
    }
  }
  return best;
}

// ─── Per-container plan construction ─────────────────────────────────────────

function buildContainerPlan(fit: Fit, lot: string): ContainerPlan {
  const c = fit.container;
  const { outcome } = fit;
  const packed = outcome.packed;

  const Lcm = Math.round(c.internalLength * 100);
  const Wcm = Math.round(c.internalWidth * 100);

  const usedLengthCm = packed.reduce((m, b) => Math.max(m, b.x + b.w), 0);
  const remainingLengthCm = Math.max(0, Lcm - usedLengthCm);

  const capacityVolumeCm3 = Math.round(c.internalLength * c.internalWidth * c.internalHeight * 1_000_000);
  const usagePercent = capacityVolumeCm3 > 0 ? Math.min(100, (outcome.usedVolume / capacityVolumeCm3) * 100) : 0;

  const loadedWeightKg = outcome.loadedWeightKg;
  const remainingPayloadKg = Math.max(0, c.maxPayload - loadedWeightKg);
  const payloadPercent = c.maxPayload > 0 ? Math.min(100, (loadedWeightKg / c.maxPayload) * 100) : 0;

  // Centre of gravity (weight-weighted, using the REAL extents).
  let cogCm = { x: 0, y: 0, z: 0 };
  if (loadedWeightKg > 0) {
    let mx = 0, my = 0, mz = 0;
    for (const b of packed) {
      mx += b.weight * (b.x + b.w / 2);
      my += b.weight * (b.y + b.h / 2);
      mz += b.weight * (b.z + b.d / 2);
    }
    cogCm = { x: mx / loadedWeightKg, y: my / loadedWeightKg, z: mz / loadedWeightKg };
  }

  const flags: PlanFlag[] = [];
  const nominalHeightCm = Math.round(c.internalHeight * 100);

  // Over-width (the package's real width extends past the deck width).
  const overWidth = packed.filter((b) => b.overWidth || b.trueWidth > Wcm + 1);
  if (overWidth.length > 0) {
    const maxOver = Math.max(...overWidth.map((b) => Math.round(b.trueWidth - Wcm)));
    flags.push({
      kind: 'over-width',
      severity: 'approval',
      message:
        `${overWidth.length} package(s) overhang the container width (up to ${maxOver} cm beyond the ` +
        `${Wcm} cm deck). Place as planned, but carrier approval is required.`,
      itemIds: Array.from(new Set(overWidth.map((b) => b.itemId))),
    });
  }

  // Over-height (open top / flatrack / platform — every package on a platform).
  const overHeight = packed.filter((b) => b.trueHeight > nominalHeightCm + 1);
  if (overHeight.length > 0 && deckKind(c) !== 'platform') {
    const maxOver = Math.max(...overHeight.map((b) => Math.round(b.trueHeight - nominalHeightCm)));
    flags.push({
      kind: 'over-height',
      severity: 'approval',
      message:
        `${overHeight.length} package(s) stand above the nominal inside height by up to ${maxOver} cm ` +
        `(nominal ${nominalHeightCm} cm). Place as planned, but carrier approval is required.`,
      itemIds: Array.from(new Set(overHeight.map((b) => b.itemId))),
    });
  }
  if (deckKind(c) === 'platform') {
    const tallest = packed.reduce((m, b) => Math.max(m, b.trueHeight), 0);
    flags.push({
      kind: 'oversize',
      severity: 'approval',
      message:
        `Open platform — every package is exposed. Tallest package above the deck is ${tallest} cm; ` +
        `verify height and lashing of each package with the carrier.`,
    });
  }

  // Floor load per running metre.
  if (c.floorLoadPerMetreKg > 0 && c.internalLength > 0) {
    const perMetre = loadedWeightKg / c.internalLength;
    if (perMetre > c.floorLoadPerMetreKg + 1) {
      flags.push({
        kind: 'floor-load',
        severity: 'warning',
        message:
          `Floor load ${Math.round(perMetre)} kg/m exceeds the ${c.floorLoadPerMetreKg} kg/m limit for this container.`,
      });
    }
  }

  // Off-centre weight.
  if (loadedWeightKg > 0 && packed.length > 0) {
    const dx = Math.abs(cogCm.x - Lcm / 2);
    const dz = Math.abs(cogCm.z - Wcm / 2);
    if (dx > 0.1 * Lcm) {
      flags.push({
        kind: 'off-centre',
        severity: 'warning',
        message: `Longitudinal centre of gravity is ${Math.round(dx)} cm from the centre of the container.`,
      });
    }
    if (dz > 0.05 * Wcm) {
      flags.push({
        kind: 'off-centre',
        severity: 'warning',
        message: `Transverse centre of gravity is ${Math.round(dz)} cm off the centreline.`,
      });
    }
  }

  return {
    containerId: c.id,
    containerName: c.name,
    container: c,
    deck: deckKind(c),
    lot,
    packed,
    usedVolumeCm3: outcome.usedVolume,
    capacityVolumeCm3,
    usagePercent,
    loadedWeightKg,
    remainingPayloadKg,
    payloadPercent,
    usedLengthCm,
    remainingLengthCm,
    cogCm,
    flags,
  };
}

// ─── Group planning ──────────────────────────────────────────────────────────

function groupByLot(units: PackUnit[], mixed: boolean): { lot: string; units: PackUnit[] }[] {
  if (mixed) return units.length ? [{ lot: 'ALL LOTS (mixed)', units }] : [];
  const map = new Map<string, PackUnit[]>();
  for (const u of units) {
    const lot = u.item.lot || 'UNGROUPED';
    if (!map.has(lot)) map.set(lot, []);
    map.get(lot)!.push(u);
  }
  return [...map.entries()].map(([lot, us]) => ({ lot, units: us }));
}

function unplaceReason(item: CargoItem, candidates: ContainerSpec[]): string {
  const physically = candidates.some((c) => unitFitsContainer(item, c));
  const withinPayload = candidates.some((c) => unitFitsContainer(item, c) && item.weight <= c.maxPayload);
  if (!physically) {
    return `Too large for any available container type (${item.length} × ${item.width} × ${item.height} cm) — needs special equipment.`;
  }
  if (!withinPayload) {
    return `Package weight ${item.weight} kg exceeds the payload of every suitable container type.`;
  }
  return 'No remaining space in the planned containers.';
}

function packGroup(
  units: PackUnit[],
  lot: string,
  closedCandidates: ContainerSpec[],
  specialCandidates: ContainerSpec[],
): { plans: ContainerPlan[]; unplaced: UnplacedUnit[] } {
  const plans: ContainerPlan[] = [];
  const unplaced: UnplacedUnit[] = [];
  const allCandidates = [...closedCandidates, ...specialCandidates];

  let remaining = [...units];
  let guard = 0;

  while (remaining.length > 0 && guard++ < 5000) {
    remaining.sort(byVolumeDesc);
    const first = remaining[0].item;

    // Closed containers are preferred and exhausted first: every package that can
    // fit a closed container must go into one before any open top / flatrack /
    // platform is used. Only when no closed container can take any remaining
    // package do we fall back to the special (open) container types.
    const fit = bestFit(remaining, closedCandidates) ?? bestFit(remaining, specialCandidates);

    if (!fit) {
      unplaced.push({ item: first, lot, reason: unplaceReason(first, allCandidates) });
      remaining = remaining.slice(1);
      continue;
    }

    plans.push(buildContainerPlan(fit, lot));
    remaining = fit.outcome.unplaced;
  }

  for (const u of remaining) {
    unplaced.push({ item: u.item, lot, reason: unplaceReason(u.item, allCandidates) });
  }
  return { plans, unplaced };
}

// ─── Public entry point ──────────────────────────────────────────────────────

export function planContainers(items: CargoItem[], options: PlanOptions = {}): PackingPlan {
  const separateLots = options.separateLots ?? true;
  const mixed = !separateLots;
  const allowPlatforms = options.allowPlatforms ?? false;

  const units: PackUnit[] = [];
  for (const item of items) {
    for (let q = 0; q < item.quantity; q++) units.push({ item, unitIndex: q });
  }

  let candidates = containers.filter((c) => !c.referenceOnly);
  // Platforms are only offered when explicitly enabled.
  if (!allowPlatforms) candidates = candidates.filter((c) => c.category !== 'platform');
  if (options.containerIds && options.containerIds.length > 0) {
    const allowed = new Set(options.containerIds);
    candidates = candidates.filter((c) => allowed.has(c.id));
  }

  const normal = units.filter((u) => !u.item.tempControlled);
  const cold = units.filter((u) => u.item.tempControlled);

  const normalClosed = candidates.filter((c) => !c.reefer && deckKind(c) === 'closed');
  const normalSpecial = candidates.filter((c) => !c.reefer && deckKind(c) !== 'closed');
  const coldReefers = candidates.filter((c) => c.reefer);

  const plans: ContainerPlan[] = [];
  const unplaced: UnplacedUnit[] = [];

  for (const g of groupByLot(normal, mixed)) {
    const r = packGroup(g.units, g.lot, normalClosed, normalSpecial);
    plans.push(...r.plans);
    unplaced.push(...r.unplaced);
  }
  for (const g of groupByLot(cold, mixed)) {
    const r = packGroup(g.units, g.lot, coldReefers, []);
    plans.push(...r.plans);
    unplaced.push(...r.unplaced);
  }

  // Tally container usage by type.
  const countMap = new Map<string, { name: string; count: number }>();
  for (const p of plans) {
    const entry = countMap.get(p.containerId);
    if (entry) entry.count++;
    else countMap.set(p.containerId, { name: p.containerName, count: 1 });
  }
  const containerCounts = [...countMap.entries()]
    .map(([containerId, v]) => ({ containerId, name: v.name, count: v.count }))
    .sort((a, b) => b.count - a.count);

  return {
    containers: plans,
    unplaced,
    mixLots: mixed,
    totalContainers: plans.length,
    containerCounts,
    totalPlacedUnits: plans.reduce((s, p) => s + p.packed.length, 0),
    totalUnits: units.length,
    totalLoadedWeightKg: plans.reduce((s, p) => s + p.loadedWeightKg, 0),
  };
}
