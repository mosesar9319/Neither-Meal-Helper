import { describe, expect, it } from 'vitest';
import { planShift, type ShiftBoard } from '../src/lib/shift';
import type { Signup } from '../src/lib/types';

// 2026-12-06 is a Sunday; 2026-12-12 and 2026-12-19 are Shabbat.
const today = '2026-12-02';
const cook = (id: string, date: string, slot: Signup['slot'] = 'dinner'): Signup => ({
  id, date, slot, name: id, dish: '', phone: '050', email: 'a@example.com', note: '', createdAt: `2026-12-01T00:00:0${id.length}Z`,
});
const board = (startDate: string, endDate: string, extra: Partial<ShiftBoard> = {}): ShiftBoard => ({
  startDate, endDate, slots: ['dinner'], perSlot: 1, blockedDates: [], ...extra,
});

describe('moving the cooks with the dates', () => {
  it('moves everyone by the same number of days (a week keeps the weekday)', () => {
    const moves = planShift([cook('ruth', '2026-12-06'), cook('dina', '2026-12-07')], '2026-12-06', board('2026-12-13', '2026-12-18'), today);
    expect(moves.map((m) => [m.id, m.from, m.to, m.adjusted, m.problem])).toEqual([
      ['ruth', '2026-12-06', '2026-12-13', false, false],
      ['dina', '2026-12-07', '2026-12-14', false, false],
    ]);
  });

  it('moves a meal that lands on Shabbat to the Sunday after', () => {
    // Thursday 10.12 + 2 days = Shabbat 12.12 -> Sunday 13.12.
    const moves = planShift([cook('ruth', '2026-12-10')], '2026-12-06', board('2026-12-08', '2026-12-15'), today);
    expect(moves[0]).toMatchObject({ to: '2026-12-13', adjusted: true, problem: false });
  });

  it('uses the Thursday before when the Sunday after is taken or outside the dates', () => {
    // Shabbat 12.12 is the last-but-one day; Sunday 13.12 is outside the new dates -> Thursday 10.12.
    const moves = planShift([cook('ruth', '2026-12-10')], '2026-12-06', board('2026-12-08', '2026-12-12'), today);
    expect(moves[0]).toMatchObject({ to: '2026-12-10', adjusted: true });
  });

  it('moves a meal whose new day is already full to the nearest day with room', () => {
    // +2 days: Thursday 10.12 -> Shabbat 12.12 -> Sunday 13.12; then Friday 11.12 -> Sunday 13.12, now full -> Monday 14.12.
    const busy = planShift([cook('a', '2026-12-10'), cook('bb', '2026-12-11')], '2026-12-06', board('2026-12-08', '2026-12-20'), today);
    expect(busy.map((m) => [m.to, m.adjusted])).toEqual([
      ['2026-12-13', true],
      ['2026-12-14', true],
    ]);
  });

  it('moves a meal off a closed holiday to the nearest open day', () => {
    const moves = planShift([cook('ruth', '2026-12-07')], '2026-12-06', board('2026-12-13', '2026-12-18', { blockedDates: ['2026-12-14'] }), today);
    expect(moves[0]).toMatchObject({ to: '2026-12-15', adjusted: true });
  });

  it('flags a meal that has nowhere to go, and leaves past meals alone', () => {
    const moves = planShift([cook('past', '2026-11-30'), cook('ruth', '2026-12-10')], '2026-11-29', board('2026-12-01', '2026-12-12'), today);
    // Only the upcoming meal moves; Thursday 10.12 + 2 = Shabbat 12.12, Sunday 13.12 outside, Thursday 10.12 fits.
    expect(moves.map((m) => m.id)).toEqual(['ruth']);
    const stuck = planShift([cook('ruth', '2026-12-10')], '2026-12-06', board('2026-12-12', '2026-12-12'), today);
    expect(stuck[0]).toMatchObject({ to: '2026-12-16', problem: true });
  });

  it('does nothing when the first day stays the same', () => {
    expect(planShift([cook('ruth', '2026-12-06')], '2026-12-06', board('2026-12-06', '2026-12-20'), today)).toEqual([]);
  });
});
