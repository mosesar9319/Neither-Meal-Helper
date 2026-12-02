import { addDays, dayOfWeek, diffDays } from './dates';
import type { MealSlot, Signup } from './types';

/**
 * When an admin moves a board's dates, the cooks move with them (owner's request, 2026-12-02):
 * everyone keeps their weekday — Sunday's cook goes to the Sunday in the new dates, Monday's to the Monday,
 * Friday's to the Friday, and so on (the one closest to "the same number of days later"). If that weekday has
 * no open place in the new dates, the meal goes to the nearest open day that isn't Friday or Shabbat, and is
 * marked; if there's nowhere at all, it's reported so the admin can fix it.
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
  /** Couldn't keep the weekday (no open place on it in the new dates), so it moved to another day. */
  adjusted: boolean;
  /** No open day with room was found; it needs the admin's attention (it's only moved if `to` is in the new dates). */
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
  const isWeekend = (date: string) => dayOfWeek(date) === 5 || dayOfWeek(date) === 6;
  const fits = (date: string, slot: MealSlot) =>
    date >= board.startDate &&
    date <= board.endDate &&
    date >= today &&
    !closed.has(date) &&
    board.slots.includes(slot) &&
    (taken.get(key(date, slot)) ?? 0) < board.perSlot;
  const span = diffDays(board.startDate, board.endDate);
  const byCloseness = (target: string) => (a: string, b: string) =>
    Math.abs(diffDays(target, a)) - Math.abs(diffDays(target, b)) || a.localeCompare(b);

  return upcoming.map((s) => {
    const target = addDays(s.date, delta);
    const days = Array.from({ length: span + 1 }, (_, i) => addDays(board.startDate, i));
    // The same weekday in the new dates, closest to "the same number of days later".
    const sameWeekday = days.filter((d) => dayOfWeek(d) === dayOfWeek(s.date)).sort(byCloseness(target));
    let to = sameWeekday.find((d) => fits(d, s.slot));
    let adjusted = false;
    let problem = false;
    if (!to) {
      // No open place on that weekday: the nearest open day that isn't Friday or Shabbat.
      to = days.filter((d) => !isWeekend(d)).sort(byCloseness(target)).find((d) => fits(d, s.slot));
      adjusted = !!to;
    }
    if (!to) {
      to = sameWeekday[0] ?? target;
      problem = true;
    }
    take(to, s.slot);
    return { id: s.id, name: s.name, slot: s.slot, from: s.date, to, adjusted, problem };
  }).filter((m) => m.to !== m.from); // someone whose day stays the same isn't listed as moving
}
