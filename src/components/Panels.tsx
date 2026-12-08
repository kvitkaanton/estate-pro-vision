import { useMemo, useState } from 'react';
import { useApp } from '../lib/context';
import { asset } from '../lib/data';
import { areaSteps, floorLabel, plateFor, priceSteps, STATUS_COLOR, STATUS_LABEL } from '../lib/logic';
import { EMPTY_FILTERS, type BuildingKind, type Unit } from '../lib/types';
import { AmenityIcon, Icon } from './Icons';

function StatusPill({ status }: { status: Unit['status'] }) {
  return (
    <span className="status-pill" style={{ ['--c' as string]: STATUS_COLOR[status] }}>
      <i />
      {STATUS_LABEL[status]}
    </span>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

// ================================================================ home: phases + search
export function HomePanel() {
  const { project, units, stats, filters, setFilters, filtersOn, isMatch, fmt, go } = useApp();
  const prices = useMemo(() => priceSteps(units), [units]);
  const areas = useMemo(() => areaSteps(units), [units]);
  const kinds = useMemo(() => [...new Set(project.buildings.map((b) => b.kind))], [project.buildings]);
  const beds = useMemo(() => [...new Set(units.map((u) => Math.min(u.bedrooms, 5)))].sort(), [units]);
  const matching = useMemo(() => units.filter(isMatch).length, [units, isMatch]);
  const availableUnits = units.filter((u) => u.status === 'available');
  const available = availableUnits.length;

  const phaseTotals = useMemo(() => {
    const m = new Map<string, { available: number; total: number }>();
    for (const b of project.buildings) {
      const s = stats.get(b.id);
      const t = m.get(b.phase) ?? { available: 0, total: 0 };
      t.available += s?.available ?? 0;
      t.total += s?.total ?? 0;
      m.set(b.phase, t);
    }
    return m;
  }, [project.buildings, stats]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const kindLabel: Record<BuildingKind, string> = { apartments: 'Apartments', villa: 'Villas' };

  return (
    <div className="panel-body">
      <div className="panel-intro">
        <h1>{project.name}</h1>
        {project.tagline && <p className="muted">{project.tagline}</p>}
        <div className="intro-stats">
          <Stat label="Homes" value={units.length} />
          <Stat label="Available" value={available} />
          <Stat label="From" value={available ? fmt.priceShort(Math.min(...availableUnits.map((u) => u.price))) : 'Sold out'} />
        </div>
      </div>

      <section>
        <h2>Phases</h2>
        <ul className="phase-list">
          {project.phases.map((ph) => {
            const t = phaseTotals.get(ph.id);
            const on = filters.phases.includes(ph.id);
            return (
              <li key={ph.id}>
                <button className={`phase-row${on ? ' is-on' : ''}`} onClick={() => setFilters({ ...filters, phases: toggle(filters.phases, ph.id) })}>
                  <span className="swatch" style={{ background: ph.color }} />
                  <span className="phase-name">{ph.name}</span>
                  <span className="phase-meta">{ph.status === 'coming-soon' ? 'Coming soon' : `${t?.available ?? 0} available`}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2>Find a home</h2>
        {kinds.length > 1 && (
          <div className="chip-row">
            {kinds.map((k) => (
              <button key={k} className={`chip${filters.kinds.includes(k) ? ' is-on' : ''}`} onClick={() => setFilters({ ...filters, kinds: toggle(filters.kinds, k) })}>
                {kindLabel[k]}
              </button>
            ))}
          </div>
        )}
        <div className="field-label">Bedrooms</div>
        <div className="chip-row">
          {beds.map((b) => (
            <button key={b} className={`chip chip-round${filters.bedrooms.includes(b) ? ' is-on' : ''}`} onClick={() => setFilters({ ...filters, bedrooms: toggle(filters.bedrooms, b) })}>
              {b === 5 ? '5+' : b}
            </button>
          ))}
        </div>
        <div className="field-grid">
          <label>
            <span className="field-label">Max price</span>
            <select value={filters.priceMax ?? ''} onChange={(e) => setFilters({ ...filters, priceMax: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Any</option>
              {prices.map((p) => (
                <option key={p} value={p}>
                  {fmt.priceShort(p)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label">Min area</span>
            <select value={filters.areaMin ?? ''} onChange={(e) => setFilters({ ...filters, areaMin: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Any</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {fmt.area(a)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="switch">
          <input type="checkbox" checked={filters.onlyAvailable} onChange={(e) => setFilters({ ...filters, onlyAvailable: e.target.checked })} />
          <span className="switch-track" />
          Available homes only
        </label>
        <div className="result-bar">
          <span>
            <strong>{filtersOn ? matching : units.length}</strong> {filtersOn ? 'matching homes' : 'homes'}
            {filtersOn && <> in {[...stats.values()].filter((s) => s.matching > 0).length} buildings</>}
          </span>
          {filtersOn && (
            <button className="link-btn" onClick={() => setFilters(EMPTY_FILTERS)}>
              Clear
            </button>
          )}
        </div>
        <button className="btn btn-primary btn-block" onClick={() => go.drawer('results')}>
          <Icon name="list" /> Show list
        </button>
      </section>

      <section className="phase-notes">
        {project.phases
          .filter((ph) => ph.description)
          .map((ph) => (
            <p key={ph.id} className="muted small">
              <span className="swatch" style={{ background: ph.color }} /> <strong>{ph.name}.</strong> {ph.description}
            </p>
          ))}
        <p className="muted small">Tip: select a building on the masterplan to see every floor and home.</p>
      </section>
    </div>
  );
}

// ================================================================ building: stacking plan
export function BuildingPanel({ id }: { id: string }) {
  const { byId, phaseById, unitsByBuilding, stats, fmt, isMatch, filtersOn, go, typeById } = useApp();
  const b = byId.get(id);
  if (!b) return <div className="panel-body">Unknown building</div>;
  const phase = phaseById.get(b.phase);
  const units = unitsByBuilding.get(id) ?? [];
  const st = stats.get(id);

  if (phase?.status === 'coming-soon' || units.length === 0) {
    return (
      <div className="panel-body">
        <div className="eyebrow" style={{ color: phase?.color }}>
          {phase?.name}
        </div>
        <h1>{b.name}</h1>
        <p className="muted">{b.description || phase?.description || 'Details will be released soon.'}</p>
        {b.floors && <Stat label="Floors" value={`G + ${b.floors - 1}`} />}
        <button className="btn btn-primary btn-block" onClick={() => go.enquire({ building: id })}>
          <Icon name="mail" /> Register interest
        </button>
      </div>
    );
  }

  const floors = [...new Set(units.map((u) => u.floor ?? 0))].sort((a, c) => c - a);
  const types = [...new Set(units.map((u) => u.type))];
  const prices = units.map((u) => u.price);
  const areas = units.map((u) => u.area);

  return (
    <div className="panel-body">
      <div className="eyebrow" style={{ color: phase?.color }}>
        {phase?.name}
      </div>
      <h1>{b.name}</h1>
      <div className="intro-stats">
        <Stat label="Available" value={<span style={{ color: STATUS_COLOR.available }}>{st?.available ?? 0}</span>} />
        <Stat label="Reserved" value={st?.reserved ?? 0} />
        <Stat label="Sold" value={st?.sold ?? 0} />
      </div>
      <p className="muted small">
        {types.map((t) => typeById.get(t)?.label ?? t).join(' · ')}
        <br />
        {fmt.area(Math.min(...areas))} to {fmt.area(Math.max(...areas))} · {fmt.priceShort(Math.min(...prices))} to {fmt.priceShort(Math.max(...prices))}
      </p>

      <h2>Floors</h2>
      <div className="stack" role="grid" aria-label={`${b.name} availability by floor`}>
        {floors.map((f) => {
          const row = units.filter((u) => (u.floor ?? 0) === f).sort((a, c) => a.position.localeCompare(c.position));
          const avail = row.filter((u) => u.status === 'available').length;
          return (
            <div className="stack-row" key={f} role="row">
              <button className="stack-floor" onClick={() => go.floor(id, f)} title="Open floor plan">
                {floorLabel(b, f)}
              </button>
              <div className="stack-cells">
                {row.map((u) => (
                  <button
                    key={u.id}
                    className={`stack-cell${filtersOn && !isMatch(u) ? ' is-dim' : ''}`}
                    style={{ ['--c' as string]: STATUS_COLOR[u.status] }}
                    onClick={() => go.unit(u.id)}
                    title={`${u.id} · ${typeById.get(u.type)?.label ?? u.type} · ${fmt.area(u.area)} · ${STATUS_LABEL[u.status]}`}
                  >
                    {u.type}
                  </button>
                ))}
              </div>
              <span className="stack-avail">{avail || ''}</span>
            </div>
          );
        })}
      </div>
      <div className="legend">
        {(['available', 'reserved', 'sold'] as const).map((s) => (
          <span key={s}>
            <i style={{ background: STATUS_COLOR[s] }} />
            {STATUS_LABEL[s]}
          </span>
        ))}
      </div>
      <p className="muted small">Select a floor number to open its plan, or a home to see its details.</p>
    </div>
  );
}

// ================================================================ unit card
export function UnitCard({ id }: { id: string }) {
  const { unitById, byId, phaseById, typeById, fmt, favourites, toggleFavourite, go, base, kiosk } = useApp();
  const [zoomPlan, setZoomPlan] = useState(false);
  const [copied, setCopied] = useState(false);
  const u = unitById.get(id);
  if (!u) return <div className="panel-body">This home is no longer listed.</div>;
  const b = byId.get(u.building);
  const phase = b ? phaseById.get(b.phase) : undefined;
  const type = typeById.get(u.type);
  const fav = favourites.includes(u.id);
  const plate = plateFor(b, u.floor);

  return (
    <div className="panel-body">
      <div className="eyebrow" style={{ color: phase?.color }}>
        {phase?.name} · {b?.name}
      </div>
      <div className="unit-head">
        <h1>{b?.kind === 'villa' ? b.name : `Home ${u.id}`}</h1>
        <StatusPill status={u.status} />
      </div>
      <p className="muted">{type?.label ?? u.type}</p>
      <div className="price">{u.status === 'sold' ? 'Sold' : fmt.price(u.price)}</div>

      <div className="facts">
        <Stat label="Bedrooms" value={u.bedrooms} />
        <Stat label={b?.kind === 'villa' ? 'Built-up area' : 'Area'} value={fmt.area(u.area)} />
        {u.plotArea ? <Stat label="Plot" value={fmt.area(u.plotArea)} /> : <Stat label="Floor" value={floorLabel(b, u.floor)} />}
        {u.view && <Stat label="View" value={u.view} />}
        {u.orientation && <Stat label="Aspect" value={u.orientation} />}
        <Stat label={`Price per ${fmt.areaUnit}`} value={fmt.price(Math.round(u.price / Math.max(1, u.area)))} />
      </div>

      {type?.plan && (
        <button className="plan-thumb" onClick={() => setZoomPlan(true)} aria-label="Enlarge plan">
          <img src={asset(base, type.plan)} alt={`${type.label} plan`} />
          <span className="plan-thumb-tag">
            <Icon name="expand" size={16} /> Plan
          </span>
        </button>
      )}

      <div className="actions">
        {u.status !== 'sold' && (
          <button className="btn btn-primary" onClick={() => go.enquire({ unit: u.id })}>
            <Icon name="mail" /> {u.status === 'reserved' ? 'Join waiting list' : 'Enquire'}
          </button>
        )}
        <button className={`btn${fav ? ' is-on' : ''}`} onClick={() => toggleFavourite(u.id)}>
          <Icon name={fav ? 'star-filled' : 'star'} /> {fav ? 'Saved' : 'Save'}
        </button>
        {plate && (
          <button className="btn" onClick={() => go.floor(u.building, u.floor ?? 0)}>
            <Icon name="plan" /> Floor plan
          </button>
        )}
        <button className="btn" onClick={() => go.locate(u.building)}>
          <Icon name="pin" /> Show on masterplan
        </button>
        {!kiosk && (
          <button
            className="btn"
            onClick={() => {
              go.share();
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
          >
            <Icon name={copied ? 'check' : 'share'} /> {copied ? 'Link copied' : 'Share'}
          </button>
        )}
      </div>
      <p className="muted small">Prices and availability are indicative and may change. Plans are not to scale.</p>

      {zoomPlan && type?.plan && (
        <div className="lightbox" onClick={() => setZoomPlan(false)}>
          <img src={asset(base, type.plan)} alt={`${type.label} plan`} />
          <button className="icon-btn lightbox-close" aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
}

// ================================================================ amenity
export function AmenityPanel({ id }: { id: string }) {
  const { amenityById, go } = useApp();
  const a = amenityById.get(id);
  if (!a) return null;
  return (
    <div className="panel-body">
      <div className="eyebrow">
        <AmenityIcon category={a.category} /> {a.category}
      </div>
      <h1>{a.name}</h1>
      {a.description && <p className="muted">{a.description}</p>}
      <button className="btn" onClick={() => go.locate(a.id)}>
        <Icon name="pin" /> Show on masterplan
      </button>
    </div>
  );
}
