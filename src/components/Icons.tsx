// Inline line icons (24px grid, 1.6 stroke) so the build has no icon-font dependency.
const PATHS: Record<string, string> = {
  'chevron-left': 'M15 18l-6-6 6-6',
  'chevron-right': 'M9 6l6 6-6 6',
  'chevron-up': 'M6 15l6-6 6 6',
  'chevron-down': 'M6 9l6 6 6-6',
  back: 'M19 12H5M11 18l-6-6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  list: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z',
  share: 'M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v13',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  filter: 'M4 5h16M7 12h10M10 19h4',
  plan: 'M3 4h18v16H3zM3 12h8M11 4v16M15 12h6',
  pin: 'M12 21s-7-6.3-7-11.5A7 7 0 0112 2.5a7 7 0 017 7C19 14.7 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  reset: 'M4 12a8 8 0 108-8 8 8 0 00-6.3 3M4 4v4h4',
};

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const filled = name === 'star-filled';
  const d = PATHS[filled ? 'star' : name] ?? '';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const AMENITY: Record<string, string> = {
  leisure: 'M3 17c2 0 2-1.5 4.5-1.5S9.5 17 12 17s2-1.5 4.5-1.5S18.5 17 21 17M7 13V6a2 2 0 014 0M13 13V6a2 2 0 014 0M7 9h6',
  park: 'M12 21v-5M12 16l-4-1a4.5 4.5 0 01-1-8.6A5 5 0 0117 5.6 4.5 4.5 0 0116 15z',
  education: 'M2 9l10-5 10 5-10 5-10-5zM6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6',
  retail: 'M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 016 0v2',
  health: 'M12 5v14M5 12h14',
  mosque: 'M12 3c-3 3-6 4-6 8v9h12v-9c0-4-3-5-6-8zM4 20h16',
  transport: 'M6 16V6a3 3 0 013-3h6a3 3 0 013 3v10M6 16h12M8 20l-1-4M16 20l1-4M6 10h12',
};

export function AmenityIcon({ category }: { category: string }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={AMENITY[category] ?? 'M12 12m-3 0a3 3 0 106 0 3 3 0 10-6 0'} />
    </svg>
  );
}
