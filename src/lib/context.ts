import { createContext, useContext } from 'react';
import type { Amenity, Building, BuildingStats, Filters, Phase, ProjectConfig, Unit, UnitType } from './types';
import type { Formatters } from './logic';

export interface AppCtx {
  project: ProjectConfig;
  base: string;
  units: Unit[];
  unitById: Map<string, Unit>;
  unitsByBuilding: Map<string, Unit[]>;
  byId: Map<string, Building>;
  phaseById: Map<string, Phase>;
  amenityById: Map<string, Amenity>;
  typeById: Map<string, UnitType>;
  stats: Map<string, BuildingStats>;
  fmt: Formatters;
  filters: Filters;
  setFilters: (f: Filters) => void;
  filtersOn: boolean;
  isMatch: (u: Unit) => boolean;
  favourites: string[];
  toggleFavourite: (unitId: string) => void;
  kiosk: boolean;
  go: {
    home: () => void;
    building: (id: string) => void;
    unit: (id: string) => void;
    amenity: (id: string) => void;
    floor: (building: string, floor: number) => void;
    locate: (id: string) => void;
    enquire: (subject: { unit?: string; building?: string }) => void;
    drawer: (tab: 'results' | 'saved' | null) => void;
    share: () => void;
  };
}

export const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}
