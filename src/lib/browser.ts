// Small browser helpers. Storage can be unavailable (kiosk lockdown, private mode, sandboxed frames).

export function readStore<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStore(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: favourites stay in memory for this session */
  }
}

export interface DeepLink {
  building?: string;
  unit?: string;
  floor?: number;
  frame?: number;
  amenity?: string;
}

/** Deep links live in the hash so they work on any static host: #u=B03-0502&f=5 */
export function readHash(): DeepLink {
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const n = (k: string) => (h.get(k) !== null && h.get(k) !== '' ? Number(h.get(k)) : undefined);
  return { building: h.get('b') || undefined, unit: h.get('u') || undefined, floor: n('f'), frame: n('frame'), amenity: h.get('a') || undefined };
}

export function writeHash(link: DeepLink): void {
  const h = new URLSearchParams();
  if (link.building) h.set('b', link.building);
  if (link.unit) h.set('u', link.unit);
  if (link.floor !== undefined) h.set('f', String(link.floor));
  if (link.amenity) h.set('a', link.amenity);
  if (link.frame !== undefined) h.set('frame', String(link.frame));
  const next = h.toString();
  const url = `${window.location.pathname}${window.location.search}${next ? '#' + next : ''}`;
  try {
    window.history.replaceState(null, '', url);
  } catch {
    /* sandboxed frame: deep links are a convenience only */
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function isKiosk(): boolean {
  return new URLSearchParams(window.location.search).has('kiosk');
}
