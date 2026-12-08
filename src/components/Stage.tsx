import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Amenity, Building, BuildingStats, Overlays, Phase, ProjectConfig, Unit } from '../lib/types';
import { framePath } from '../lib/data';
import { STATUS_COLOR, STATUS_LABEL, type Formatters } from '../lib/logic';
import { AmenityIcon, Icon } from './Icons';

export interface Layers {
  phases: boolean;
  availability: boolean;
  amenities: boolean;
}

interface Props {
  project: ProjectConfig;
  overlays: Overlays;
  base: string;
  frame: number;
  setFrame: (f: number | ((f: number) => number)) => void;
  byId: Map<string, Building>;
  amenityById: Map<string, Amenity>;
  phaseById: Map<string, Phase>;
  stats: Map<string, BuildingStats>;
  unitsByBuilding: Map<string, Unit[]>;
  filtersOn: boolean;
  layers: Layers;
  selected: string | null;
  onPick: (id: string) => void;
  fmt: Formatters;
  attract: boolean;
  onInteract: () => void;
  /** the side panel covers part of the stage; the image is centred on the free area */
  panelOpen: boolean;
}

const DRAG_THRESHOLD = 6;
const MAX_ZOOM = 3;
const MIN_ZOOM = 0.8;

function mod(a: number, n: number) {
  return ((a % n) + n) % n;
}

export function Stage(p: Props) {
  const { project, overlays, base, frame, setFrame } = p;
  const mp = project.masterplan;
  const n = mp.frameCount;
  const W = overlays.width;
  const H = overlays.height;
  const ppf = mp.pixelsPerFrame ?? 14;
  const accent = project.brand.accent;

  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0, left: 0, top: 0, scale: 1 });
  const [zoom, setZoom] = useState({ s: 1, x: 0, y: 0 });
  const [hover, setHover] = useState<string | null>(null);
  const [hiReady, setHiReady] = useState<Set<number>>(() => new Set());
  const [dragging, setDragging] = useState(false);

  // ------------------------------------------------------------ layout: cover the free area (viewport minus panel), centred on it
  const layout = useCallback(() => {
    const el = wrap.current;
    if (!el) return;
    const cw = el.clientWidth;
    const ch = el.clientHeight;
    let fx0 = 0;
    let fy1 = ch;
    const panel = document.querySelector<HTMLElement>('.panel');
    if (p.panelOpen && panel) {
      const sheet = panel.offsetTop > ch * 0.3 && panel.offsetWidth > cw * 0.9;
      if (sheet) fy1 = panel.offsetTop;
      else fx0 = panel.offsetLeft + panel.offsetWidth;
    }
    const fw = cw - fx0;
    const fh = fy1;
    const ar = W / H;
    // cover the free area; on wide screens also cover the whole viewport when that costs little zoom
    let w = Math.max(fw, fh * ar);
    const wViewport = Math.max(cw, ch * ar);
    if (wViewport <= w * 1.25) w = Math.max(w, Math.min(wViewport, w * 1.25));
    const h = w / ar;
    let left = fx0 + fw / 2 - w / 2;
    let top = fh / 2 - h / 2;
    if (w >= cw) left = Math.min(0, Math.max(cw - w, left));
    if (h >= ch) top = Math.min(0, Math.max(ch - h, top));
    setBox({ w, h, left, top, scale: w / W });
  }, [W, H, p.panelOpen]);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout]);

  // ------------------------------------------------------------ frame preloading: all low-res first, then high-res around the current frame
  const lo = useCallback((i: number) => framePath(base, mp.lo, i), [base, mp.lo]);
  const hi = useCallback((i: number) => framePath(base, mp.hi, i), [base, mp.hi]);
  const hiQueue = useRef<Set<number>>(new Set());
  const loadHi = useCallback(
    (i: number) => {
      if (hiQueue.current.has(i)) return;
      hiQueue.current.add(i);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => setHiReady((s) => new Set(s).add(i));
      img.src = hi(i);
    },
    [hi],
  );

  useEffect(() => {
    let cancelled = false;
    const lows = Array.from({ length: n }, (_, i) => {
      const img = new Image();
      img.src = lo(i);
      return img.decode().catch(() => undefined);
    });
    loadHi(mp.startFrame);
    Promise.all(lows).then(async () => {
      // warm the rest of the high-res frames one by one so rotation becomes crisp without blocking
      for (let k = 0; k < n && !cancelled; k++) {
        const i = mod(mp.startFrame + (k % 2 ? -1 : 1) * Math.ceil(k / 2), n);
        loadHi(i);
        await new Promise((r) => setTimeout(r, 120));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [n, lo, loadHi, mp.startFrame]);

  useEffect(() => loadHi(frame), [frame, loadHi]);

  // ------------------------------------------------------------ attract mode (kiosk idle)
  useEffect(() => {
    if (!p.attract) return;
    const t = window.setInterval(() => setFrame((f) => mod(f + 1, n)), 260);
    return () => window.clearInterval(t);
  }, [p.attract, n, setFrame]);

  // ------------------------------------------------------------ pointer: drag to rotate, drag to pan when zoomed, tap to pick
  const drag = useRef<{ x: number; y: number; frame: number; zx: number; zy: number; moved: boolean; id: number; lastX: number; lastT: number; v: number } | null>(null);
  const inertia = useRef<number | undefined>(undefined);

  const clampZoom = useCallback(
    (s: number, x: number, y: number) => {
      const maxX = Math.abs(box.w * (s - 1)) / 2;
      const maxY = Math.abs(box.h * (s - 1)) / 2;
      return { s, x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
    },
    [box.w, box.h],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    p.onInteract();
    window.cancelAnimationFrame(inertia.current ?? 0);
    drag.current = { x: e.clientX, y: e.clientY, frame, zx: zoom.x, zy: zoom.y, moved: false, id: e.pointerId, lastX: e.clientX, lastT: performance.now(), v: 0 };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      d.moved = true;
      setDragging(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setHover(null);
    }
    if (!d.moved) return;
    if (zoom.s > 1.01) {
      setZoom(clampZoom(zoom.s, d.zx + dx, d.zy + dy));
    } else {
      setFrame(mod(d.frame - Math.round(dx / ppf), n));
      const now = performance.now();
      d.v = (e.clientX - d.lastX) / Math.max(1, now - d.lastT);
      d.lastX = e.clientX;
      d.lastT = now;
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (!d.moved) {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]');
      const id = el?.getAttribute('data-id');
      if (id) p.onPick(id);
      return;
    }
    if (zoom.s > 1.01 || Math.abs(d.v) < 0.15) return;
    // inertia: keep spinning briefly after a flick
    let v = d.v * 16;
    let acc = 0;
    let f = mod(d.frame - Math.round((d.lastX - d.x) / ppf), n);
    const step = () => {
      acc += v;
      v *= 0.9;
      while (Math.abs(acc) >= ppf) {
        f = mod(f - Math.sign(acc), n);
        acc -= Math.sign(acc) * ppf;
        setFrame(f);
      }
      if (Math.abs(v) > 0.6) inertia.current = window.requestAnimationFrame(step);
    };
    inertia.current = window.requestAnimationFrame(step);
  };

  const onWheel = (e: React.WheelEvent) => {
    p.onInteract();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.5) {
      setFrame((f) => mod(f + Math.sign(e.deltaX), n));
      return;
    }
    const el = wrap.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = e.clientX - rect.left - box.left - box.w / 2;
    const cy = e.clientY - rect.top - box.top - box.h / 2;
    const s = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    const k = s / zoom.s;
    setZoom(clampZoom(s, cx - (cx - zoom.x) * k, cy - (cy - zoom.y) * k));
  };

  const zoomBy = (k: number) => {
    const s = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom.s * k));
    setZoom(clampZoom(s, zoom.x * (s / zoom.s), zoom.y * (s / zoom.s)));
  };

  // ------------------------------------------------------------ overlay styling
  const fr = overlays.frames[frame] ?? { shapes: {}, pins: {} };
  const matchIds = useMemo(() => {
    if (!p.filtersOn) return new Set<string>();
    const s = new Set<string>();
    for (const [id, st] of p.stats) if (st.matching > 0) s.add(id);
    return s;
  }, [p.filtersOn, p.stats]);

  const styleFor = (id: string) => {
    const b = p.byId.get(id);
    let fill = '#ffffff';
    let fo = 0;
    let stroke = 'none';
    let sw = 0;
    if (b) {
      const phase = p.phaseById.get(b.phase);
      if (p.filtersOn) {
        if (matchIds.has(id)) {
          fill = accent;
          fo = 0.42;
        }
      } else if (p.layers.availability && b.kind === 'villa') {
        const u = p.unitsByBuilding.get(id)?.[0];
        if (u) {
          fill = STATUS_COLOR[u.status];
          fo = u.status === 'available' ? 0.55 : 0.42;
        }
      } else if (p.layers.phases && phase) {
        fill = phase.color;
        fo = 0.3;
      }
      if (phase?.status === 'coming-soon' && !p.filtersOn && p.layers.phases) {
        fill = phase.color;
        fo = 0.36;
      }
    }
    if (hover === id) {
      stroke = '#ffffff';
      sw = 2;
      if (fo < 0.2) {
        fill = '#ffffff';
        fo = 0.24;
      } else fo = Math.min(0.75, fo + 0.18);
    }
    if (p.selected === id) {
      stroke = accent;
      sw = 3;
      fill = accent;
      fo = 0.45;
    }
    return { fill, fillOpacity: fo, stroke, strokeWidth: sw };
  };

  // ------------------------------------------------------------ labels, with greedy collision avoidance in screen space
  type Cand = { id: string; x: number; y: number; prio: number; w: number; render: (full: boolean) => React.ReactNode };
  const cands: Cand[] = [];
  const k = (box.w / W) * zoom.s;
  for (const [id, pin] of Object.entries(fr.pins)) {
    const [x, y, area] = pin;
    const b = p.byId.get(id);
    const am = p.amenityById.get(id);
    const isHover = hover === id || p.selected === id;
    const pos = { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` };
    const counter = { transform: `translate(-50%, -100%) scale(${1 / zoom.s})` };
    if (b) {
      const st = p.stats.get(id);
      const phase = p.phaseById.get(b.phase);
      const soon = phase?.status === 'coming-soon';
      if (b.kind === 'villa' && !isHover) continue;
      if (b.kind === 'apartments' && !isHover && area < 1500) continue;
      if (p.filtersOn && !matchIds.has(id) && !isHover) continue;
      const u = b.kind === 'villa' ? p.unitsByBuilding.get(id)?.[0] : undefined;
      const badge = soon ? 'Soon' : b.kind === 'villa' ? '' : String(p.filtersOn ? (st?.matching ?? 0) : (st?.available ?? 0));
      const badgeColor = soon ? phase?.color : p.filtersOn ? accent : STATUS_COLOR.available;
      let sub = '';
      if (isHover) {
        if (soon) sub = 'Coming soon';
        else if (u) sub = `${u.bedrooms} BR · ${p.fmt.priceShort(u.price)} · ${STATUS_LABEL[u.status]}`;
        else if (p.filtersOn) sub = `${st?.matching ?? 0} matching homes`;
        else sub = `${st?.available ?? 0} available${st?.minPrice ? ` · from ${p.fmt.priceShort(st.minPrice)}` : ''}`;
      }
      const w = (b.name.length + badge.length) * 7.6 + 46 + sub.length * 6.4;
      cands.push({
        id,
        x,
        y,
        w,
        prio: isHover ? 1e12 : area,
        render: (full) =>
          full ? (
            <div key={id} className={`pin-label${isHover ? ' is-hover' : ''}`} style={pos}>
              <div className="pin-chip" style={counter} data-id={id}>
                {u && <span className="pin-dot" style={{ background: STATUS_COLOR[u.status] }} />}
                <span className="pin-name">{b.name}</span>
                {badge && (
                  <span className="pin-badge" style={{ background: badgeColor }}>
                    {badge}
                  </span>
                )}
                {sub && <span className="pin-sub">{sub}</span>}
              </div>
            </div>
          ) : (
            <div key={id} className="pin-label" style={pos}>
              <div className="pin-marker" style={{ transform: `translate(-50%, -50%) scale(${1 / zoom.s})`, background: badgeColor }} data-id={id} title={b.name} />
            </div>
          ),
      });
    } else if (am && (p.layers.amenities || isHover)) {
      cands.push({
        id,
        x,
        y,
        w: isHover ? am.name.length * 7.4 + 48 : 34,
        prio: isHover ? 1e12 : area / 4,
        render: (full) => (
          <div key={id} className={`pin-amenity${isHover ? ' is-hover' : ''}${full ? '' : ' is-small'}`} style={pos}>
            <div className="amenity-chip" style={counter} data-id={id} title={am.name}>
              <span className="amenity-icon">
                <AmenityIcon category={am.category} />
              </span>
              <span className="amenity-name">{am.name}</span>
            </div>
          </div>
        ),
      });
    }
  }
  cands.sort((a, b) => b.prio - a.prio);
  const placed: [number, number, number, number][] = [];
  const labels = cands.map((c) => {
    const cx = c.x * k;
    const cy = c.y * k;
    const r: [number, number, number, number] = [cx - c.w / 2, cy - 44, cx + c.w / 2, cy - 8];
    const free = placed.every((q) => r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]);
    if (free) placed.push(r);
    return c.render(free);
  });

  const compass = (mp.northAtFrame0 ?? 0) + (frame * 360) / n;

  return (
    <div
      ref={wrap}
      className={`stage${dragging ? ' is-dragging' : ''}${zoom.s > 1.01 ? ' is-zoomed' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onWheel={onWheel}
      onDoubleClick={() => setZoom({ s: 1, x: 0, y: 0 })}
      style={{ ['--zoom' as string]: zoom.s }}
    >
      <div
        className="stage-inner"
        style={{ width: box.w, height: box.h, left: box.left, top: box.top, transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.s})` }}
      >
        <img className="frame" src={lo(frame)} alt="" draggable={false} />
        <img className="frame frame-hi" src={hiReady.has(frame) ? hi(frame) : lo(frame)} alt={`${project.name} aerial view`} draggable={false} />
        <svg className="overlay" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
          {p.filtersOn && (
            <>
              <defs>
                <mask id="epv-spot">
                  <rect width={W} height={H} fill="#fff" />
                  {[...matchIds].map((id) => (fr.shapes[id] ? <path key={id} d={fr.shapes[id]} fill="#000" fillRule="evenodd" /> : null))}
                </mask>
              </defs>
              <rect width={W} height={H} fill="#07090c" fillOpacity={0.5} mask="url(#epv-spot)" pointerEvents="none" />
            </>
          )}
          {Object.entries(fr.shapes).map(([id, d]) => {
            const s = styleFor(id);
            return (
              <path
                key={id}
                d={d}
                data-id={id}
                fillRule="evenodd"
                fill={s.fill}
                fillOpacity={s.fillOpacity}
                stroke={s.stroke}
                strokeWidth={s.strokeWidth}
                vectorEffect="non-scaling-stroke"
                pointerEvents="all"
                className="shape"
                onPointerEnter={(e) => e.pointerType === 'mouse' && !drag.current && setHover(id)}
                onPointerLeave={() => setHover((h) => (h === id ? null : h))}
              />
            );
          })}
        </svg>
        <div className="pins">{labels}</div>
      </div>

      <div className="stage-controls" onPointerDown={(e) => e.stopPropagation()}>
        <button className="icon-btn" aria-label="Rotate left" onClick={() => setFrame((f) => mod(f - 1, n))}>
          <Icon name="chevron-left" />
        </button>
        <svg className="compass" viewBox="0 0 40 40" role="img" aria-label={`North is ${Math.round(compass % 360)} degrees clockwise`}>
          <circle cx="20" cy="20" r="19" />
          <g transform={`rotate(${compass} 20 20)`}>
            <path d="M20 7 L24 21 L20 18.5 L16 21 Z" className="compass-n" />
            <path d="M20 33 L24 21 L20 23.5 L16 21 Z" className="compass-s" />
          </g>
          <text x={20 + 14.5 * Math.sin((compass * Math.PI) / 180)} y={20 - 14.5 * Math.cos((compass * Math.PI) / 180) + 3.2} textAnchor="middle">
            N
          </text>
        </svg>
        <button className="icon-btn" aria-label="Rotate right" onClick={() => setFrame((f) => mod(f + 1, n))}>
          <Icon name="chevron-right" />
        </button>
        <span className="divider" />
        <button className="icon-btn" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.4)} disabled={zoom.s <= MIN_ZOOM + 0.01}>
          <Icon name="minus" />
        </button>
        <button className="icon-btn" aria-label="Zoom in" onClick={() => zoomBy(1.4)} disabled={zoom.s >= MAX_ZOOM - 0.01}>
          <Icon name="plus" />
        </button>
      </div>
      <div className="drag-hint">{zoom.s > 1.01 ? 'Drag to move · double-click to reset' : 'Drag to rotate'}</div>
    </div>
  );
}
