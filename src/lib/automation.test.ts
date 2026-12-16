import { describe, expect, it } from 'vitest';
import type { Account, RecurringRule } from '../types/finance';
import { createDefaultAccounts } from './storage';
import { createDefaultRules, createDefaultSettings } from './migrate';
import { parseDateKey, toDateKey } from './calendar';
import { getAccountBalances } from './calculations';
import {
  confirmPlannedItem,
  generatePlannedItems,
  getOverdueItems,
  getTodayItems,
  mergePlannedItems,
  skipPlannedItem,
} from './automation';

const NOW = '2026-12-01T04:00:00.000Z';
const accounts: Account[] = createDefaultAccounts(NOW);
const rules: RecurringRule[] = createDefaultRules(NOW, accounts);
const settings = createDefaultSettings(NOW, accounts);

function ruleById(id: string): RecurringRule {
  const found = rules.find((rule) => rule.id === id);
  if (!found) throw new Error(`Missing rule ${id}`);
  return found;
}

function range(fromKey: string, toKey: string) {
  return generatePlannedItems(rules, parseDateKey(fromKey), parseDateKey(toKey), settings);
}

describe('generatePlannedItems', () => {
  it('generates the 12 expected items for a normal school week (Dec 7–13 2026)', () => {
    const items = range('2026-12-07', '2026-12-13');
    const ids = items.map((item) => item.id);
    expect(ids).toEqual([
      'rule-school-food:2026-12-07',
      'rule-transport:2026-12-07',
      'rule-school-food:2026-12-08',
      'rule-transport:2026-12-08',
      'rule-school-food:2026-12-09',
      'rule-transport:2026-12-09',
      'rule-school-food:2026-12-10',
      'rule-transport:2026-12-10',
      'rule-school-food:2026-12-11',
      'rule-transport:2026-12-11',
      'rule-allowance:2026-12-13',
      'rule-load:2026-12-13',
    ]);
    expect(items).toHaveLength(12);
    expect(items.every((item) => item.status === 'pending')).toBe(true);
    expect(items.every((item) => item.transactionId === undefined)).toBe(true);
  });

  it('puts allowance only on a Sunday that is inside the school term', () => {
    // Dec 13 (Sunday) is inside term 1. Dec 20 (Sunday) is after Dec 18 → no allowance.
    const before = range('2026-12-13', '2026-12-13');
    const after = range('2026-12-20', '2026-12-20');
    expect(before.map((item) => item.id)).toContain('rule-allowance:2026-12-13');
    expect(after.map((item) => item.id)).toEqual(['rule-load:2026-12-20']);
  });

  it('stops transport and food on Dec 19 and during the break', () => {
    const items = range('2026-12-14', '2026-12-20');
    const ids = items.map((item) => item.id);
    // Mon 14 – Fri 18: 5 days x 2 school-day rules = 10; Sun 20: load only = 1.
    expect(items).toHaveLength(11);
    expect(ids).toContain('rule-transport:2026-12-18');
    expect(ids).toContain('rule-school-food:2026-12-18');
    expect(ids).not.toContain('rule-transport:2026-12-19');
    expect(ids).not.toContain('rule-school-food:2026-12-19');
    expect(ids.filter((id) => id.includes('rule-allowance'))).toEqual([]);

    const breakDays = range('2026-12-21', '2026-12-27');
    // Only load on Sunday Dec 27. No allowance (not in term), no school-day items.
    expect(breakDays.map((item) => item.id)).toEqual(['rule-load:2026-12-27']);
  });

  it('starts school-day items again on Jan 11 2027 and never in summer', () => {
    expect(range('2027-01-10', '2027-01-11').map((item) => item.id)).toEqual([
      'rule-load:2027-01-10',
      'rule-school-food:2027-01-11',
      'rule-transport:2027-01-11',
    ]);
    // June 2027: summer. Only the year-round rules appear: AI on the 1st and weekly load.
    // No allowance and no school-day items.
    const summer = range('2027-06-01', '2027-06-30');
    expect(summer.map((item) => item.id)).toEqual([
      'rule-ai:2027-06-01',
      'rule-load:2027-06-06',
      'rule-load:2027-06-13',
      'rule-load:2027-06-20',
      'rule-load:2027-06-27',
    ]);
  });

  it('generates the AI subscription on the 1st of the month, year-round', () => {
    const items = range('2027-01-01', '2027-01-01');
    expect(items.map((item) => item.id)).toEqual(['rule-ai:2027-01-01']);
    const summerAi = range('2027-06-01', '2027-06-01');
    expect(summerAi.map((item) => item.id)).toEqual(['rule-ai:2027-06-01']);
  });

  it('skips optional plan rules by default', () => {
    const items = range('2026-12-14', '2026-12-20');
    const ruleIds = new Set(items.map((item) => item.ruleId));
    for (const optional of [
      'rule-online-shopping',
      'rule-hangout',
      'rule-study-snacks',
      'rule-malls',
      'rule-finals-hangout',
      'rule-games',
      'rule-holiday',
    ]) {
      expect(ruleIds.has(optional)).toBe(false);
    }
  });

  it('skips disabled rules', () => {
    const disabled = rules.map((rule) =>
      rule.id === 'rule-load' ? { ...rule, enabled: false } : rule,
    );
    const items = generatePlannedItems(
      disabled,
      parseDateKey('2026-12-13'),
      parseDateKey('2026-12-13'),
      settings,
    );
    expect(items.map((item) => item.id)).toEqual(['rule-allowance:2026-12-13']);
  });

  it('generates an enabled every-3-months optional rule only in anchor months', () => {
    const malls = rules.find((rule) => rule.id === 'rule-malls');
    if (!malls) throw new Error('Missing rule-malls');
    const enabledMalls: RecurringRule = { ...malls, optional: false, createdAt: NOW };
    const items = generatePlannedItems(
      [enabledMalls],
      parseDateKey('2026-12-01'),
      parseDateKey('2027-03-31'),
      settings,
    );
    const dates = items.map((item) => item.date);
    // createdAt is Dec 2026 → Dec, Mar, Jun, Sep.
    expect(dates).toEqual(['2026-12-15', '2027-03-15']);
  });

  it('returns an empty list when the range is reversed', () => {
    expect(range('2026-12-20', '2026-12-13')).toEqual([]);
  });

  it('clamps day 31 to the last day of a short month', () => {
    const monthly: RecurringRule = {
      ...ruleById('rule-ai'),
      id: 'rule-month-end',
      dayOfMonth: 31,
    };
    const items = generatePlannedItems(
      [monthly],
      parseDateKey('2027-02-01'),
      parseDateKey('2027-02-28'),
      settings,
    );
    expect(items.map((item) => item.id)).toEqual(['rule-month-end:2027-02-28']);
  });
});

describe('mergePlannedItems (no duplicates on reload)', () => {
  it('does not add the same item twice', () => {
    const generated = range('2026-12-07', '2026-12-20');
    const firstMerge = mergePlannedItems([], generated);
    const secondMerge = mergePlannedItems(firstMerge, range('2026-12-07', '2026-12-20'));
    expect(secondMerge).toHaveLength(firstMerge.length);
    expect(new Set(secondMerge.map((item) => item.id)).size).toBe(secondMerge.length);
  });

  it('keeps existing confirmed or skipped status when the range is generated again', () => {
    const generated = range('2026-12-13', '2026-12-13');
    const allowance = generated.find((item) => item.id === 'rule-allowance:2026-12-13');
    const load = generated.find((item) => item.id === 'rule-load:2026-12-13');
    if (!allowance || !load) throw new Error('Missing expected items');

    const merged = mergePlannedItems(
      [skipPlannedItem(load), confirmPlannedItem(allowance, ruleById('rule-allowance'), 'tx-allow').item],
      generated,
    );
    expect(merged.find((item) => item.id === 'rule-load:2026-12-13')?.status).toBe('skipped');
    expect(merged.find((item) => item.id === 'rule-allowance:2026-12-13')?.status).toBe('confirmed');
    expect(merged.find((item) => item.id === 'rule-allowance:2026-12-13')?.transactionId).toBe('tx-allow');
    expect(merged).toHaveLength(2);
  });

  it('sorts merged items by date and then id', () => {
    const merged = mergePlannedItems([], range('2026-12-07', '2026-12-13'));
    expect(merged.map((item) => item.date)).toEqual([...merged.map((item) => item.date)].sort());
  });
});

describe('confirmPlannedItem and skipPlannedItem', () => {
  it('confirm turns an allowance item into a real income transaction', () => {
    const item = range('2026-12-13', '2026-12-13').find(
      (entry) => entry.id === 'rule-allowance:2026-12-13',
    );
    if (!item) throw new Error('Missing allowance item');

    const result = confirmPlannedItem(
      item,
      ruleById('rule-allowance'),
      'tx-allow',
      '2026-12-13T04:00:00.000Z',
    );

    expect(result.item).toEqual({
      ...item,
      status: 'confirmed',
      transactionId: 'tx-allow',
    });
    expect(result.transaction).toEqual({
      id: 'tx-allow',
      type: 'income',
      amountMinor: 100_000,
      accountId: 'acc-cash',
      categoryId: 'cat-allowance',
      note: 'Allowance',
      occurredAt: result.transaction.occurredAt,
      createdAt: '2026-12-13T04:00:00.000Z',
    });
    // The real transaction lands on the planned local date.
    expect(toDateKey(new Date(result.transaction.occurredAt))).toBe('2026-12-13');
  });

  it('confirm of a school-day expense creates an expense from the right account', () => {
    const item = range('2026-12-14', '2026-12-14').find(
      (entry) => entry.id === 'rule-transport:2026-12-14',
    );
    if (!item) throw new Error('Missing transport item');
    const { transaction } = confirmPlannedItem(item, ruleById('rule-transport'), 'tx-transport');
    expect(transaction.type).toBe('expense');
    expect(transaction.amountMinor).toBe(10_000);
    expect(transaction.accountId).toBe('acc-cash');
    expect(transaction.categoryId).toBe('cat-transport');
    expect(toDateKey(new Date(transaction.occurredAt))).toBe('2026-12-14');
  });

  it('confirmed items change real balances; pending and skipped items do not', () => {
    const items = range('2026-12-07', '2026-12-13');
    const allowance = items.find((item) => item.id === 'rule-allowance:2026-12-13');
    const load = items.find((item) => item.id === 'rule-load:2026-12-13');
    if (!allowance || !load) throw new Error('Missing expected items');

    expect(getAccountBalances(accounts, [])).toEqual({
      'acc-cash': 0,
      'acc-bank': 0,
      'acc-ewallet': 0,
    });

    const confirmed = confirmPlannedItem(allowance, ruleById('rule-allowance'), 'tx-allow');
    const skipped = skipPlannedItem(load);
    expect(skipped).toEqual({ ...load, status: 'skipped' });
    expect(skipped.transactionId).toBeUndefined();

    const balances = getAccountBalances(accounts, [confirmed.transaction]);
    expect(balances['acc-cash']).toBe(100_000);
    expect(balances['acc-ewallet']).toBe(0);
  });

  it('refuses to confirm or skip an item that is not pending', () => {
    const item = range('2026-12-13', '2026-12-13').find(
      (entry) => entry.id === 'rule-allowance:2026-12-13',
    );
    if (!item) throw new Error('Missing allowance item');
    const confirmed = confirmPlannedItem(item, ruleById('rule-allowance'), 'tx-allow').item;

    expect(() => confirmPlannedItem(confirmed, ruleById('rule-allowance'), 'tx-2')).toThrow();
    expect(() => skipPlannedItem(confirmed)).toThrow();
    expect(() => skipPlannedItem(skipPlannedItem(item))).toThrow();
  });

  it('refuses to confirm an item with the wrong rule', () => {
    const item = range('2026-12-13', '2026-12-13').find(
      (entry) => entry.id === 'rule-allowance:2026-12-13',
    );
    if (!item) throw new Error('Missing allowance item');
    expect(() => confirmPlannedItem(item, ruleById('rule-load'), 'tx-bad')).toThrow();
  });
});

describe('getOverdueItems and getTodayItems', () => {
  const items = range('2026-12-07', '2026-12-20');
  const allowance = items.find((item) => item.id === 'rule-allowance:2026-12-13');
  if (!allowance) throw new Error('Missing allowance item');
  const confirmed = confirmPlannedItem(allowance, ruleById('rule-allowance'), 'tx-allow').item;
  const withConfirmed = items.map((item) => (item.id === confirmed.id ? confirmed : item));

  it('lists pending items before today as overdue', () => {
    const overdue = getOverdueItems(withConfirmed, '2026-12-15');
    expect(overdue.map((item) => item.date)).toEqual([
      '2026-12-07', '2026-12-07', '2026-12-08', '2026-12-08',
      '2026-12-09', '2026-12-09', '2026-12-10', '2026-12-10',
      '2026-12-11', '2026-12-11', '2026-12-13',
      '2026-12-14', '2026-12-14',
    ]);
    // The confirmed allowance (Dec 13) is not in the overdue list.
    expect(overdue.some((item) => item.id === confirmed.id)).toBe(false);
    // Today's items are not overdue.
    expect(overdue.some((item) => item.date === '2026-12-15')).toBe(false);
  });

  it('lists pending items for today only', () => {
    expect(getTodayItems(withConfirmed, '2026-12-16').map((item) => item.id)).toEqual([
      'rule-school-food:2026-12-16',
      'rule-transport:2026-12-16',
    ]);
    expect(getTodayItems(withConfirmed, '2026-12-07').map((item) => item.id)).toEqual([
      'rule-school-food:2026-12-07',
      'rule-transport:2026-12-07',
    ]);
  });
});
