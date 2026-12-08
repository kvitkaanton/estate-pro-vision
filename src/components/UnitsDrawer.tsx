import { useMemo, useState } from 'react';
import { useApp } from '../lib/context';
import { floorLabel, STATUS_COLOR, STATUS_LABEL } from '../lib/logic';
import type { Unit } from '../lib/types';
import { Icon } from './Icons';

type SortKey = 'price' | 'area' | 'floor' | 'id';

export function UnitsDrawer({ tab }: { tab: 'results' | 'saved' }) {
  const { units, unitById, byId, typeById, fmt, filtersOn, isMatch, favourites, toggleFavourite, go } = useApp();
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'price', dir: 1 });

  const rows = useMemo(() => {
    const list: Unit[] = tab === 'saved' ? favourites.map((id) => unitById.get(id)).filter((u): u is Unit => !!u) : units.filter((u) => !filtersOn || isMatch(u));
    const val = (u: Unit) => (sort.key === 'id' ? u.id : sort.key === 'floor' ? (u.floor ?? -1) : u[sort.key]);
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [tab, favourites, unitById, units, filtersOn, isMatch, sort]);

  const head = (key: SortKey, label: string) => (
    <th>
      <button className={`th-btn${sort.key === key ? ' is-on' : ''}`} onClick={() => setSort((s) => ({ key, dir: s.key === key ? ((-s.dir) as 1 | -1) : 1 }))}>
        {label}
        {sort.key === key ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
      </button>
    </th>
  );

  return (
    <aside className="drawer" aria-label="Homes list">
      <header className="drawer-head">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'results'} className={tab === 'results' ? 'is-on' : ''} onClick={() => go.drawer('results')}>
            {filtersOn ? 'Matching' : 'All homes'} <span className="count">{filtersOn ? units.filter(isMatch).length : units.length}</span>
          </button>
          <button role="tab" aria-selected={tab === 'saved'} className={tab === 'saved' ? 'is-on' : ''} onClick={() => go.drawer('saved')}>
            Saved <span className="count">{favourites.length}</span>
          </button>
        </div>
        <button className="icon-btn" aria-label="Close list" onClick={() => go.drawer(null)}>
          <Icon name="close" />
        </button>
      </header>

      {tab === 'saved' && rows.length >= 2 && (
        <div className="compare">
          {rows.slice(0, 3).map((u) => (
            <div key={u.id} className="compare-col">
              <strong>{byId.get(u.building)?.kind === 'villa' ? byId.get(u.building)?.name : u.id}</strong>
              <span>{typeById.get(u.type)?.label ?? u.type}</span>
              <span>{fmt.area(u.area)}</span>
              <span>{fmt.price(u.price)}</span>
              <span style={{ color: STATUS_COLOR[u.status] }}>{STATUS_LABEL[u.status]}</span>
            </div>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <p className="muted drawer-empty">{tab === 'saved' ? 'Save homes with the star on a home card to compare them here.' : 'No homes match these filters.'}</p>
      ) : (
        <div className="table-wrap">
          <table className="units-table">
            <thead>
              <tr>
                {head('id', 'Home')}
                <th>Building</th>
                {head('floor', 'Floor')}
                <th>Type</th>
                {head('area', 'Area')}
                {head('price', 'Price')}
                <th>Status</th>
                <th aria-label="Saved" />
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 400).map((u) => {
                const b = byId.get(u.building);
                return (
                  <tr key={u.id} onClick={() => go.unit(u.id)}>
                    <td>{u.id}</td>
                    <td>{b?.name}</td>
                    <td>{floorLabel(b, u.floor) || '-'}</td>
                    <td>{u.type}</td>
                    <td>{fmt.area(u.area)}</td>
                    <td className="num">{fmt.priceShort(u.price)}</td>
                    <td>
                      <span className="dot" style={{ background: STATUS_COLOR[u.status] }} /> {STATUS_LABEL[u.status]}
                    </td>
                    <td>
                      <button
                        className="icon-btn icon-btn-sm"
                        aria-label={favourites.includes(u.id) ? 'Remove from saved' : 'Save'}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavourite(u.id);
                        }}
                      >
                        <Icon name={favourites.includes(u.id) ? 'star-filled' : 'star'} size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length > 400 && <p className="muted small">Showing the first 400. Narrow the search to see more.</p>}
        </div>
      )}
    </aside>
  );
}
