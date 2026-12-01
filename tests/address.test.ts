import { describe, expect, it } from 'vitest';
import { ENTRANCES, NO_ENTRANCE, formatAddress, parseAddress } from '../src/lib/address';

describe('delivery address', () => {
  it('has entrances א, ב, ג', () => {
    expect(ENTRANCES).toEqual(['א', 'ב', 'ג']);
  });

  it('writes and reads back building, entrance, floor and apartment', () => {
    const a = { building: '66', entrance: 'א' as const, floor: '3', apartment: '12' };
    const line = formatAddress(a);
    expect(line).toBe('בניין 66, כניסה א, קומה 3, דירה 12');
    expect(parseAddress(line)).toEqual(a);
  });

  it('handles a building without an entrance', () => {
    const a = { building: '64', entrance: NO_ENTRANCE, floor: '2', apartment: '5' } as const;
    const line = formatAddress(a);
    expect(line).toBe('בניין 64, בלי כניסה, קומה 2, דירה 5');
    expect(parseAddress(line)).toEqual(a);
  });

  it('leaves out empty parts and handles commas typed by people', () => {
    expect(formatAddress({ building: '70', entrance: '', floor: '2, back', apartment: '' })).toBe('בניין 70, קומה 2 back');
    expect(parseAddress('בניין 70, קומה 2 back')).toEqual({ building: '70', entrance: '', floor: '2 back', apartment: '' });
    expect(formatAddress({ building: ' ', entrance: 'ב', floor: '2', apartment: '3' })).toBe('');
  });

  it('reads an address from the earlier building list, and spots free-text ones', () => {
    expect(parseAddress('בניין 66 א, קומה 3, דירה 12')).toEqual({ building: '66 א', entrance: '', floor: '3', apartment: '12' });
    expect(parseAddress('')).toEqual({ building: '', entrance: '', floor: '', apartment: '' });
    expect(parseAddress('12 Oak St')).toBeNull();
  });
});
