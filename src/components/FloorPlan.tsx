import { useMemo } from 'react';
import { useApp } from '../lib/context';
import { asset } from '../lib/data';
import { floorLabel, plateFor, STATUS_COLOR, STATUS_LABEL } from '../lib/logic';
import { Icon } from './Icons';

let measurer: SVGPathElement | null = null;
/** Bounding box of an SVG path string, measured once in a hidden SVG. */
function bbox(d: string) {
  if (!measurer) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden');
    measurer = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.appendChild(measurer);
    document.body.appendChild(svg);
  }
  measurer.setAttribute('d', d);
  const b = measurer.getBBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height };
}

export function FloorPlan({ building, floor, selectedUnit }: { building: string; floor: number; selectedUnit: string | null }) {
  const { byId, unitsByBuilding, typeById, fmt, go, base, filtersOn, isMatch } = useApp();
  const b = byId.get(building);
  const plate = plateFor(b, floor);
  const units = unitsByBuilding.get(building) ?? [];
  const floors = useMemo(() => [...new Set(units.map((u) => u.floor ?? 0))].sort((a, c) => a - c), [units]);
  const onFloor = units.filter((u) => u.floor === floor);
  const idx = floors.indexOf(floor);
  const labels = useMemo(() => {
    if (!plate) return {};
    return Object.fromEntries(Object.entries(plate.positions).map(([k, d]) => [k, bbox(d)]));
  }, [plate]);

  if (!b) return null;
  const close = () => go.building(building);

  return (
    <div className="sheet" role="dialog" aria-label={`${b.name} floor ${floorLabel(b, floor)} plan`}>
      <header className="sheet-head">
        <div>
          <div className="eyebrow">{b.name}</div>
          <h2>Floor {floorLabel(b, floor)}</h2>
        </div>
        <div className="sheet-tools">
          <button className="icon-btn" aria-label="Floor below" disabled={idx <= 0} onClick={() => go.floor(building, floors[idx - 1])}>
            <Icon name="chevron-down" />
          </button>
          <span className="floor-pill">{floorLabel(b, floor)}</span>
          <button className="icon-btn" aria-label="Floor above" disabled={idx >= floors.length - 1} onClick={() => go.floor(building, floors[idx + 1])}>
            <Icon name="chevron-up" />
          </button>
          <button className="icon-btn" aria-label="Close plan" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
      </header>
      {plate ? (
        <div className="plate" style={{ aspectRatio: `${plate.width} / ${plate.height}` }}>
          <img src={asset(base, plate.image)} alt="" draggable={false} />
          <svg viewBox={`0 0 ${plate.width} ${plate.height}`}>
            {Object.entries(plate.positions).map(([pos, d]) => {
              const u = onFloor.find((x) => x.position === pos);
              if (!u) return <path key={pos} d={d} fill="#000" fillOpacity={0.06} />;
              const dim = filtersOn && !isMatch(u);
              const sel = selectedUnit === u.id;
              const l = labels[pos];
              const small = l && l.w < 260;
              return (
                <g key={pos} className={`plate-unit${dim ? ' is-dim' : ''}${sel ? ' is-selected' : ''}`} onClick={() => go.unit(u.id)}>
                  <path d={d} fill={STATUS_COLOR[u.status]} fillOpacity={sel ? 0.55 : 0.32} stroke={sel ? '#111' : STATUS_COLOR[u.status]} strokeWidth={sel ? 6 : 3} />
                  {l && (
                    <text x={l.x} y={l.y} textAnchor="middle" className="plate-label">
                      <tspan x={l.x} dy="-0.4em" className="plate-label-main">
                        {u.position} · {u.type}
                      </tspan>
                      <tspan x={l.x} dy="1.25em">
                        {small ? fmt.area(u.area) : `${fmt.area(u.area)} · ${u.status === 'available' ? fmt.priceShort(u.price) : STATUS_LABEL[u.status]}`}
                      </tspan>
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      ) : (
        <p className="muted">No floor plan has been added for this floor yet.</p>
      )}
      <div className="plate-list">
        {onFloor
          .sort((a, c) => a.position.localeCompare(c.position))
          .map((u) => (
            <button key={u.id} className={`plate-row${selectedUnit === u.id ? ' is-on' : ''}`} onClick={() => go.unit(u.id)}>
              <i style={{ background: STATUS_COLOR[u.status] }} />
              <span>{u.id}</span>
              <span className="muted">{typeById.get(u.type)?.label ?? u.type}</span>
              <span>{fmt.area(u.area)}</span>
              <span className="right">{u.status === 'sold' ? 'Sold' : fmt.priceShort(u.price)}</span>
            </button>
          ))}
      </div>
    </div>
  );
}
