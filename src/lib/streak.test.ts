import { describe, expect, it } from 'vitest';
import type { PlannedItem, Transaction } from '../types/finance';
import { getCheckStreak, getOnPlanDaysInMonth, isDayChecked } from './streak';

function item(id: string, date: string, status: PlannedItem['status']): PlannedItem {
  return { id, ruleId: id.split(':')[0], date, status };
}

function expense(amountMinor: number, year: number, month: number, day: number): Transaction {
  const occurredAt = new Date(year, month - 1, day, 12, 0, 0).toISOString();
  return {
    id: `tx-${amountMinor}-${day}`,
    type: 'expense',
    amountMinor,
    accountId: 'acc-cash',
    categoryId: 'cat-food',
    occurredAt,
    createdAt: occurredAt,
  };
}

describe('isDayChecked', () => {
  it('needs items and no pending item', () => {
    const items = [
      item('rule-food:2026-12-16', '2026-12-16', 'confirmed'),
      item('rule-transport:2026-12-16', '2026-12-16', 'skipped'),
    ];
    expect(isDayChecked(items, '2026-12-16')).toBe(true);
    expect(isDayChecked(items, '2026-12-15')).toBe(false);
    expect(isDayChecked([{ ...items[0], status: 'pending' }], '2026-12-16')).toBe(false);
  });
});

describe('getCheckStreak', () => {
  it('counts today and earlier checked days, skipping empty days', () => {
    const items = [
      item('rule-food:2026-12-16', '2026-12-16', 'confirmed'),
      // Dec 15 has no items (skipped over).
      item('rule-food:2026-12-14', '2026-12-14', 'confirmed'),
      item('rule-food:2026-12-13', '2026-12-13', 'skipped'),
      item('rule-food:2026-12-12', '2026-12-12', 'pending'),
    ];
    expect(getCheckStreak(items, '2026-12-16')).toBe(3);
  });

  it('starts from yesterday when today is still open', () => {
    const items = [
      item('rule-food:2026-12-16', '2026-12-16', 'pending'),
      item('rule-food:2026-12-15', '2026-12-15', 'confirmed'),
    ];
    expect(getCheckStreak(items, '2026-12-16')).toBe(1);
    expect(getCheckStreak(items, '2026-12-15')).toBe(1);
  });

  it('is zero when there are no checked days', () => {
    expect(getCheckStreak([], '2026-12-16')).toBe(0);
    expect(getCheckStreak([item('rule-food:2026-12-16', '2026-12-16', 'pending')], '2026-12-16')).toBe(0);
  });
});

describe('getOnPlanDaysInMonth', () => {
  const rules = [
    {
      id: 'rule-food',
      name: 'School food',
      type: 'expense' as const,
      amountMinor: 5_000,
      accountId: 'acc-cash',
      categoryId: 'cat-food',
      frequency: 'school-day' as const,
      optional: false,
      enabled: true,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];

  it('counts checked days whose real spending stays within expected spending', () => {
    const items = [
      item('rule-food:2026-12-14', '2026-12-14', 'confirmed'),
      item('rule-food:2026-12-15', '2026-12-15', 'confirmed'),
      item('rule-food:2026-12-16', '2026-12-16', 'pending'),
    ];
    const transactions = [
      expense(5_000, 2026, 12, 14),
      expense(7_500, 2026, 12, 15),
      expense(1_000, 2026, 11, 30),
    ];
    // Dec 14 is on plan (5000 <= 5000). Dec 15 is over (7500 > 5000).
    // Dec 16 is pending. November spending is ignored.
    expect(getOnPlanDaysInMonth(items, rules, transactions, '2026-12')).toBe(1);
  });
});
