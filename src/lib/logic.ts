import type { Building, BuildingStats, Filters, FloorPlate, ProjectConfig, Unit, UnitStatus } from './types';

export const STATUS_COLOR: Record<UnitStatus, string> = {
  available: '#35B57E',
  reserved: '#E3A93C',
  sold: '#8E949B',
  unreleased: '#5B6068',
};

export const STATUS_LABEL: Record<UnitStatus, string> = {
  available: 'Available',
  reserved: 'Reserved',
  sold: 'Sold',
  unreleased: 'Not released',
};

// ---------------------------------------------------------------- formatting
export function makeFormatters(p: ProjectConfig) {
  const locale = p.locale || 'en-GB';
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: p.currency, maximumFractionDigits: 0, currencyDisplay: 'code' });
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 });
  const areaUnit = p.areaUnit === 'sqft' ? 'sq ft' : 'm²';
  return {
    price: (v: number) => money.format(v).replace(/ /g, ' '),
    priceShort: (v: number) => `${p.currency} ${compact.format(v)}`,
    area: (v: number) => `${Math.round(v).toLocaleString(locale)} ${areaUnit}`,
    areaUnit,
  };
}
export type Formatters = ReturnType<typeof makeFormatters>;

export function floorLabel(b: Building | undefined, floor: number | null): string {
  if (floor === null || floor === undefined) return '';
  const custom = b?.floorLabels?.[String(floor)];
  return custom ?? String(floor);
}

export function plateFor(b: Building | undefined, floor: number | null): FloorPlate | undefined {
  if (!b?.plates || floor === null) return undefined;
  return b.plates.find((p) => p.floors[0] <= floor && floor <= p.floors[1]);
}

// ---------------------------------------------------------------- filters
export function filtersActive(f: Filters): boolean {
  return f.phases.length > 0 || f.bedrooms.length > 0 || f.kinds.length > 0 || f.priceMax !== null || f.areaMin !== null || f.onlyAvailable;
}

export function matches(u: Unit, f: Filters, byId: Map<string, Building>): boolean {
  const b = byId.get(u.building);
  if (!b) return false;
  if (f.phases.length && !f.phases.includes(b.phase)) return false;
  if (f.kinds.length && !f.kinds.includes(b.kind)) return false;
  if (f.bedrooms.length) {
    const beds = Math.min(u.bedrooms, 5);
    if (!f.bedrooms.includes(beds)) return false;
  }
  if (f.priceMax !== null && u.price > f.priceMax) return false;
  if (f.areaMin !== null && u.area < f.areaMin) return false;
  if (f.onlyAvailable && u.status !== 'available') return false;
  return true;
}

export function buildingStats(units: Unit[], f: Filters, byId: Map<string, Building>): Map<string, BuildingStats> {
  const out = new Map<string, BuildingStats>();
  const active = filtersActive(f);
  for (const u of units) {
    let s = out.get(u.building);
    if (!s) {
      s = { total: 0, available: 0, reserved: 0, sold: 0, matching: 0, minPrice: null };
      out.set(u.building, s);
    }
    s.total++;
    if (u.status === 'available') {
      s.available++;
      s.minPrice = s.minPrice === null ? u.price : Math.min(s.minPrice, u.price);
    } else if (u.status === 'reserved') s.reserved++;
    else if (u.status === 'sold') s.sold++;
    if (active && matches(u, f, byId)) s.matching++;
  }
  return out;
}

/** Price steps for the "max price" selector, derived from the schedule so they suit any market. */
export function priceSteps(units: Unit[]): number[] {
  if (!units.length) return [];
  const prices = units.map((u) => u.price).filter((p) => p > 0).sort((a, b) => a - b);
  const lo = prices[0];
  const hi = prices[prices.length - 1];
  const raw = Array.from({ length: 6 }, (_, i) => lo + ((hi - lo) * (i + 1)) / 6);
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, hi))) - 1);
  return [...new Set(raw.map((v) => Math.ceil(v / mag) * mag))];
}

export function areaSteps(units: Unit[]): number[] {
  if (!units.length) return [];
  const areas = units.map((u) => u.area).sort((a, b) => a - b);
  const lo = areas[0];
  const hi = areas[areas.length - 1];
  return [...new Set(Array.from({ length: 5 }, (_, i) => Math.floor((lo + ((hi - lo) * i) / 5) / 10) * 10))].filter((v) => v > 0);
}
