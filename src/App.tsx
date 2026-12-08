import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Stage, type Layers } from './components/Stage';
import { AmenityPanel, BuildingPanel, HomePanel, UnitCard } from './components/Panels';
import { FloorPlan } from './components/FloorPlan';
import { UnitsDrawer } from './components/UnitsDrawer';
import { EnquiryModal } from './components/EnquiryModal';
import { Icon } from './components/Icons';
import { Ctx, type AppCtx } from './lib/context';
import { loadProject, useUnits, type ProjectData } from './lib/data';
import { buildingStats, filtersActive, makeFormatters, matches } from './lib/logic';
import { copyText, isKiosk, readHash, readStore, writeHash, writeStore } from './lib/browser';
import { EMPTY_FILTERS, type Filters, type Unit, type View } from './lib/types';

export default function App() {
  const projectId = new URLSearchParams(window.location.search).get('p') || __EPV_DEFAULT_PROJECT__;
  const [data, setData] = useState<ProjectData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadProject(projectId)
      .then((d) => {
        setData(d);
        document.title = `${d.project.name} · Interactive masterplan`;
      })
      .catch((e) => setError(String(e)));
  }, [projectId]);

  const { units, updatedAt, error: unitsError } = useUnits(data?.base ?? null, data?.project ?? null);

  if (error) {
    return (
      <div className="splash">
        <p>The masterplan could not be loaded.</p>
        <p className="muted small">{error}</p>
      </div>
    );
  }
  if (!data || !units) {
    return (
      <div className="splash">
        <div className="loader" />
        <p className="muted">Loading masterplan</p>
      </div>
    );
  }
  return <Viewer data={data} units={units} updatedAt={updatedAt} unitsError={unitsError} />;
}

function Viewer({ data, units, updatedAt, unitsError }: { data: ProjectData; units: Unit[]; updatedAt: Date | null; unitsError: string | null }) {
  const { project, overlays, base } = data;
  const kiosk = useMemo(isKiosk, []);
  const n = project.masterplan.frameCount;
  const favKey = `epv:${project.id}:saved`;

  const [frame, setFrame] = useState(project.masterplan.startFrame % n);
  const [view, setView] = useState<View>({ kind: 'home' });
  const [plan, setPlan] = useState<{ building: string; floor: number } | null>(null);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [layers, setLayers] = useState<Layers>({ phases: true, availability: true, amenities: true });
  const [drawer, setDrawer] = useState<'results' | 'saved' | null>(null);
  const [enquiry, setEnquiry] = useState<{ unit?: string; building?: string } | null>(null);
  const [favourites, setFavourites] = useState<string[]>(() => (kiosk ? [] : readStore<string[]>(favKey, [])));
  const [panelOpen, setPanelOpen] = useState(true);
  const [attract, setAttract] = useState(false);

  // ------------------------------------------------------------ indexes
  const byId = useMemo(() => new Map(project.buildings.map((b) => [b.id, b])), [project.buildings]);
  const phaseById = useMemo(() => new Map(project.phases.map((p) => [p.id, p])), [project.phases]);
  const amenityById = useMemo(() => new Map(project.amenities.map((a) => [a.id, a])), [project.amenities]);
  const typeById = useMemo(() => new Map(project.unitTypes.map((t) => [t.id, t])), [project.unitTypes]);
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const unitsByBuilding = useMemo(() => {
    const m = new Map<string, Unit[]>();
    for (const u of units) m.set(u.building, [...(m.get(u.building) ?? []), u]);
    return m;
  }, [units]);
  const stats = useMemo(() => buildingStats(units, filters, byId), [units, filters, byId]);
  const filtersOn = filtersActive(filters);
  const isMatch = useCallback((u: Unit) => matches(u, filters, byId), [filters, byId]);
  const fmt = useMemo(() => makeFormatters(project), [project]);

  // ------------------------------------------------------------ navigation
  const bestFrame = useCallback(
    (id: string) => {
      let best = -1;
      let area = 0;
      overlays.frames.forEach((f, i) => {
        const a = f.pins[id]?.[2] ?? 0;
        // prefer frames close to the current one when visibility is similar
        const dist = Math.min(Math.abs(i - frame), n - Math.abs(i - frame));
        const score = a * (1 - dist / (n * 2));
        if (score > area) {
          area = score;
          best = i;
        }
      });
      return best;
    },
    [overlays.frames, frame, n],
  );

  const go = useMemo<AppCtx['go']>(
    () => ({
      home: () => {
        setView({ kind: 'home' });
        setPlan(null);
      },
      building: (id) => {
        const b = byId.get(id);
        if (b?.kind === 'villa') {
          const u = unitsByBuilding.get(id)?.[0];
          setView(u ? { kind: 'unit', id: u.id } : { kind: 'building', id });
        } else setView({ kind: 'building', id });
        setPlan((p) => (p && p.building === id ? p : null));
        setPanelOpen(true);
      },
      unit: (id) => {
        const u = unitById.get(id);
        setView({ kind: 'unit', id });
        setPlan((p) => (p && u && p.building === u.building && p.floor === u.floor ? p : null));
        setPanelOpen(true);
      },
      amenity: (id) => {
        setView({ kind: 'amenity', id });
        setPlan(null);
        setPanelOpen(true);
      },
      floor: (building, floor) => {
        setPlan({ building, floor });
        setView((v) => (v.kind === 'unit' && unitById.get(v.id)?.building === building ? v : { kind: 'building', id: building }));
        setDrawer(null);
      },
      locate: (id) => {
        const f = bestFrame(id);
        if (f >= 0) setFrame(f);
        setPlan(null);
        setDrawer(null);
      },
      enquire: (s) => setEnquiry(s),
      drawer: (tab) => setDrawer(tab),
      share: () => {
        copyText(window.location.href);
      },
    }),
    [byId, unitsByBuilding, unitById, bestFrame],
  );

  const toggleFavourite = useCallback(
    (id: string) => {
      setFavourites((f) => {
        const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
        if (!kiosk) writeStore(favKey, next);
        return next;
      });
    },
    [favKey, kiosk],
  );

  // ------------------------------------------------------------ deep links
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const link = readHash();
    if (link.frame !== undefined && link.frame >= 0 && link.frame < n) setFrame(link.frame);
    if (link.unit && unitById.has(link.unit)) {
      const u = unitById.get(link.unit)!;
      setView({ kind: 'unit', id: u.id });
      if (link.floor !== undefined && u.floor !== null) setPlan({ building: u.building, floor: link.floor });
      if (link.frame === undefined) {
        const f = bestFrame(u.building);
        if (f >= 0) setFrame(f);
      }
    } else if (link.building && byId.has(link.building)) {
      setView({ kind: 'building', id: link.building });
      if (link.floor !== undefined) setPlan({ building: link.building, floor: link.floor });
    } else if (link.amenity && amenityById.has(link.amenity)) setView({ kind: 'amenity', id: link.amenity });
  }, [n, unitById, byId, amenityById, bestFrame]);

  useEffect(() => {
    if (kiosk) return;
    const t = window.setTimeout(() => {
      writeHash({
        unit: view.kind === 'unit' ? view.id : undefined,
        building: view.kind === 'building' ? view.id : undefined,
        amenity: view.kind === 'amenity' ? view.id : undefined,
        floor: plan?.floor,
        frame,
      });
    }, 250);
    return () => window.clearTimeout(t);
  }, [view, plan, frame, kiosk]);

  // ------------------------------------------------------------ keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') setFrame((f) => (f - 1 + n) % n);
      else if (e.key === 'ArrowRight') setFrame((f) => (f + 1) % n);
      else if (e.key === 'Escape') {
        if (enquiry) setEnquiry(null);
        else if (plan) setPlan(null);
        else if (drawer) setDrawer(null);
        else if (view.kind !== 'home') back();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ------------------------------------------------------------ kiosk: reset after inactivity, then slowly rotate
  const idleTimer = useRef<number | undefined>(undefined);
  const touch = useCallback(() => {
    setAttract(false);
    if (!kiosk) return;
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => {
      setView({ kind: 'home' });
      setPlan(null);
      setDrawer(null);
      setEnquiry(null);
      setFilters(EMPTY_FILTERS);
      setFavourites([]);
      setAttract(true);
    }, (project.kiosk?.idleSeconds ?? 90) * 1000);
  }, [kiosk, project.kiosk?.idleSeconds]);

  useEffect(() => {
    if (!kiosk) return;
    touch();
    const h = () => touch();
    window.addEventListener('pointerdown', h);
    window.addEventListener('keydown', h);
    return () => {
      window.removeEventListener('pointerdown', h);
      window.removeEventListener('keydown', h);
    };
  }, [kiosk, touch]);

  // ------------------------------------------------------------ helpers
  const back = () => {
    setPlan(null);
    if (view.kind === 'unit') {
      const b = byId.get(unitById.get(view.id)?.building ?? '');
      setView(b && b.kind === 'apartments' ? { kind: 'building', id: b.id } : { kind: 'home' });
    } else setView({ kind: 'home' });
  };

  const selected = view.kind === 'building' || view.kind === 'amenity' ? view.id : view.kind === 'unit' ? (unitById.get(view.id)?.building ?? null) : null;
  const onPick = (id: string) => (byId.has(id) ? go.building(id) : amenityById.has(id) ? go.amenity(id) : undefined);

  const crumbs: { label: string; onClick?: () => void }[] = [{ label: 'Masterplan', onClick: view.kind !== 'home' ? go.home : undefined }];
  if (view.kind === 'building') crumbs.push({ label: byId.get(view.id)?.name ?? view.id });
  if (view.kind === 'amenity') crumbs.push({ label: amenityById.get(view.id)?.name ?? view.id });
  if (view.kind === 'unit') {
    const u = unitById.get(view.id);
    const b = byId.get(u?.building ?? '');
    if (b?.kind === 'apartments') crumbs.push({ label: b.name, onClick: () => go.building(b.id) });
    crumbs.push({ label: b?.kind === 'villa' ? b.name : (u?.id ?? view.id) });
  }

  const ctx: AppCtx = {
    project,
    base,
    units,
    unitById,
    unitsByBuilding,
    byId,
    phaseById,
    amenityById,
    typeById,
    stats,
    fmt,
    filters,
    setFilters,
    filtersOn,
    isMatch,
    favourites,
    toggleFavourite,
    kiosk,
    go,
  };

  const fullscreen = () => {
    // may be refused inside embedded frames; that is fine
    const req = document.fullscreenElement ? document.exitFullscreen?.() : document.documentElement.requestFullscreen?.();
    req?.catch(() => undefined);
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className={`app${kiosk ? ' is-kiosk' : ''}${panelOpen ? '' : ' panel-closed'}`} style={{ ['--accent' as string]: project.brand.accent }}>
        <Stage
          project={project}
          overlays={overlays}
          base={base}
          frame={frame}
          setFrame={setFrame}
          byId={byId}
          amenityById={amenityById}
          phaseById={phaseById}
          stats={stats}
          unitsByBuilding={unitsByBuilding}
          filtersOn={filtersOn}
          layers={layers}
          selected={selected}
          onPick={onPick}
          fmt={fmt}
          attract={attract}
          onInteract={touch}
          panelOpen={panelOpen}
        />

        <header className="topbar">
          <button className="brand" onClick={go.home}>
            <span className="brand-mark">{project.brand.logoText ?? project.name}</span>
            <span className="brand-sub">Interactive masterplan</span>
          </button>
          {project.demo && <span className="demo-chip">Demo data</span>}
          <div className="top-actions">
            <button className={`btn btn-glass${drawer === 'results' ? ' is-on' : ''}`} onClick={() => setDrawer(drawer === 'results' ? null : 'results')}>
              <Icon name="list" /> <span className="hide-sm">Homes</span>
            </button>
            <button className={`btn btn-glass${drawer === 'saved' ? ' is-on' : ''}`} onClick={() => setDrawer(drawer === 'saved' ? null : 'saved')}>
              <Icon name={favourites.length ? 'star-filled' : 'star'} /> <span className="hide-sm">Saved</span>
              {favourites.length > 0 && <span className="count">{favourites.length}</span>}
            </button>
            <button className="icon-btn icon-btn-glass hide-sm" aria-label="Full screen" onClick={fullscreen}>
              <Icon name="expand" />
            </button>
          </div>
        </header>

        <aside className="panel" aria-label="Details">
          <div className="panel-head">
            {view.kind !== 'home' && (
              <button className="icon-btn" aria-label="Back" onClick={back}>
                <Icon name="back" />
              </button>
            )}
            <nav className="crumbs" aria-label="Breadcrumb">
              {crumbs.map((c, i) => (
                <span key={i}>
                  {i > 0 && <span className="crumb-sep">/</span>}
                  {c.onClick ? (
                    <button className="crumb" onClick={c.onClick}>
                      {c.label}
                    </button>
                  ) : (
                    <span className="crumb is-current">{c.label}</span>
                  )}
                </span>
              ))}
            </nav>
            <button className="icon-btn panel-toggle" aria-label={panelOpen ? 'Hide panel' : 'Show panel'} onClick={() => setPanelOpen(!panelOpen)}>
              <Icon name={panelOpen ? 'chevron-left' : 'chevron-right'} />
            </button>
          </div>
          <div className="panel-scroll">
            {view.kind === 'home' && <HomePanel />}
            {view.kind === 'building' && <BuildingPanel id={view.id} />}
            {view.kind === 'unit' && <UnitCard id={view.id} />}
            {view.kind === 'amenity' && <AmenityPanel id={view.id} />}
          </div>
        </aside>
        {!panelOpen && (
          <button className="btn btn-glass panel-reopen" onClick={() => setPanelOpen(true)}>
            <Icon name="filter" /> Find a home
          </button>
        )}

        {plan && <FloorPlan building={plan.building} floor={plan.floor} selectedUnit={view.kind === 'unit' ? view.id : null} />}
        {drawer && <UnitsDrawer tab={drawer} />}

        <div className="layers">
          {(
            [
              ['phases', 'Phases'],
              ['availability', 'Availability'],
              ['amenities', 'Amenities'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={`layer-btn${layers[k] ? ' is-on' : ''}`} onClick={() => setLayers({ ...layers, [k]: !layers[k] })}>
              <span className="layer-check">{layers[k] && <Icon name="check" size={14} />}</span>
              {label}
            </button>
          ))}
          <span className={`live${unitsError ? ' is-error' : ''}`} title={unitsError ?? ''}>
            <i />
            {unitsError ? 'Availability offline' : `Live availability${updatedAt ? ` · ${updatedAt.toLocaleTimeString(project.locale || 'en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
          </span>
        </div>

        {project.brand.credit !== false && (
          <a className="credit" href="https://visensestudio.com" target="_blank" rel="noreferrer">
            Estate Pro Vision by Visense Studio
          </a>
        )}

        {enquiry && <EnquiryModal unit={enquiry.unit} building={enquiry.building} onClose={() => setEnquiry(null)} />}
      </div>
    </Ctx.Provider>
  );
}
