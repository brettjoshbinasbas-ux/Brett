import { describe, expect, it } from 'vitest';
import type { Account, RecurringRule } from '../types/finance';
import { createDefaultAccounts } from './storage';
import { createDefaultRules, createDefaultSettings, createDefaultTerms } from './migrate';
import {
  getEstimateRules,
  getEstimates,
  getRuleYearlyMinor,
  toEstimateAmounts,
  type EstimateSummary,
} from './estimates';

const NOW = '2026-12-16T04:00:00.000Z';
const accounts: Account[] = createDefaultAccounts(NOW);
const allRules: RecurringRule[] = createDefaultRules(NOW, accounts);
const enabledRules = allRules.filter((rule) => rule.enabled);
const baseSettings = { terms: createDefaultTerms(), holidays: [] as never[] };

function sumSummaries(summaries: EstimateSummary[]): EstimateSummary {
  const total: EstimateSummary = {
    income: { dailyMinor: 0, weeklyMinor: 0, monthlyMinor: 0, yearlyMinor: 0 },
    expense: { dailyMinor: 0, weeklyMinor: 0, monthlyMinor: 0, yearlyMinor: 0 },
  };
  for (const summary of summaries) {
    for (const kind of ['income', 'expense'] as const) {
      total[kind].dailyMinor += summary[kind].dailyMinor;
      total[kind].weeklyMinor += summary[kind].weeklyMinor;
      total[kind].monthlyMinor += summary[kind].monthlyMinor;
      total[kind].yearlyMinor += summary[kind].yearlyMinor;
    }
  }
  return total;
}

describe('getEstimateRules', () => {
  it('returns only enabled rules', () => {
    const settings = createDefaultSettings(NOW, accounts);
    const withDisabled = {
      ...settings,
      rules: settings.rules.map((rule) =>
        rule.id === 'rule-games' ? { ...rule, enabled: false } : rule,
      ),
    };
    const rules = getEstimateRules(withDisabled);
    expect(rules).toHaveLength(allRules.length - 1);
    expect(rules.some((rule) => rule.id === 'rule-games')).toBe(false);
  });
});

describe('toEstimateAmounts', () => {
  it('derives daily, weekly, and monthly from the yearly total', () => {
    expect(toEstimateAmounts(1_000_000)).toEqual({
      dailyMinor: 2740, // 1,000,000 / 365 = 2739.73
      weeklyMinor: 19231, // 1,000,000 / 52 = 19230.77
      monthlyMinor: 83333, // 1,000,000 / 12 = 83333.33
      yearlyMinor: 1_000_000,
    });
    expect(toEstimateAmounts(0)).toEqual({
      dailyMinor: 0,
      weeklyMinor: 0,
      monthlyMinor: 0,
      yearlyMinor: 0,
    });
  });
});

describe('getRuleYearlyMinor (calendar year 2026)', () => {
  const rule = (id: string) => {
    const found = allRules.find((item) => item.id === id);
    if (!found) throw new Error(`Missing rule ${id}`);
    return found;
  };

  it('counts allowance only on Sundays inside the school term', () => {
    // Term 1 2026: Aug 3 – Dec 18. Sundays inside: 19 (Aug 9 … Dec 13).
    expect(getRuleYearlyMinor(rule('rule-allowance'), 2026, baseSettings)).toBe(19 * 100_000);
  });

  it('counts school-day rules on actual school days', () => {
    // 100 school days in term 1 of 2026.
    expect(getRuleYearlyMinor(rule('rule-transport'), 2026, baseSettings)).toBe(100 * 10_000);
    expect(getRuleYearlyMinor(rule('rule-school-food'), 2026, baseSettings)).toBe(100 * 5_000);
  });

  it('counts weekly and monthly rules for the whole year', () => {
    expect(getRuleYearlyMinor(rule('rule-load'), 2026, baseSettings)).toBe(52 * 11_000);
    expect(getRuleYearlyMinor(rule('rule-ai'), 2026, baseSettings)).toBe(12 * 30_000);
  });

  it('counts occasional rules by their frequency', () => {
    const monthly = 30_000;
    expect(getRuleYearlyMinor(rule('rule-online-shopping'), 2026, baseSettings)).toBe(12 * monthly);
    expect(getRuleYearlyMinor(rule('rule-hangout'), 2026, baseSettings)).toBe(12 * 10_000);
    expect(getRuleYearlyMinor(rule('rule-study-snacks'), 2026, baseSettings)).toBe(12 * 10_000);
    expect(getRuleYearlyMinor(rule('rule-malls'), 2026, baseSettings)).toBe(4 * 50_000);
    expect(getRuleYearlyMinor(rule('rule-finals-hangout'), 2026, baseSettings)).toBe(2 * 30_000);
    expect(getRuleYearlyMinor(rule('rule-games'), 2026, baseSettings)).toBe(3 * 10_000);
    expect(getRuleYearlyMinor(rule('rule-holiday'), 2026, baseSettings)).toBe(1 * 100_000);
  });

  it('reduces school-day rules when a holiday is added', () => {
    const holidays = [{ id: 'h-1', date: '2026-12-18', name: 'Test holiday' }];
    const settings = { ...baseSettings, holidays };
    expect(getRuleYearlyMinor(rule('rule-transport'), 2026, settings)).toBe(99 * 10_000);
    expect(getRuleYearlyMinor(rule('rule-school-food'), 2026, settings)).toBe(99 * 5_000);
  });

  it('excludes Sundays that fall outside the term (vacation and summer)', () => {
    // 2027: term 2 runs Jan 11 – May 29. Sundays inside: Jan 17, 24, 31;
    // Feb 7, 14, 21, 28; Mar 7, 14, 21, 28; Apr 4, 11, 18, 25; May 2, 9, 16, 23 = 19.
    expect(getRuleYearlyMinor(rule('rule-allowance'), 2027, baseSettings)).toBe(19 * 100_000);
    // 2028 has no term at all → zero allowance.
    expect(getRuleYearlyMinor(rule('rule-allowance'), 2028, baseSettings)).toBe(0);
  });
});

describe('getEstimates (calendar year 2026)', () => {
  const estimates = getEstimates(enabledRules, accounts, baseSettings, 2026);

  it('computes Cash: income and all stingy cash expenses', () => {
    expect(estimates.byAccount['acc-cash'].income.yearlyMinor).toBe(1_900_000);
    // transport 1,000,000 + food 500,000 + hangouts 120,000 + snacks 120,000
    // + malls 200,000 + finals 60,000 + holiday 100,000
    // Daily/weekly/monthly are sums of each rule's rounded average:
    // daily = 2740 + 1370 + 329 + 329 + 548 + 164 + 274 = 5754.
    expect(estimates.byAccount['acc-cash'].expense).toEqual({
      dailyMinor: 5754,
      weeklyMinor: 40385,
      monthlyMinor: 175000,
      yearlyMinor: 2_100_000,
    });
  });

  it('computes E-Wallet: load, AI, online shopping, and games', () => {
    // load 572,000 + AI 360,000 + online shopping 360,000 + games 30,000
    // daily = 1567 + 986 + 986 + 82 = 3621; weekly = 11000 + 6923 + 6923 + 577 = 25423.
    expect(estimates.byAccount['acc-ewallet'].expense).toEqual({
      dailyMinor: 3621,
      weeklyMinor: 25423,
      monthlyMinor: 110167,
      yearlyMinor: 1_322_000,
    });
    expect(estimates.byAccount['acc-ewallet'].income.yearlyMinor).toBe(0);
  });

  it('gives Bank zeros because no rule uses it', () => {
    expect(estimates.byAccount['acc-bank']).toEqual({
      income: { dailyMinor: 0, weeklyMinor: 0, monthlyMinor: 0, yearlyMinor: 0 },
      expense: { dailyMinor: 0, weeklyMinor: 0, monthlyMinor: 0, yearlyMinor: 0 },
    });
  });

  it('mixed totals equal the sum of every account', () => {
    const summed = sumSummaries(Object.values(estimates.byAccount));
    expect(estimates.mixed).toEqual(summed);
    expect(estimates.mixed.income.yearlyMinor).toBe(1_900_000);
    expect(estimates.mixed.expense.yearlyMinor).toBe(3_422_000);
    const cash = estimates.byAccount['acc-cash'];
    const ewallet = estimates.byAccount['acc-ewallet'];
    expect(cash.income.monthlyMinor).toBe(158333); // 1,900,000 / 12 = 158333.33
    expect(estimates.mixed.income).toEqual(cash.income);
    expect(estimates.mixed.expense.yearlyMinor).toBe(
      cash.expense.yearlyMinor + ewallet.expense.yearlyMinor,
    );
  });

  it('ignores disabled rules', () => {
    const rules = enabledRules.map((rule) =>
      rule.id === 'rule-games' ? { ...rule, enabled: false } : rule,
    );
    const result = getEstimates(rules, accounts, baseSettings, 2026);
    expect(result.byAccount['acc-ewallet'].expense.yearlyMinor).toBe(1_322_000 - 30_000);
    expect(result.mixed.expense.yearlyMinor).toBe(3_422_000 - 30_000);
  });

  it('adds a holiday to the reduction of school-day estimates', () => {
    const holidays = [{ id: 'h-1', date: '2026-12-18', name: 'Test holiday' }];
    const result = getEstimates(enabledRules, accounts, { ...baseSettings, holidays }, 2026);
    expect(result.byAccount['acc-cash'].expense.yearlyMinor).toBe(2_100_000 - 15_000);
    expect(result.mixed.expense.yearlyMinor).toBe(3_422_000 - 15_000);
  });

  it('ignores rules for accounts that do not exist, so mixed stays equal to the sum', () => {
    const extraRule: RecurringRule = {
      ...allRules[0],
      id: 'rule-ghost',
      accountId: 'acc-missing',
    };
    const result = getEstimates([...enabledRules, extraRule], accounts, baseSettings, 2026);
    expect(result.mixed).toEqual(estimates.mixed);
  });

  it('keeps daily, weekly, monthly, and yearly within one centavo per rule of yearly averages', () => {
    const expense = estimates.mixed.expense;
    expect(Math.abs(expense.monthlyMinor - expense.yearlyMinor / 12)).toBeLessThan(12);
    expect(Math.abs(expense.weeklyMinor - expense.yearlyMinor / 52)).toBeLessThan(12);
    expect(Math.abs(expense.dailyMinor - expense.yearlyMinor / 365)).toBeLessThan(12);
  });
});
