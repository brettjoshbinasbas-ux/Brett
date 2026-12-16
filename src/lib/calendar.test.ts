import { describe, expect, it } from 'vitest';
import { createDefaultTerms } from './migrate';
import {
  addDays,
  eachDay,
  getSchoolDaysInRange,
  getWeekStart,
  isHoliday,
  isInSchoolTerm,
  isSchoolDay,
  parseDateKey,
  toDateKey,
} from './calendar';

const terms = createDefaultTerms();
const noHolidays: never[] = [];

describe('toDateKey', () => {
  it('uses the local calendar day, not the UTC day', () => {
    expect(toDateKey(new Date(2026, 11, 18, 23, 30))).toBe('2026-12-18');
    expect(toDateKey(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });

  it('pads single-digit months and days', () => {
    expect(toDateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
  });

  it('round-trips through parseDateKey', () => {
    const date = parseDateKey('2027-01-11');
    expect(date.getFullYear()).toBe(2027);
    expect(date.getMonth()).toBe(0);
    expect(date.getDate()).toBe(11);
    expect(toDateKey(date)).toBe('2027-01-11');
  });
});

describe('addDays, eachDay, getWeekStart', () => {
  it('crosses month and year boundaries', () => {
    expect(toDateKey(addDays(parseDateKey('2026-12-31'), 1))).toBe('2027-01-01');
    expect(toDateKey(addDays(parseDateKey('2027-01-01'), -1))).toBe('2026-12-31');
  });

  it('lists every day in an inclusive range', () => {
    const days = eachDay(parseDateKey('2026-12-18'), parseDateKey('2026-12-21'));
    expect(days.map(toDateKey)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21']);
    expect(eachDay(parseDateKey('2026-12-21'), parseDateKey('2026-12-18'))).toEqual([]);
  });

  it('finds Sunday as the week start', () => {
    // Dec 16 2026 is Wednesday; Dec 13 is Sunday.
    expect(toDateKey(getWeekStart(new Date(2026, 11, 16)))).toBe('2026-12-13');
    expect(toDateKey(getWeekStart(new Date(2026, 11, 13)))).toBe('2026-12-13');
    expect(toDateKey(getWeekStart(new Date(2026, 11, 19)))).toBe('2026-12-13');
  });
});

describe('school calendar', () => {
  it('treats Dec 18 2026 (Friday) as a school day: last day of term 1', () => {
    const day = new Date(2026, 11, 18);
    expect(isInSchoolTerm(day, terms)).toBe(true);
    expect(isSchoolDay(day, terms, noHolidays)).toBe(true);
  });

  it('treats Dec 19 2026 (Saturday) as not a school day, and not in term', () => {
    // Term 1 ends on Dec 18, so Dec 19 is outside the term and also a Saturday.
    expect(isInSchoolTerm(new Date(2026, 11, 19), terms)).toBe(false);
    expect(isSchoolDay(new Date(2026, 11, 19), terms, noHolidays)).toBe(false);
  });

  it('treats a Saturday inside the term as no school', () => {
    const saturday = new Date(2026, 11, 12);
    expect(isInSchoolTerm(saturday, terms)).toBe(true);
    expect(isSchoolDay(saturday, terms, noHolidays)).toBe(false);
  });

  it('treats Dec 19 onward and the Christmas break as no school', () => {
    expect(isInSchoolTerm(new Date(2026, 11, 19), terms)).toBe(false);
    expect(isSchoolDay(new Date(2026, 11, 21), terms, noHolidays)).toBe(false);
    expect(isSchoolDay(new Date(2026, 11, 31), terms, noHolidays)).toBe(false);
  });

  it('treats Jan 11 2027 (Monday) as a school day: start of term 2', () => {
    const day = new Date(2027, 0, 11);
    expect(isInSchoolTerm(day, terms)).toBe(true);
    expect(isSchoolDay(day, terms, noHolidays)).toBe(true);
  });

  it('treats the weekend before Jan 11 as no school', () => {
    expect(isInSchoolTerm(new Date(2027, 0, 10), terms)).toBe(false);
    expect(isSchoolDay(new Date(2027, 0, 10), terms, noHolidays)).toBe(false);
  });

  it('treats summer (after May 29 2027) as no school', () => {
    expect(isInSchoolTerm(new Date(2027, 4, 28), terms)).toBe(true);
    expect(isSchoolDay(new Date(2027, 4, 28), terms, noHolidays)).toBe(true);
    expect(isInSchoolTerm(new Date(2027, 5, 1), terms)).toBe(false);
    expect(isSchoolDay(new Date(2027, 5, 1), terms, noHolidays)).toBe(false);
  });

  it('excludes holidays from school days', () => {
    const holidays = [{ id: 'h-1', date: '2026-12-18', name: 'Test holiday' }];
    expect(isHoliday(new Date(2026, 11, 18), holidays)).toBe(true);
    expect(isSchoolDay(new Date(2026, 11, 18), terms, holidays)).toBe(false);
    expect(isSchoolDay(new Date(2026, 11, 17), terms, holidays)).toBe(true);
  });

  it('counts 100 school days in term 1 of 2026 (Aug 3 to Dec 18)', () => {
    expect(getSchoolDaysInRange(new Date(2026, 7, 3), new Date(2026, 11, 18), terms, noHolidays)).toBe(100);
  });

  it('counts 99 school days when one holiday is added', () => {
    const holidays = [{ id: 'h-1', date: '2026-12-18', name: 'Test holiday' }];
    expect(getSchoolDaysInRange(new Date(2026, 7, 3), new Date(2026, 11, 18), terms, holidays)).toBe(99);
  });
});
