/**
 * Container specifications taken from the Hapag-Lloyd "Container Specification"
 * booklet (15211_Container_Specification_engl_Gesamt_web.pdf).
 *
 * Rules used when reading the PDF:
 *  - Dimensions, tare and payload are the LOWEST figures shown for a type, since
 *    Hapag-Lloyd's fleet varies by serial number and we must plan conservatively.
 *  - "pdfPage" is the printed page number in the booklet footer.
 *  - Door / roof openings for Hardtop and Open Top are on the combined
 *    "Roof and door openings" pages (printed pages 23 and 31), not on the type pages.
 *  - The 20' Tank has no dimension / tare / payload figures in the booklet, so it is
 *    reference-only (cannot be packed).
 *
 * Floor-load figures come from page 4 ("General information"):
 *  - 20' containers: max spread load 4.8 t/m (7.6 t/m for steel-floor only)
 *  - 40'/45' containers: max spread load 3.0 t/m (6.0 t/m for steel-floor only)
 *
 * Flatracks (printed page 35 / 37):
 *  - The booklet DOES list an "Height floor to top face (inside height)":
 *    20' lowest 2,219 mm, 40' HC lowest 2,248 mm. These are stored as
 *    `internalHeight` (NOT the ISO external 2,591 / 2,896).
 *  - Widths are stored as the lowest of the two width columns
 *    ("width between corner posts" and "width over floor / bottom side rails").
 *  - Cargo taller / wider than these is NOT rejected — it is placed and
 *    flagged for carrier approval (see multiPacker).
 *
 * Platforms (printed page 39) have NO inside height (only length, width and
 *  "height of bottom"), so `internalHeight` is 0. Cargo height above the deck
 *  is reported per package and flagged for carrier approval, never capped.
 */

export type ContainerCategory =
  | 'general-purpose'
  | 'hardtop'
  | 'open-top'
  | 'flatrack'
  | 'platform'
  | 'reefer'
  | 'tank';

export interface ContainerSpec {
  id: string;
  name: string;
  shortName: string;
  /** Short display label shown on the container card. */
  type: string;
  category: ContainerCategory;
  /** ISO 6346 size/type codes from the PDF. */
  isoSizeTypeCodes: string[];

  // Inside dimensions, metres (lowest of fleet series)
  internalLength: number;
  internalWidth: number;
  internalHeight: number;
  /** Hardtop / Open Top only: higher "middle" height usable over a 2,000 mm strip. */
  internalHeightMiddle?: number;

  // Openings, metres
  hasDoor: boolean;
  doorWidth: number;
  doorHeight: number;
  /** Open Top / Hardtop / Flatrack / Platform: opening in the roof (metres). */
  roofOpeningLength?: number;
  roofOpeningWidth?: number;

  // Weights, kg (lowest of fleet series)
  maxGross: number;
  tare: number;
  maxPayload: number;

  // Floor
  floor: 'wood' | 'steel' | 'flatrack' | 'platform';
  /** Height of the deck above ground for Flatrack / Platform, metres. */
  floorHeight?: number;
  /** Maximum spread floor load per running metre, kg/m (standard floor). 0 = n/a. */
  floorLoadPerMetreKg: number;
  /** Maximum spread floor load per running metre, kg/m (steel floor only). 0 = n/a. */
  steelFloorLoadPerMetreKg: number;

  // Behaviour
  /** Temperature-controlled container — only offered when cargo is marked as such. */
  reefer: boolean;
  /** Shown for reference only; cannot hold cargo (20' Tank). */
  referenceOnly: boolean;

  /** Internal capacity, m³ (0 when not applicable). */
  volume: number;
  /** Printed page number in the Hapag-Lloyd booklet. */
  pdfPage: number;

  icon: string;
  color: string;
}

const containers: ContainerSpec[] = [
  {
    id: '20ft-std',
    name: "20' General Purpose",
    shortName: "20' GP",
    type: 'General Purpose',
    category: 'general-purpose',
    isoSizeTypeCodes: ['22G0', '22G1'],
    internalLength: 5.898,
    internalWidth: 2.352,
    internalHeight: 2.393,
    hasDoor: true,
    doorWidth: 2.34,
    doorHeight: 2.28,
    maxGross: 30480,
    tare: 2250,
    maxPayload: 28180,
    floor: 'wood',
    floorLoadPerMetreKg: 4800,
    steelFloorLoadPerMetreKg: 7600,
    reefer: false,
    referenceOnly: false,
    volume: 33.0,
    pdfPage: 9,
    icon: '📦',
    color: '#00d4ff',
  },
  {
    id: '40ft-std',
    name: "40' General Purpose",
    shortName: "40' GP",
    type: 'General Purpose',
    category: 'general-purpose',
    isoSizeTypeCodes: ['42G0', '42G1'],
    internalLength: 12.029,
    internalWidth: 2.35,
    internalHeight: 2.392,
    hasDoor: true,
    doorWidth: 2.34,
    doorHeight: 2.292,
    maxGross: 30480,
    tare: 3700,
    maxPayload: 26700,
    floor: 'wood',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 6000,
    reefer: false,
    referenceOnly: false,
    volume: 67.7,
    pdfPage: 11,
    icon: '🚢',
    color: '#00ff88',
  },
  {
    id: '40ft-hc',
    name: "40' High Cube",
    shortName: "40' HC",
    type: 'High Cube',
    category: 'general-purpose',
    isoSizeTypeCodes: ['45G0', '45G1'],
    internalLength: 12.032,
    internalWidth: 2.342,
    internalHeight: 2.7,
    hasDoor: true,
    doorWidth: 2.34,
    doorHeight: 2.597,
    maxGross: 32500,
    tare: 3830,
    maxPayload: 28200,
    floor: 'wood',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 6000,
    reefer: false,
    referenceOnly: false,
    volume: 76.3,
    pdfPage: 13,
    icon: '🏗️',
    color: '#a855f7',
  },
  {
    id: '45ft-hc',
    name: "45' High Cube",
    shortName: "45' HC",
    type: 'High Cube',
    category: 'general-purpose',
    isoSizeTypeCodes: ['L5G0', 'L5G1'],
    internalLength: 13.556,
    internalWidth: 2.352,
    internalHeight: 2.7,
    hasDoor: true,
    doorWidth: 2.34,
    doorHeight: 2.597,
    maxGross: 32500,
    tare: 4700,
    maxPayload: 27450,
    floor: 'wood',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 6000,
    reefer: false,
    referenceOnly: false,
    volume: 86.0,
    pdfPage: 15,
    icon: '🚀',
    color: '#ffb800',
  },
  {
    id: '20ft-hardtop',
    name: "20' Hardtop",
    shortName: "20' Hardtop",
    type: 'Hardtop',
    category: 'hardtop',
    isoSizeTypeCodes: ['22U6'],
    internalLength: 5.886,
    internalWidth: 2.342,
    internalHeight: 2.309,
    internalHeightMiddle: 2.384,
    hasDoor: true,
    doorWidth: 2.336,
    doorHeight: 2.276,
    roofOpeningLength: 5.59,
    roofOpeningWidth: 2.208,
    maxGross: 30480,
    tare: 2700,
    maxPayload: 27780,
    floor: 'wood',
    floorLoadPerMetreKg: 4800,
    steelFloorLoadPerMetreKg: 7600,
    reefer: false,
    referenceOnly: false,
    volume: 32.1,
    pdfPage: 17,
    icon: '🔩',
    color: '#ff7a45',
  },
  {
    id: '40ft-hardtop',
    name: "40' Hardtop",
    shortName: "40' Hardtop",
    type: 'Hardtop',
    category: 'hardtop',
    isoSizeTypeCodes: ['42U6'],
    internalLength: 12.02,
    internalWidth: 2.342,
    internalHeight: 2.3,
    internalHeightMiddle: 2.38,
    hasDoor: true,
    doorWidth: 2.334,
    doorHeight: 2.276,
    roofOpeningLength: 11.724,
    roofOpeningWidth: 2.208,
    maxGross: 30480,
    tare: 4700,
    maxPayload: 25780,
    floor: 'wood',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 6000,
    reefer: false,
    referenceOnly: false,
    volume: 65.3,
    pdfPage: 19,
    icon: '🔩',
    color: '#ff7a45',
  },
  {
    id: '40ft-hc-hardtop',
    name: "40' High Cube Hardtop",
    shortName: "40' HC Hardtop",
    type: 'Hardtop',
    category: 'hardtop',
    isoSizeTypeCodes: ['45U6'],
    internalLength: 12.02,
    internalWidth: 2.342,
    internalHeight: 2.612,
    internalHeightMiddle: 2.693,
    hasDoor: true,
    doorWidth: 2.336,
    doorHeight: 2.581,
    roofOpeningLength: 11.724,
    roofOpeningWidth: 2.208,
    maxGross: 30480,
    tare: 4900,
    maxPayload: 25580,
    floor: 'wood',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 6000,
    reefer: false,
    referenceOnly: false,
    volume: 73.9,
    pdfPage: 21,
    icon: '🔩',
    color: '#ff7a45',
  },
  {
    id: '20ft-open-top',
    name: "20' Open Top",
    shortName: "20' OT",
    type: 'Open Top',
    category: 'open-top',
    isoSizeTypeCodes: ['22U1'],
    internalLength: 5.895,
    internalWidth: 2.35,
    internalHeight: 2.34,
    internalHeightMiddle: 2.38,
    hasDoor: true,
    doorWidth: 2.338,
    doorHeight: 2.28,
    roofOpeningLength: 5.338,
    roofOpeningWidth: 2.23,
    maxGross: 32500,
    tare: 2300,
    maxPayload: 30000,
    floor: 'wood',
    floorLoadPerMetreKg: 4800,
    steelFloorLoadPerMetreKg: 7600,
    reefer: false,
    referenceOnly: false,
    volume: 32.5,
    pdfPage: 25,
    icon: '📭',
    color: '#36cfc9',
  },
  {
    id: '40ft-open-top',
    name: "40' Open Top",
    shortName: "40' OT",
    type: 'Open Top',
    category: 'open-top',
    isoSizeTypeCodes: ['42U1'],
    internalLength: 12.029,
    internalWidth: 2.35,
    internalHeight: 2.344,
    internalHeightMiddle: 2.377,
    hasDoor: true,
    doorWidth: 2.338,
    doorHeight: 2.28,
    roofOpeningLength: 11.552,
    roofOpeningWidth: 2.21,
    maxGross: 30480,
    tare: 3850,
    maxPayload: 26630,
    floor: 'wood',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 6000,
    reefer: false,
    referenceOnly: false,
    volume: 66.3,
    pdfPage: 27,
    icon: '📭',
    color: '#36cfc9',
  },
  {
    id: '40ft-hc-open-top',
    name: "40' High Cube Open Top",
    shortName: "40' HC OT",
    type: 'Open Top',
    category: 'open-top',
    isoSizeTypeCodes: ['45U1'],
    internalLength: 12.029,
    internalWidth: 2.352,
    internalHeight: 2.649,
    internalHeightMiddle: 2.683,
    hasDoor: true,
    doorWidth: 2.352,
    doorHeight: 2.683,
    roofOpeningLength: 11.552,
    roofOpeningWidth: 2.192,
    maxGross: 32500,
    tare: 4250,
    maxPayload: 28250,
    floor: 'steel',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 6000,
    reefer: false,
    referenceOnly: false,
    volume: 74.9,
    pdfPage: 29,
    icon: '📭',
    color: '#36cfc9',
  },
  {
    id: '20ft-flatrack',
    name: "20' Flatrack",
    shortName: "20' FR",
    type: 'Flatrack',
    category: 'flatrack',
    isoSizeTypeCodes: ['22P3'],
    internalLength: 5.612,
    internalWidth: 2.194,
    internalHeight: 2.219,
    hasDoor: false,
    doorWidth: 0,
    doorHeight: 0,
    roofOpeningLength: 5.612,
    roofOpeningWidth: 2.194,
    maxGross: 34000,
    tare: 2740,
    maxPayload: 31260,
    floor: 'flatrack',
    floorHeight: 0.37,
    floorLoadPerMetreKg: 0,
    steelFloorLoadPerMetreKg: 0,
    reefer: false,
    referenceOnly: false,
    volume: 0,
    pdfPage: 35,
    icon: '🧱',
    color: '#ff4d6d',
  },
  {
    id: '40ft-hc-flatrack',
    name: "40' High Cube Flatrack",
    shortName: "40' HC FR",
    type: 'Flatrack',
    category: 'flatrack',
    isoSizeTypeCodes: ['45P3'],
    internalLength: 11.652,
    internalWidth: 2.148,
    internalHeight: 2.248,
    hasDoor: false,
    doorWidth: 0,
    doorHeight: 0,
    roofOpeningLength: 11.652,
    roofOpeningWidth: 2.148,
    maxGross: 50000,
    tare: 5800,
    maxPayload: 44050,
    floor: 'flatrack',
    floorHeight: 0.648,
    floorLoadPerMetreKg: 0,
    steelFloorLoadPerMetreKg: 0,
    reefer: false,
    referenceOnly: false,
    volume: 0,
    pdfPage: 37,
    icon: '🧱',
    color: '#ff4d6d',
  },
  {
    id: '20ft-platform',
    name: "20' Platform",
    shortName: "20' PL",
    type: 'Platform',
    category: 'platform',
    isoSizeTypeCodes: ['29P0'],
    internalLength: 6.058,
    internalWidth: 2.438,
    // Platforms have no inside height (booklet lists only "height of bottom").
    internalHeight: 0,
    hasDoor: false,
    doorWidth: 0,
    doorHeight: 0,
    roofOpeningLength: 6.058,
    roofOpeningWidth: 2.438,
    maxGross: 34000,
    tare: 2740,
    maxPayload: 31260,
    floor: 'platform',
    floorHeight: 0.37,
    floorLoadPerMetreKg: 0,
    steelFloorLoadPerMetreKg: 0,
    reefer: false,
    referenceOnly: false,
    volume: 0,
    pdfPage: 39,
    icon: '🧱',
    color: '#ff4d6d',
  },
  {
    id: '40ft-platform',
    name: "40' Platform",
    shortName: "40' PL",
    type: 'Platform',
    category: 'platform',
    isoSizeTypeCodes: ['49P0'],
    internalLength: 12.192,
    internalWidth: 2.245,
    // Platforms have no inside height (booklet lists only "height of bottom").
    internalHeight: 0,
    hasDoor: false,
    doorWidth: 0,
    doorHeight: 0,
    roofOpeningLength: 12.192,
    roofOpeningWidth: 2.245,
    maxGross: 50000,
    tare: 5800,
    maxPayload: 44050,
    floor: 'platform',
    floorHeight: 0.648,
    floorLoadPerMetreKg: 0,
    steelFloorLoadPerMetreKg: 0,
    reefer: false,
    referenceOnly: false,
    volume: 0,
    pdfPage: 39,
    icon: '🧱',
    color: '#ff4d6d',
  },
  {
    id: '20ft-reefer',
    name: "20' Reefer",
    shortName: "20' RF",
    type: 'Reefer',
    category: 'reefer',
    isoSizeTypeCodes: ['22R1', '22R9'],
    internalLength: 5.446,
    internalWidth: 2.28,
    internalHeight: 2.15,
    hasDoor: true,
    doorWidth: 2.29,
    doorHeight: 2.252,
    maxGross: 30480,
    tare: 2770,
    maxPayload: 27450,
    floor: 'wood',
    floorLoadPerMetreKg: 4800,
    steelFloorLoadPerMetreKg: 0,
    reefer: true,
    referenceOnly: false,
    volume: 28.1,
    pdfPage: 41,
    icon: '❄️',
    color: '#4dd0e1',
  },
  {
    id: '40ft-hc-reefer',
    name: "40' High Cube Reefer",
    shortName: "40' HC RF",
    type: 'Reefer',
    category: 'reefer',
    isoSizeTypeCodes: ['45R1', '45R9'],
    internalLength: 11.578,
    internalWidth: 2.28,
    internalHeight: 2.42,
    hasDoor: true,
    doorWidth: 2.276,
    doorHeight: 2.535,
    maxGross: 34000,
    tare: 4300,
    maxPayload: 29200,
    floor: 'wood',
    floorLoadPerMetreKg: 3000,
    steelFloorLoadPerMetreKg: 0,
    reefer: true,
    referenceOnly: false,
    volume: 66.7,
    pdfPage: 43,
    icon: '❄️',
    color: '#4dd0e1',
  },
  {
    id: '20ft-tank',
    name: "20' Tank",
    shortName: "20' Tank",
    type: 'Tank',
    category: 'tank',
    // No dimension / tare / payload figures in the booklet — reference only.
    isoSizeTypeCodes: ['20KL', '22KL'],
    internalLength: 0,
    internalWidth: 0,
    internalHeight: 0,
    hasDoor: false,
    doorWidth: 0,
    doorHeight: 0,
    maxGross: 0,
    tare: 0,
    maxPayload: 0,
    floor: 'wood',
    floorLoadPerMetreKg: 0,
    steelFloorLoadPerMetreKg: 0,
    reefer: false,
    referenceOnly: true,
    volume: 0,
    pdfPage: 49,
    icon: '🛢️',
    color: '#ffb800',
  },
];

export default containers;
