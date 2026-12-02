import { describe, expect, it } from 'vitest';
import { planShift, type ShiftBoard } from '../src/lib/shift';
import type { Signup } from '../src/lib/types';

// 2026-12-06 is a Sunday; 2026-12-11 is a Friday and 2026-12-12 Shabbat.
const today = '2026-12-02';
const cook = (id: string, date: string, slot: Signup['slot'] = 'dinner'): Signup => ({
  id, date, slot, name: id, dish: '', phone: '050', email: 'a@example.com', note: '', createdAt: `2026-12-01T00:00:0${id.length}Z`,
});
const board = (startDate: string, endDate: string, extra: Partial<ShiftBoard> = {}): ShiftBoard => ({
  startDate, endDate, slots: ['dinner'], perSlot: 1, blockedDates: [], ...extra,
});
const result = (moves: ReturnType<typeof planShift>) => moves.map((m) => [m.id, m.to, m.adjusted, m.problem]);

describe('moving the cooks with the dates', () => {
  it('keeps everyone on their weekday: a week later is the same day next week', () => {
    const moves = planShift([cook('ruth', '2026-12-06'), cook('dina', '2026-12-07')], '2026-12-06', board('2026-12-13', '2026-12-18'), today);
    expect(result(moves)).toEqual([
      ['ruth', '2026-12-13', false, false],
      ['dina', '2026-12-14', false, false],
    ]);
  });

  it("Sunday's cook goes to the Sunday in the new dates, whatever the number of days", () => {
    // Board 6–11 moves to 8–13 (+2 days). Sunday 6 -> Sunday 13; Thursday 10 stays on Thursday 10 (not listed).
    const moves = planShift([cook('ruth', '2026-12-06'), cook('miriam', '2026-12-10')], '2026-12-06', board('2026-12-08', '2026-12-13'), today);
    expect(result(moves)).toEqual([['ruth', '2026-12-13', false, false]]);
  });

  it("Friday's cook goes to the Friday in the new dates", () => {
    // Friday 4.12 -> a week later: Friday 11.12.
    const moves = planShift([cook('ruth', '2026-12-04'), cook('dina', '2026-12-06')], '2026-12-04', board('2026-12-11', '2026-12-16'), '2026-12-02');
    expect(result(moves)).toEqual([
      ['ruth', '2026-12-11', false, false],
      ['dina', '2026-12-13', false, false],
    ]);
  });

  it('never moves a meal onto Friday or Shabbat when the weekday is missing', () => {
    // New dates Wednesday 9 – Shabbat 12 (+3 days) have no Sunday: the nearest open weekday is Wednesday 9.
    const moves = planShift([cook('ruth', '2026-12-06')], '2026-12-06', board('2026-12-09', '2026-12-12'), today);
    expect(result(moves)).toEqual([['ruth', '2026-12-09', true, false]]);
    // Wednesday 9 and Thursday 10 taken by cooks who keep their days: Friday 11 and Shabbat 12 are never used -> nowhere.
    const full = planShift(
      [cook('ruth', '2026-12-06'), cook('w', '2026-12-02'), cook('th', '2026-12-03')],
      '2026-12-02', board('2026-12-09', '2026-12-12'), today);
    expect(full.find((m) => m.id === 'ruth')).toMatchObject({ problem: true });
  });

  it('uses the nearest open weekday when that weekday is already taken or closed', () => {
    // Two Sunday cooks, one place: the first takes Sunday 13, the second the nearest open weekday, Monday 14.
    const busy = planShift([cook('a', '2026-12-06'), cook('bb', '2026-12-06')], '2026-12-06', board('2026-12-13', '2026-12-18'), today);
    expect(result(busy)).toEqual([
      ['a', '2026-12-13', false, false],
      ['bb', '2026-12-14', true, false],
    ]);
    const closed = planShift([cook('ruth', '2026-12-07')], '2026-12-06', board('2026-12-13', '2026-12-18', { blockedDates: ['2026-12-14'] }), today);
    // Monday 14 is closed: Sunday 13 and Tuesday 15 are equally near; the earlier one is used.
    expect(result(closed)).toEqual([['ruth', '2026-12-13', true, false]]);
  });

  it('flags a meal that has nowhere to go, and leaves past meals alone', () => {
    const moves = planShift([cook('past', '2026-11-30'), cook('ruth', '2026-12-06')], '2026-11-29', board('2026-12-06', '2026-12-10'), today);
    expect(moves.map((m) => m.id)).toEqual([]); // ruth stays on Sunday 6; the past meal doesn't move
    const stuck = planShift([cook('ruth', '2026-12-06')], '2026-12-06', board('2026-12-11', '2026-12-12'), today);
    expect(stuck[0]).toMatchObject({ id: 'ruth', problem: true });
  });

  it('does nothing when the first day stays the same', () => {
    expect(planShift([cook('ruth', '2026-12-06')], '2026-12-06', board('2026-12-06', '2026-12-20'), today)).toEqual([]);
  });
});
