// Data contract of an Estate Pro Vision project. docs/DATA-SCHEMA.md describes every field.

export type UnitStatus = 'available' | 'reserved' | 'sold' | 'unreleased';
export type PhaseStatus = 'selling' | 'coming-soon' | 'sold-out';
export type BuildingKind = 'apartments' | 'villa';

export interface Phase {
  id: string;
  name: string;
  status: PhaseStatus;
  color: string;
  description?: string;
}

export interface FloorPlate {
  /** inclusive floor range [from, to] this plate applies to */
  floors: [number, number];
  image: string;
  width: number;
  height: number;
  /** position code (as in units.csv "position") -> SVG path in plate pixel space */
  positions: Record<string, string>;
}

export interface Building {
  id: string;
  name: string;
  phase: string;
  kind: BuildingKind;
  floors?: number;
  floorLabels?: Record<string, string>;
  plates?: FloorPlate[];
  description?: string;
}

export interface Amenity {
  id: string;
  name: string;
  category: string;
  description?: string;
}

export interface UnitType {
  id: string;
  label: string;
  bedrooms: number;
  plan?: string;
}

export interface ProjectConfig {
  schemaVersion: 1;
  id: string;
  name: string;
  tagline?: string;
  developer?: string;
  demo?: boolean;
  currency: string;
  areaUnit: 'sqm' | 'sqft';
  locale?: string;
  brand: { accent: string; logoText?: string; logo?: string; credit?: boolean };
  masterplan: {
    frameCount: number;
    frameWidth: number;
    frameHeight: number;
    hi: string;
    lo: string;
    startFrame: number;
    pixelsPerFrame?: number;
    overlays: string;
    /** compass bearing of north on screen at frame 0, degrees clockwise */
    northAtFrame0?: number;
  };
  phases: Phase[];
  buildings: Building[];
  amenities: Amenity[];
  unitTypes: UnitType[];
  availability: { url: string; pollSeconds?: number };
  enquiry: { mode: 'demo' | 'mailto' | 'webhook'; to?: string; url?: string };
  kiosk?: { idleSeconds?: number };
}

export interface Unit {
  id: string;
  building: string;
  floor: number | null;
  position: string;
  type: string;
  bedrooms: number;
  area: number;
  plotArea: number | null;
  price: number;
  status: UnitStatus;
  view: string;
  orientation: string;
}

export interface OverlayFrame {
  shapes: Record<string, string>;
  /** [x, y, visible area px, radius of the largest free circle px] */
  pins: Record<string, [number, number, number, number]>;
}

export interface Overlays {
  version: 1;
  width: number;
  height: number;
  frames: OverlayFrame[];
}

export interface Filters {
  phases: string[];
  bedrooms: number[];
  kinds: BuildingKind[];
  priceMax: number | null;
  areaMin: number | null;
  onlyAvailable: boolean;
}

export const EMPTY_FILTERS: Filters = {
  phases: [],
  bedrooms: [],
  kinds: [],
  priceMax: null,
  areaMin: null,
  onlyAvailable: false,
};

export type View =
  | { kind: 'home' }
  | { kind: 'building'; id: string }
  | { kind: 'unit'; id: string }
  | { kind: 'amenity'; id: string };

export interface BuildingStats {
  total: number;
  available: number;
  reserved: number;
  sold: number;
  matching: number;
  minPrice: number | null;
}
