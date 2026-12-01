/**
 * The neighborhood's buildings. A delivery address is a building from this list (or another building number
 * typed in, under "other"), a floor and an apartment (owner's request, 2026-12-01). It is saved as one line,
 * e.g. "בניין 66 א, קומה 3, דירה 12", so the cooks' screen, the emails and the admin page show it as before,
 * and it is read back into the fields to edit it.
 */
export const BUILDINGS = ['64', '66', '66 א', '68', '68 א', '70', '70 א'] as const;
export type Building = (typeof BUILDINGS)[number];

export const isListedBuilding = (b: string): b is Building => (BUILDINGS as readonly string[]).includes(b);

export interface AddressParts {
  /** One of BUILDINGS, or another building number typed in. */
  building: string;
  floor: string;
  apartment: string;
}

const clean = (s: string) => s.replace(/[,،]/g, ' ').replace(/\s+/g, ' ').trim();

export function formatAddress(a: AddressParts): string {
  if (!clean(a.building)) return '';
  const parts = [`בניין ${clean(a.building)}`];
  if (clean(a.floor)) parts.push(`קומה ${clean(a.floor)}`);
  if (clean(a.apartment)) parts.push(`דירה ${clean(a.apartment)}`);
  return parts.join(', ');
}

/** Reads a saved address back into its parts. Returns null for an address saved before the building list. */
export function parseAddress(address: string): AddressParts | null {
  const text = address.trim();
  if (!text) return { building: '', floor: '', apartment: '' };
  const m = /^בניין (.+?)(?:, קומה ([^,]*))?(?:, דירה ([^,]*))?$/.exec(text);
  if (!m) return null;
  return { building: m[1].trim(), floor: (m[2] ?? '').trim(), apartment: (m[3] ?? '').trim() };
}
