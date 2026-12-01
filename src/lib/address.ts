/**
 * A delivery address (owner's request, 2026-12-01): the building number typed in, the entrance chosen
 * (א, ב, ג, or "בלי כניסה" for buildings without one), and the floor and apartment typed in.
 * It is saved as one line, e.g. "בניין 66, כניסה א, קומה 3, דירה 12", so the cooks' screen, the emails and
 * the admin page show it as before, and it is read back into the fields to edit it.
 */
export const ENTRANCES = ['א', 'ב', 'ג'] as const;
/** The entrance value for a building that has no separate entrances. */
export const NO_ENTRANCE = 'none';
export type Entrance = (typeof ENTRANCES)[number] | typeof NO_ENTRANCE;

export interface AddressParts {
  building: string;
  /** '' until one is chosen. */
  entrance: Entrance | '';
  floor: string;
  apartment: string;
}

export const emptyAddress = (): AddressParts => ({ building: '', entrance: '', floor: '', apartment: '' });

const clean = (s: string) => s.replace(/[,،]/g, ' ').replace(/\s+/g, ' ').trim();

export function formatAddress(a: AddressParts): string {
  if (!clean(a.building)) return '';
  const parts = [`בניין ${clean(a.building)}`];
  if (a.entrance === NO_ENTRANCE) parts.push('בלי כניסה');
  else if (a.entrance) parts.push(`כניסה ${a.entrance}`);
  if (clean(a.floor)) parts.push(`קומה ${clean(a.floor)}`);
  if (clean(a.apartment)) parts.push(`דירה ${clean(a.apartment)}`);
  return parts.join(', ');
}

/** Reads a saved address back into its parts. Returns null for an address that wasn't made by these fields. */
export function parseAddress(address: string): AddressParts | null {
  const text = address.trim();
  if (!text) return emptyAddress();
  const m = /^בניין ([^,]+?)(?:, (?:(בלי כניסה)|כניסה ([^,]*)))?(?:, קומה ([^,]*))?(?:, דירה ([^,]*))?$/.exec(text);
  if (!m) return null;
  const entranceText = (m[3] ?? '').trim();
  const entrance: AddressParts['entrance'] = m[2]
    ? NO_ENTRANCE
    : (ENTRANCES as readonly string[]).includes(entranceText)
      ? (entranceText as Entrance)
      : '';
  return { building: m[1].trim(), entrance, floor: (m[4] ?? '').trim(), apartment: (m[5] ?? '').trim() };
}
