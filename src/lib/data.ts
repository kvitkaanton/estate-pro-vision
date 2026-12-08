import Papa from 'papaparse';
import { useEffect, useRef, useState } from 'react';
import type { Overlays, ProjectConfig, Unit, UnitStatus } from './types';

const STATUSES: UnitStatus[] = ['available', 'reserved', 'sold', 'unreleased'];

export function projectBase(id: string): string {
  return `projects/${id}/`;
}

/** Resolve a project-relative path; absolute URLs (Google Sheets, CDN) pass through. */
export function asset(base: string, path: string): string {
  return /^https?:\/\//.test(path) ? path : base + path;
}

export function framePath(base: string, pattern: string, i: number): string {
  return asset(base, pattern.replace('{i}', String(i).padStart(3, '0')));
}

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return (await r.json()) as T;
}

function num(v: unknown): number {
  const n = Number(String(v ?? '').replace(/[\s,]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** Accepts the columns documented in docs/DATA-SCHEMA.md; extra columns are ignored. */
export function parseUnits(csvText: string): Unit[] {
  const res = Papa.parse<Record<string, string>>(csvText.trim(), { header: true, skipEmptyLines: true });
  return res.data
    .filter((r) => r.unit_id && r.building)
    .map((r) => {
      const status = String(r.status || '').trim().toLowerCase() as UnitStatus;
      const floorRaw = String(r.floor ?? '').trim();
      return {
        id: r.unit_id.trim(),
        building: r.building.trim(),
        floor: floorRaw === '' ? null : Number(floorRaw),
        position: String(r.position ?? '').trim(),
        type: String(r.type ?? '').trim(),
        bedrooms: num(r.bedrooms),
        area: num(r.area),
        plotArea: r.plot_area ? num(r.plot_area) : null,
        price: num(r.price),
        status: STATUSES.includes(status) ? status : 'unreleased',
        view: String(r.view ?? '').trim(),
        orientation: String(r.orientation ?? '').trim(),
      };
    });
}

export interface ProjectData {
  project: ProjectConfig;
  overlays: Overlays;
  base: string;
}

export async function loadProject(id: string): Promise<ProjectData> {
  const base = projectBase(id);
  const project = await getJson<ProjectConfig>(base + 'project.json');
  const overlays = await getJson<Overlays>(asset(base, project.masterplan.overlays));
  return { project, overlays, base };
}

/**
 * Unit schedule with live refresh. The URL can be the bundled units.csv or a
 * Google Sheets "Publish to web" CSV link, so the sales team updates statuses in a sheet.
 */
export function useUnits(base: string | null, project: ProjectConfig | null) {
  const [units, setUnits] = useState<Unit[] | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!base || !project) return;
    const url = asset(base, project.availability.url);
    let alive = true;
    const load = async () => {
      try {
        const sep = url.includes('?') ? '&' : '?';
        const r = await fetch(`${url}${sep}t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const parsed = parseUnits(await r.text());
        if (!alive) return;
        setUnits(parsed);
        setUpdatedAt(new Date());
        setError(null);
      } catch (e) {
        if (alive) setError(String(e));
      }
    };
    load();
    const every = (project.availability.pollSeconds ?? 60) * 1000;
    if (every > 0) timer.current = window.setInterval(load, every);
    return () => {
      alive = false;
      window.clearInterval(timer.current);
    };
  }, [base, project]);

  return { units, updatedAt, error };
}
