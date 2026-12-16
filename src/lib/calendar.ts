import type { Holiday, SchoolTerm } from '../types/finance';

/**
 * Local-date calendar helpers.
 * Date keys are local `YYYY-MM-DD` strings. They sort and compare as text.
 */

/** Local date key, e.g. "2026-12-18". */
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Local midnight for a date key. */
export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** New date shifted by whole days (keeps local time-of-day fields). */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Local midnight of the week start. `weekStartsOn` 0 = Sunday (default). */
export function getWeekStart(date: Date, weekStartsOn = 0): Date {
  const diff = (date.getDay() - weekStartsOn + 7) % 7;
  return addDays(date, -diff);
}

/** Every local day from `from` to `to`, inclusive. Empty if `from` is after `to`. */
export function eachDay(from: Date, to: Date): Date[] {
  const days: Date[] = [];
  let current = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  while (current.getTime() <= end.getTime()) {
    days.push(current);
    current = addDays(current, 1);
  }
  return days;
}

/** True when the date key is inside any term (inclusive bounds). */
export function isKeyInSchoolTerm(key: string, terms: SchoolTerm[]): boolean {
  return terms.some((term) => key >= term.start && key <= term.end);
}

export function isInSchoolTerm(date: Date, terms: SchoolTerm[]): boolean {
  return isKeyInSchoolTerm(toDateKey(date), terms);
}

export function isHoliday(date: Date, holidays: Holiday[]): boolean {
  const key = toDateKey(date);
  return holidays.some((holiday) => holiday.date === key);
}

/** Monday–Friday, inside a term, and not on the holiday list. */
export function isSchoolDay(date: Date, terms: SchoolTerm[], holidays: Holiday[]): boolean {
  const weekday = date.getDay();
  if (weekday === 0 || weekday === 6) return false;
  return isInSchoolTerm(date, terms) && !isHoliday(date, holidays);
}

/** Count of school days from `start` to `end`, inclusive. */
export function getSchoolDaysInRange(
  start: Date,
  end: Date,
  terms: SchoolTerm[],
  holidays: Holiday[],
): number {
  return eachDay(start, end).filter((day) => isSchoolDay(day, terms, holidays)).length;
}
