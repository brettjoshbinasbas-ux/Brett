import type { PlannedItem, RecurringRule, Transaction } from '../types/finance';
import { addDays, parseDateKey, toDateKey } from './calendar';
import { getMonthKey } from './calculations';

/**
 * Small, honest progress helpers.
 * A streak only counts days where the planned items were checked. It never
 * hides real overspending: an on-plan day also needs real spending to stay
 * within what was expected for that day.
 */

function itemsByDate(items: PlannedItem[]): Map<string, PlannedItem[]> {
  const map = new Map<string, PlannedItem[]>();
  for (const item of items) {
    const list = map.get(item.date);
    if (list) list.push(item);
    else map.set(item.date, [item]);
  }
  return map;
}

/** True when the day has at least one planned item and none are pending. */
export function isDayChecked(items: PlannedItem[], dateKey: string): boolean {
  let hasItems = false;
  for (const item of items) {
    if (item.date !== dateKey) continue;
    hasItems = true;
    if (item.status === 'pending') return false;
  }
  return hasItems;
}

/**
 * Consecutive checked days going back from `todayKey`.
 * Days with no expected items are skipped (weekends and breaks do not break it).
 * If today is still open (has pending items), the streak starts from yesterday.
 */
export function getCheckStreak(items: PlannedItem[], todayKey: string): number {
  const byDate = itemsByDate(items);
  let streak = 0;
  let day = parseDateKey(todayKey);

  for (let i = 0; i < 366; i++) {
    const key = toDateKey(day);
    const list = byDate.get(key);
    if (list && list.length > 0) {
      const checked = list.every((item) => item.status !== 'pending');
      if (!checked) {
        if (i === 0) {
          day = addDays(day, -1);
          continue;
        }
        break;
      }
      streak++;
    }
    day = addDays(day, -1);
  }
  return streak;
}

/**
 * On-plan days in a month: every expected item for that day is checked, and
 * real expenses on that day are not more than the expected expenses.
 */
export function getOnPlanDaysInMonth(
  items: PlannedItem[],
  rules: RecurringRule[],
  transactions: Transaction[],
  monthKey: string,
): number {
  const ruleById = new Map(rules.map((rule) => [rule.id, rule]));
  const byDate = itemsByDate(items.filter((item) => item.date.slice(0, 7) === monthKey));

  const spentByDate = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const date = new Date(tx.occurredAt);
    if (getMonthKey(date) !== monthKey) continue;
    const key = toDateKey(date);
    spentByDate.set(key, (spentByDate.get(key) ?? 0) + tx.amountMinor);
  }

  let count = 0;
  for (const [dateKey, list] of byDate) {
    if (list.some((item) => item.status === 'pending')) continue;
    let expected = 0;
    for (const item of list) {
      const rule = ruleById.get(item.ruleId);
      if (rule && rule.type === 'expense') expected += rule.amountMinor;
    }
    if ((spentByDate.get(dateKey) ?? 0) <= expected) count++;
  }
  return count;
}
