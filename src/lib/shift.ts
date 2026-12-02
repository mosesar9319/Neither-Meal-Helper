import { addDays, dayOfWeek, diffDays } from './dates';
import type { MealSlot, Signup } from './types';

/**
 * When an admin moves a board's dates, the cooks move with them (owner's request, 2026-12-02):
 * every upcoming meal moves by the same number of days as the first day. If the new day is Shabbat,
 * the meal goes to the Sunday after, or else the Thursday before; a closed holiday goes to the nearest
 * open day. A meal that can't be placed is still moved by the same number of days and reported, so
 * the admin can fix it.
 */
export interface ShiftBoard {
  startDate: string;
  endDate: string;
  slots: MealSlot[];
  perSlot: number;
  blockedDates: string[];
}

export interface ShiftMove {
  id: string;
  name: string;
  slot: MealSlot;
  from: string;
  to: string;
  /** Moved off Shabbat or a closed day to another day. */
  adjusted: boolean;
  /** No open day with room was found; it lands on `to` anyway and needs the admin's attention. */
  problem: boolean;
}

export function planShift(signups: Signup[], oldStart: string, board: ShiftBoard, today: string): ShiftMove[] {
  const delta = diffDays(oldStart, board.startDate);
  if (delta === 0) return [];
  const upcoming = signups.filter((s) => s.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const moving = new Set(upcoming.map((s) => s.id));
  // Places already taken: meals that don't move (past ones) keep theirs; moved ones claim theirs as we go.
  const taken = new Map<string, number>();
  const key = (date: string, slot: MealSlot) => `${date}|${slot}`;
  const take = (date: string, slot: MealSlot) => taken.set(key(date, slot), (taken.get(key(date, slot)) ?? 0) + 1);
  for (const s of signups) if (!moving.has(s.id)) take(s.date, s.slot);

  const closed = new Set(board.blockedDates);
  const fits = (date: string, slot: MealSlot) =>
    date >= board.startDate &&
    date <= board.endDate &&
    date >= today &&
    !closed.has(date) &&
    dayOfWeek(date) !== 6 &&
    board.slots.includes(slot) &&
    (taken.get(key(date, slot)) ?? 0) < board.perSlot;

  return upcoming.map((s) => {
    const target = addDays(s.date, delta);
    let to = target;
    let adjusted = false;
    let problem = false;
    if (!fits(target, s.slot)) {
      const shabbat = dayOfWeek(target) === 6;
      // Shabbat: the Sunday after, else the Thursday before. A closed weekday: the nearest open day.
      const candidates = shabbat ? [1, -2] : [1, -1, 2, -2, 3, -3];
      // (Also used when the day is open but full or outside the new dates.)
      const found = candidates.map((n) => addDays(target, n)).find((d) => fits(d, s.slot));
      if (found) {
        to = found;
        adjusted = true;
      } else {
        problem = true;
      }
    }
    take(to, s.slot);
    return { id: s.id, name: s.name, slot: s.slot, from: s.date, to, adjusted, problem };
  });
}
