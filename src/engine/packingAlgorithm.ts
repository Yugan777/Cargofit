// ─────────────────────────────────────────────────────────────────────────────
// Packing engine — single-layer floor packing with REAL dimensions.
//   • No clamping: every package keeps its true L/W/H for collision, support,
//     the 3D view and the centre of gravity — including any overhang on a deck.
//   • Longest side always runs along the container length (no crosswise pieces).
//   • Single layer: packages are NOT stacked (a package must be marked stackable
//     to ever be stacked, which the current rules keep off).
// ─────────────────────────────────────────────────────────────────────────────

export interface CargoItem {
  id: string;
  name: string;
  length: number;  // cm
  width: number;   // cm
  height: number;  // cm
  weight: number;  // kg
  quantity: number;
  color?: string;
  /** Lot / batch label. Items in different lots go in separate containers by default. */
  lot?: string;
  /** "This side up": the item's height must stay vertical. */
  thisSideUp?: boolean;
  /** May other cargo be stacked on top of this item? (Default: false.) */
  stackable?: boolean;
  /** Maximum weight (kg) allowed on top of this item. */
  maxWeightOnTop?: number;
  /** Temperature-controlled cargo — only reefers may carry it. */
  tempControlled?: boolean;
}

export interface PackedBox {
  itemId: string;
  itemName: string;
  lot?: string;
  x: number; y: number; z: number;  // cm — x along length, y vertical, z across width
  w: number; h: number; d: number;  // REAL placed extents in cm (length/height/width)
  color: string;
  rotation: string;
  weight: number;                   // kg
  /** The real width extends past the deck width (open deck, e.g. flatrack). */
  overWidth?: boolean;
  /** The real height rises above the nominal container height (open deck / open top). */
  overHeight?: boolean;
  /** Real (un-clamped) dimensions of the placed item, cm. */
  trueLength: number;
  trueWidth: number;
  trueHeight: number;
}

export interface PackingResult {
  packed: PackedBox[];
  unpacked: { item: CargoItem; reason: string }[];
  usedVolume: number;       // cm³
  totalVolume: number;      // cm³
  usagePercent: number;
  remainingVolumeCm3: number;
  totalWeightKg: number;
  itemsFitted: number;
  itemsTotal: number;
  containerName: string;
}

export interface DoorValidation {
  canFitThroughDoor: boolean;
  problematicItems: { name: string; minW: number; minH: number; doorW: number; doorH: number }[];
}

export interface RecommendationResult {
  containerId: string;
  containerName: string;
  usagePercent: number;
  fitsAll: boolean;
  itemsFitted: number;
  itemsTotal: number;
}

// ─── Low-level container lay-out primitives ──────────────────────────────────

/** One item type expanded for a single physical package. */
export interface PackUnit {
  item: CargoItem;
  /** 0-based index of this package among its item's quantity. */
  unitIndex: number;
}

export interface EnvelopeOptions {
  /** Open deck: the package's real width may overhang the deck (kept + flagged, never rejected). */
  allowOverhang?: boolean;
  /** Open deck / open top: the package's real height may rise above the nominal height (no cap). */
  allowOverHeight?: boolean;
  /**
   * Closed box / open top: a package with TWO dimensions over `WIDE_LIMIT_CM`
   * (2.35 m) cannot enter — it is left for an open deck. Default false.
   */
  rejectOverWide?: boolean;
  /** Maximum total loaded weight, kg. Default Infinity. */
  maxWeightKg?: number;
}

export interface PackOutcome {
  packed: PackedBox[];
  unplaced: PackUnit[];
  usedVolume: number;      // cm³ (real cargo volume)
  loadedWeightKg: number;
}

/** A floor orientation: w = extent along the length axis, d = across the width, h = vertical. */
export interface Orientation {
  w: number;
  d: number;
  h: number;
  label: string;
}

const BOX_COLORS = [
  '#00d4ff', '#00ff88', '#a855f7', '#ffb800', '#ff6644',
  '#38bdf8', '#4ade80', '#c084fc', '#fbbf24', '#f87171',
  '#22d3ee', '#86efac', '#d8b4fe', '#fde68a', '#fca5a5',
];

const TOL = 0.5; // cm

/**
 * Widest inside width of any closed / open-top container (2.35 m). A package with
 * two dimensions greater than this cannot pass through a closed box opening, so it
 * must go on an open deck (flatrack / platform). See `isOverWide`.
 */
export const WIDE_LIMIT_CM = 235;

/**
 * True when at least two of the item's three dimensions exceed `limitCm` — i.e. the
 * package is "wider than 2.35 m both ways" and can only travel on an open deck.
 */
export function isOverWide(item: CargoItem, limitCm = WIDE_LIMIT_CM): boolean {
  const d = [item.length, item.width, item.height].sort((a, b) => b - a);
  return d[1] > limitCm;
}


/** Generate all 6 rotations of a box, as [lengthAxis, vertical, widthAxis, label]. */
export function getRotations(w: number, h: number, d: number): [number, number, number, string][] {
  return [
    [w, h, d, 'WxHxD'],
    [w, d, h, 'WxDxH'],
    [h, w, d, 'HxWxD'],
    [h, d, w, 'HxDxW'],
    [d, w, h, 'DxWxH'],
    [d, h, w, 'DxHxW'],
  ];
}

/**
 * Allowed floor orientations for a package.
 * Rule: the item's LONGEST side runs along the container length, so long pieces
 * are never laid crosswise. The remaining two sides may swap between width and
 * height. A "this side up" item keeps its height vertical instead.
 */
export function floorOrientations(item: CargoItem): Orientation[] {
  if (item.thisSideUp) {
    const horiz = [
      { dim: item.length, name: 'L' },
      { dim: item.width, name: 'W' },
    ].sort((a, b) => b.dim - a.dim);
    return [{ w: horiz[0].dim, d: horiz[1].dim, h: item.height, label: `${horiz[0].name}×${horiz[1].name}×H` }];
  }
  const sorted = [
    { dim: item.length, name: 'L' },
    { dim: item.width, name: 'W' },
    { dim: item.height, name: 'H' },
  ].sort((a, b) => b.dim - a.dim);
  const [long, mid, short] = sorted;
  // Wide cargo (two sides over 2.35 m): always lay the second-longest side across the
  // deck so the package fills a full-width strip of its own. It is never laid on its
  // short side, so it can never share a strip side-by-side with another package.
  if (mid.dim > WIDE_LIMIT_CM) {
    return [{ w: long.dim, d: mid.dim, h: short.dim, label: `${long.name}×${mid.name}×${short.name}` }];
  }
  return [
    { w: long.dim, d: mid.dim, h: short.dim, label: `${long.name}×${mid.name}×${short.name}` },
    { w: long.dim, d: short.dim, h: mid.dim, label: `${long.name}×${short.name}×${mid.name}` },
  ];
}

function byVolumeDesc(a: PackUnit, b: PackUnit): number {
  const vA = a.item.length * a.item.width * a.item.height;
  const vB = b.item.length * b.item.width * b.item.height;
  if (vB !== vA) return vB - vA;
  return b.item.weight - a.item.weight;
}

function makeBox(
  unit: PackUnit, x: number, z: number, o: Orientation,
  overWidth: boolean, overHeight: boolean, color: string,
): PackedBox {
  const item = unit.item;
  return {
    itemId: item.id,
    itemName: item.name,
    lot: item.lot,
    x, y: 0, z,
    w: o.w, h: o.h, d: o.d,
    color,
    rotation: o.label,
    weight: item.weight,
    overWidth: overWidth || undefined,
    overHeight: overHeight || undefined,
    trueLength: o.w,
    trueWidth: o.d,
    trueHeight: o.h,
  };
}

/**
 * Pack units into a container envelope expressed in centimetres.
 * lengthCm is a hard cap for every container. With `allowOverhang` / `allowOverHeight`
 * the package keeps its REAL size and is simply flagged — it is never clamped or rejected.
 */
export function packUnits(
  units: PackUnit[],
  lengthCm: number,
  widthCm: number,
  heightCm: number,
  options: EnvelopeOptions = {},
): PackOutcome {
  const {
    allowOverhang = false,
    allowOverHeight = false,
    rejectOverWide = false,
    maxWeightKg = Infinity,
  } = options;

  const colorMap: Record<string, string> = {};
  units.forEach((u, i) => {
    if (!(u.item.id in colorMap)) colorMap[u.item.id] = u.item.color || BOX_COLORS[i % BOX_COLORS.length];
  });

  const sorted = [...units].sort(byVolumeDesc);

  const packed: PackedBox[] = [];
  const unplaced: PackUnit[] = [];
  let usedVolume = 0;
  let loadedWeightKg = 0;

  // Shelves are strips spanning the container width, laid one after another along
  // the length. Packages sit side by side across the width within a shelf.
  const shelves: { x: number; depth: number; usedW: number }[] = [];
  let xCursor = 0;

  for (const unit of sorted) {
    const item = unit.item;

    // Closed boxes / open tops cannot take a two-sides-over-2.35 m package at all.
    if (rejectOverWide && isOverWide(item)) { unplaced.push(unit); continue; }
    if (item.weight > maxWeightKg + TOL) { unplaced.push(unit); continue; }
    if (loadedWeightKg + item.weight > maxWeightKg + TOL) { unplaced.push(unit); continue; }

    const orients = floorOrientations(item);
    let placedBox: PackedBox | null = null;

    for (const o of orients) {
      if (o.w > lengthCm + TOL) continue;                       // must fit the length
      const overWidth = o.d > widthCm + TOL;
      if (overWidth && !allowOverhang) continue;                // no overhang on a closed box
      const overHeight = o.h > heightCm + TOL;
      if (overHeight && !allowOverHeight) continue;             // no height overage on a closed box

      // 1) try to join an existing shelf (overhanging packages always take a whole shelf)
      if (!overWidth) {
        const shelf = shelves.find((s) => o.w <= s.depth + TOL && o.d <= widthCm - s.usedW + TOL);
        if (shelf) {
          placedBox = makeBox(unit, shelf.x, shelf.usedW, o, false, overHeight, colorMap[item.id]);
          shelf.usedW += o.d;
          break;
        }
      }
      // 2) otherwise open a new shelf at the current length cursor
      if (xCursor + o.w <= lengthCm + TOL) {
        const shelf = { x: xCursor, depth: o.w, usedW: o.d };
        shelves.push(shelf);
        xCursor += o.w;
        const z = overWidth ? (widthCm - o.d) / 2 : 0;          // centre an overhanging package
        placedBox = makeBox(unit, shelf.x, z, o, overWidth, overHeight, colorMap[item.id]);
        break;
      }
    }

    if (placedBox) {
      packed.push(placedBox);
      usedVolume += item.length * item.width * item.height;
      loadedWeightKg += item.weight;
    } else {
      unplaced.push(unit);
    }
  }

  return { packed, unplaced, usedVolume, loadedWeightKg };
}

/** True when two of an item's three dimensions can pass a door opening (cm). */
export function itemPassesDoor(item: CargoItem, doorWcm: number, doorHcm: number): boolean {
  const [a, b, c] = [item.length, item.width, item.height];
  return (
    (a <= doorWcm && b <= doorHcm) || (a <= doorHcm && b <= doorWcm) ||
    (a <= doorWcm && c <= doorHcm) || (a <= doorHcm && c <= doorWcm) ||
    (b <= doorWcm && c <= doorHcm) || (b <= doorHcm && c <= doorWcm)
  );
}

// ─── Legacy single-container entry point ─────────────────────────────────────

export function runPackingAlgorithm(
  items: CargoItem[],
  containerL: number, // meters
  containerW: number,
  containerH: number,
): PackingResult {
  const CL = Math.round(containerL * 100);
  const CW = Math.round(containerW * 100);
  const CH = Math.round(containerH * 100);
  const totalVolumeCm3 = CL * CW * CH;

  const units: PackUnit[] = [];
  items.forEach((item) => {
    for (let q = 0; q < item.quantity; q++) units.push({ item, unitIndex: q });
  });

  const out = packUnits(units, CL, CW, CH);
  const usagePercent = totalVolumeCm3 > 0 ? (out.usedVolume / totalVolumeCm3) * 100 : 0;

  return {
    packed: out.packed,
    unpacked: out.unplaced.map((u) => ({ item: u.item, reason: 'Container is full — no fitting space found' })),
    usedVolume: out.usedVolume,
    totalVolume: totalVolumeCm3,
    usagePercent: Math.min(usagePercent, 100),
    remainingVolumeCm3: Math.max(0, totalVolumeCm3 - out.usedVolume),
    totalWeightKg: out.loadedWeightKg,
    itemsFitted: out.packed.length,
    itemsTotal: units.length,
    containerName: '',
  };
}

export function validateDoorFit(
  items: CargoItem[],
  doorWidthM: number,
  doorHeightM: number,
): DoorValidation {
  const doorW = doorWidthM * 100;
  const doorH = doorHeightM * 100;
  const problematic: DoorValidation['problematicItems'] = [];

  for (const item of items) {
    if (!itemPassesDoor(item, doorW, doorH)) {
      const dims = [item.length, item.width, item.height].sort((a, b) => a - b);
      problematic.push({
        name: item.name,
        minW: dims[0],
        minH: dims[1],
        doorW, doorH,
      });
    }
  }

  return {
    canFitThroughDoor: problematic.length === 0,
    problematicItems: problematic,
  };
}
