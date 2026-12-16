import type {
  AppSettings,
  PlannedItem,
  RecurringRule,
  Transaction,
} from '../types/finance';
import {
  addDays,
  isInSchoolTerm,
  isSchoolDay,
  toDateKey,
} from './calendar';

/**
 * Recurring rules -> expected planned items -> real transactions.
 * Planned items never change real balances until they are confirmed.
 */

export function makePlannedItemId(ruleId: string, dateKey: string): string {
  return `${ruleId}:${dateKey}`;
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function matchesDayOfMonth(date: Date, dayOfMonth: number | undefined): boolean {
  if (dayOfMonth === undefined) return false;
  const clamped = Math.min(dayOfMonth, daysInMonth(date.getFullYear(), date.getMonth()));
  return date.getDate() === clamped;
}

function monthsBetween(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

/** Oldest date first; same date ordered by id. */
function byDateThenId(a: PlannedItem, b: PlannedItem): number {
  return a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date);
}

/** True when a rule lands on this local date. */
export function ruleMatchesDate(
  rule: RecurringRule,
  date: Date,
  settings: Pick<AppSettings, 'terms' | 'holidays'>,
): boolean {
  switch (rule.frequency) {
    case 'weekly': {
      if (date.getDay() !== (rule.weekday ?? 0)) return false;
      if (rule.schoolOnly && !isInSchoolTerm(date, settings.terms)) return false;
      return true;
    }
    case 'monthly':
      return matchesDayOfMonth(date, rule.dayOfMonth);
    case 'every-months': {
      const every = rule.everyMonths ?? 1;
      if (every <= 0) return false;
      if (!matchesDayOfMonth(date, rule.dayOfMonth)) return false;
      if (!rule.createdAt) return true;
      const anchor = new Date(rule.createdAt);
      const diff = monthsBetween(anchor, date);
      return diff >= 0 && diff % every === 0;
    }
    case 'yearly': {
      if (rule.month === undefined) return false;
      if (date.getMonth() + 1 !== rule.month) return false;
      return matchesDayOfMonth(date, rule.dayOfMonth ?? 1);
    }
    case 'school-day':
      return isSchoolDay(date, settings.terms, settings.holidays);
    default:
      return false;
  }
}

/**
 * Deterministic planned items from `fromDate` to `toDate` (inclusive).
 * - Skips disabled rules and optional plan rules.
 * - Item ids are `${ruleId}:${YYYY-MM-DD}`, so merging never duplicates.
 */
export function generatePlannedItems(
  rules: RecurringRule[],
  fromDate: Date,
  toDate: Date,
  settings: Pick<AppSettings, 'terms' | 'holidays'>,
): PlannedItem[] {
  const start = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const end = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
  if (start.getTime() > end.getTime()) return [];

  const activeRules = rules
    .filter((rule) => rule.enabled && !rule.optional)
    .sort((a, b) => a.id.localeCompare(b.id));

  const items: PlannedItem[] = [];
  for (let day = start; day.getTime() <= end.getTime(); day = addDays(day, 1)) {
    const dateKey = toDateKey(day);
    for (const rule of activeRules) {
      if (!ruleMatchesDate(rule, day, settings)) continue;
      items.push({
        id: makePlannedItemId(rule.id, dateKey),
        ruleId: rule.id,
        date: dateKey,
        status: 'pending',
      });
    }
  }
  return items;
}

/**
 * Add generated items that do not exist yet. Existing items keep their status
 * (confirmed/skipped), so reloading never resets or doubles anything.
 */
export function mergePlannedItems(
  existing: PlannedItem[],
  generated: PlannedItem[],
): PlannedItem[] {
  const byId = new Map<string, PlannedItem>();
  for (const item of existing) byId.set(item.id, item);
  for (const item of generated) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  return [...byId.values()].sort(byDateThenId);
}

/**
 * Recompute pending items from `fromDate` to `toDate` with the current rules.
 * Resolved items and earlier pending items (overdue) stay as they are.
 */
export function refreshPendingItems(
  existing: PlannedItem[],
  rules: RecurringRule[],
  fromDate: Date,
  toDate: Date,
  settings: Pick<AppSettings, 'terms' | 'holidays'>,
): PlannedItem[] {
  const fromKey = toDateKey(fromDate);
  const kept = existing.filter((item) => item.date < fromKey || item.status !== 'pending');
  return mergePlannedItems(kept, generatePlannedItems(rules, fromDate, toDate, settings));
}

/** Pending items whose date is before today (local date key). */
export function getOverdueItems(items: PlannedItem[], todayKey: string): PlannedItem[] {
  return items
    .filter((item) => item.status === 'pending' && item.date < todayKey)
    .sort(byDateThenId);
}

/** All items for one date, any status. */
export function getItemsForDate(items: PlannedItem[], dateKey: string): PlannedItem[] {
  return items
    .filter((item) => item.date === dateKey)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Pending items for exactly today (local date key). */
export function getTodayItems(items: PlannedItem[], todayKey: string): PlannedItem[] {
  return items
    .filter((item) => item.status === 'pending' && item.date === todayKey)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Confirm a pending item: build the real transaction and mark the item confirmed.
 * `occurredAt` is local noon on the planned date, so the local date stays the same.
 */
export function confirmPlannedItem(
  item: PlannedItem,
  rule: RecurringRule,
  transactionId: string,
  confirmedAt: string = new Date().toISOString(),
): { item: PlannedItem; transaction: Transaction } {
  if (item.status !== 'pending') {
    throw new Error('Only pending planned items can be confirmed.');
  }
  if (item.ruleId !== rule.id) {
    throw new Error('The rule does not match this planned item.');
  }
  const [year, month, day] = item.date.split('-').map(Number);
  const occurredAt = new Date(year, month - 1, day, 12, 0, 0).toISOString();
  const transaction: Transaction = {
    id: transactionId,
    type: rule.type,
    amountMinor: rule.amountMinor,
    accountId: rule.accountId,
    categoryId: rule.categoryId,
    note: rule.name,
    occurredAt,
    createdAt: confirmedAt,
  };
  return {
    item: { ...item, status: 'confirmed', transactionId },
    transaction,
  };
}

/** Skip a pending item: no transaction is created. */
export function skipPlannedItem(item: PlannedItem): PlannedItem {
  if (item.status !== 'pending') {
    throw new Error('Only pending planned items can be skipped.');
  }
  return { ...item, status: 'skipped' };
}
