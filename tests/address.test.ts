import { describe, expect, it } from 'vitest';
import { BUILDINGS, formatAddress, parseAddress } from '../src/lib/address';

describe('building address', () => {
  it('has the seven buildings', () => {
    expect(BUILDINGS).toEqual(['64', '66', '66 א', '68', '68 א', '70', '70 א']);
  });

  it('writes and reads back building, floor and apartment', () => {
    const a = { building: '66 א' as const, floor: '3', apartment: '12' };
    const line = formatAddress(a);
    expect(line).toBe('בניין 66 א, קומה 3, דירה 12');
    expect(parseAddress(line)).toEqual(a);
  });

  it('leaves out an empty floor or apartment, and handles commas typed by people', () => {
    expect(formatAddress({ building: '64', floor: '', apartment: '7' })).toBe('בניין 64, דירה 7');
    expect(parseAddress('בניין 64, דירה 7')).toEqual({ building: '64', floor: '', apartment: '7' });
    expect(formatAddress({ building: '70', floor: '2, back', apartment: '' })).toBe('בניין 70, קומה 2 back');
    expect(formatAddress({ building: '', floor: '2', apartment: '3' })).toBe('');
  });

  it('recognizes an address saved before the building list', () => {
    expect(parseAddress('')).toEqual({ building: '', floor: '', apartment: '' });
    expect(parseAddress('12 Oak St')).toBeNull();
  });

  it('takes another building number typed in', () => {
    expect(formatAddress({ building: ' 72 ב ', floor: '1', apartment: '' })).toBe('בניין 72 ב, קומה 1');
    expect(parseAddress('בניין 72 ב, קומה 1')).toEqual({ building: '72 ב', floor: '1', apartment: '' });
  });
});
