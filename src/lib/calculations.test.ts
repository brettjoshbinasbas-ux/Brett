import { describe, expect, it } from 'vitest';
import type { Account, Debt, Transaction } from '../types/finance';
import {
  getAccountBalances,
  getDebtSummary,
  getForecast,
  getMonthlyTotals,
  getNextAllowanceDate,
  getPaceIndicator,
  getPurchaseImpact,
  getSafeToSpend,
  type Forecast,
} from './calculations';
import {
  confirmPlannedItem,
  generatePlannedItems,
  skipPlannedItem,
} from './automation';
import { addDays, parseDateKey } from './calendar';
import { createDefaultSettings } from './migrate';

/** ISO string for a local date-time, so tests do not depend on the machine time zone. */
function localIso(year: number, month: number, day: number, hour = 0): string {
  return new Date(year, month - 1, day, hour).toISOString();
}

function makeTx(overrides: Partial<Transaction> & Pick<Transaction, 'type' | 'amountMinor'>): Transaction {
  return {
    id: 'tx-1',
    accountId: 'acc-cash',
    categoryId: 'cat-food',
    occurredAt: localIso(2026, 12, 10, 8),
    createdAt: localIso(2026, 12, 10, 8),
    ...overrides,
  };
}

// December 2026 has 31 days.
const dec15 = new Date(2026, 11, 15);
const dec31 = new Date(2026, 11, 31);

describe('getMonthlyTotals', () => {
  it('sums income and expenses for the given month only', () => {
    const transactions: Transaction[] = [
      makeTx({ id: 'a', type: 'income', amountMinor: 500000, occurredAt: localIso(2026, 12, 1) }),
      makeTx({ id: 'b', type: 'expense', amountMinor: 120050, occurredAt: localIso(2026, 12, 5) }),
      makeTx({ id: 'c', type: 'expense', amountMinor: 30000, occurredAt: localIso(2026, 12, 20) }),
      makeTx({ id: 'd', type: 'expense', amountMinor: 99999, occurredAt: localIso(2026, 11, 30, 23) }),
      makeTx({ id: 'e', type: 'income', amountMinor: 70000, occurredAt: localIso(2027, 1, 1) }),
    ];

    expect(getMonthlyTotals(transactions, '2026-12')).toEqual({
      incomeMinor: 500000,
      expenseMinor: 150050,
      netMinor: 349950,
      transfersMinor: 0,
      lostMinor: 0,
      debtNetMinor: 0,
    });
  });

  it('returns zeros when there are no transactions', () => {
    expect(getMonthlyTotals([], '2026-12')).toEqual({
      incomeMinor: 0,
      expenseMinor: 0,
      netMinor: 0,
      transfersMinor: 0,
      lostMinor: 0,
      debtNetMinor: 0,
    });
  });

  it('uses the local date for late-night entries near a month boundary', () => {
    const lateNov = makeTx({ type: 'expense', amountMinor: 4000, occurredAt: localIso(2026, 11, 30, 23) });
    const earlyDec = makeTx({ type: 'expense', amountMinor: 1000, occurredAt: localIso(2026, 12, 1, 0) });
    expect(getMonthlyTotals([lateNov], '2026-12').expenseMinor).toBe(0);
    expect(getMonthlyTotals([lateNov], '2026-11').expenseMinor).toBe(4000);
    expect(getMonthlyTotals([earlyDec], '2026-12').expenseMinor).toBe(1000);
  });

  it('gives a negative net for an expense-only month', () => {
    const totals = getMonthlyTotals(
      [makeTx({ type: 'expense', amountMinor: 25000, occurredAt: localIso(2026, 12, 3) })],
      '2026-12',
    );
    expect(totals.netMinor).toBe(-25000);
  });

  it('keeps transfers, lost money, and debt in separate buckets', () => {
    const transactions: Transaction[] = [
      makeTx({ id: 'exp', type: 'expense', amountMinor: 10000, occurredAt: localIso(2026, 12, 2) }),
      makeTx({
        id: 't',
        type: 'transfer',
        amountMinor: 50000,
        accountId: 'acc-bank',
        toAccountId: 'acc-ewallet',
        occurredAt: localIso(2026, 12, 3),
      }),
      makeTx({ id: 'l', type: 'lost', amountMinor: 2000, occurredAt: localIso(2026, 12, 4) }),
      makeTx({
        id: 'd1',
        type: 'debt',
        debtAction: 'lend',
        amountMinor: 8000,
        debtId: 'debt-1',
        occurredAt: localIso(2026, 12, 5),
      }),
      makeTx({
        id: 'd2',
        type: 'debt',
        debtAction: 'repayment-in',
        amountMinor: 3000,
        debtId: 'debt-1',
        occurredAt: localIso(2026, 12, 6),
      }),
      makeTx({
        id: 'd3',
        type: 'debt',
        debtAction: 'borrow',
        amountMinor: 5000,
        debtId: 'debt-2',
        occurredAt: localIso(2026, 12, 7),
      }),
      makeTx({
        id: 'd4',
        type: 'debt',
        debtAction: 'repayment-out',
        amountMinor: 1000,
        debtId: 'debt-2',
        occurredAt: localIso(2026, 12, 8),
      }),
    ];

    expect(getMonthlyTotals(transactions, '2026-12')).toEqual({
      incomeMinor: 0,
      expenseMinor: 10000,
      netMinor: -10000,
      transfersMinor: 50000,
      lostMinor: 2000,
      debtNetMinor: -1000, // -8000 + 3000 + 5000 - 1000
    });
  });

  it('uses the local month for transfers, lost money, and debt too', () => {
    const transactions: Transaction[] = [
      makeTx({
        id: 'late-transfer',
        type: 'transfer',
        amountMinor: 5000,
        toAccountId: 'acc-bank',
        occurredAt: localIso(2026, 11, 30, 23),
      }),
      makeTx({ id: 'late-lost', type: 'lost', amountMinor: 700, occurredAt: localIso(2026, 12, 1, 0) }),
      makeTx({
        id: 'late-debt',
        type: 'debt',
        debtAction: 'borrow',
        amountMinor: 9000,
        occurredAt: localIso(2026, 11, 30, 23),
      }),
    ];
    expect(getMonthlyTotals(transactions, '2026-11')).toEqual({
      incomeMinor: 0,
      expenseMinor: 0,
      netMinor: 0,
      transfersMinor: 5000,
      lostMinor: 0,
      debtNetMinor: 9000,
    });
    expect(getMonthlyTotals(transactions, '2026-12')).toEqual({
      incomeMinor: 0,
      expenseMinor: 0,
      netMinor: 0,
      transfersMinor: 0,
      lostMinor: 700,
      debtNetMinor: 0,
    });
  });
});

describe('getAccountBalances', () => {
  const accounts: Account[] = [
    { id: 'acc-cash', name: 'Cash', type: 'cash', initialBalanceMinor: 50000, createdAt: '' },
    { id: 'acc-bank', name: 'Bank', type: 'bank', initialBalanceMinor: 1000000, createdAt: '' },
    { id: 'acc-ewallet', name: 'E-Wallet', type: 'ewallet', initialBalanceMinor: 2500, createdAt: '' },
  ];

  it('starts from initialBalanceMinor when there are no transactions', () => {
    expect(getAccountBalances(accounts, [])).toEqual({
      'acc-cash': 50000,
      'acc-bank': 1000000,
      'acc-ewallet': 2500,
    });
  });

  it('adds income and subtracts expenses per account', () => {
    const transactions: Transaction[] = [
      makeTx({ id: 'a', type: 'expense', amountMinor: 12500, accountId: 'acc-cash' }),
      makeTx({ id: 'b', type: 'income', amountMinor: 200000, accountId: 'acc-bank' }),
      makeTx({ id: 'c', type: 'expense', amountMinor: 250000, accountId: 'acc-bank' }),
      makeTx({ id: 'd', type: 'expense', amountMinor: 3000, accountId: 'acc-ewallet' }),
    ];

    expect(getAccountBalances(accounts, transactions)).toEqual({
      'acc-cash': 37500,
      'acc-bank': 950000,
      'acc-ewallet': -500,
    });
  });

  it('ignores transactions for unknown accounts', () => {
    const transactions = [
      makeTx({ type: 'expense', amountMinor: 1000, accountId: 'acc-deleted' }),
    ];
    expect(getAccountBalances(accounts, transactions)).toEqual({
      'acc-cash': 50000,
      'acc-bank': 1000000,
      'acc-ewallet': 2500,
    });
  });

  it('moves money on a transfer without changing the total balance', () => {
    const transactions = [
      makeTx({ type: 'transfer', amountMinor: 20000, accountId: 'acc-cash', toAccountId: 'acc-bank' }),
    ];
    const balances = getAccountBalances(accounts, transactions);
    expect(balances).toEqual({
      'acc-cash': 30000,
      'acc-bank': 1020000,
      'acc-ewallet': 2500,
    });
    expect(balances['acc-cash'] + balances['acc-bank'] + balances['acc-ewallet']).toBe(1052500);
  });

  it('leaves a transfer to the same account unchanged', () => {
    const transactions = [
      makeTx({ type: 'transfer', amountMinor: 20000, accountId: 'acc-cash', toAccountId: 'acc-cash' }),
    ];
    expect(getAccountBalances(accounts, transactions)).toEqual({
      'acc-cash': 50000,
      'acc-bank': 1000000,
      'acc-ewallet': 2500,
    });
  });

  it('ignores the target of a transfer when the source account is unknown', () => {
    const transactions = [
      makeTx({ type: 'transfer', amountMinor: 20000, accountId: 'acc-deleted', toAccountId: 'acc-bank' }),
    ];
    expect(getAccountBalances(accounts, transactions)).toEqual({
      'acc-cash': 50000,
      'acc-bank': 1000000,
      'acc-ewallet': 2500,
    });
  });

  it('subtracts lost money from the source account', () => {
    expect(getAccountBalances(accounts, [makeTx({ type: 'lost', amountMinor: 7500 })])).toEqual({
      'acc-cash': 42500,
      'acc-bank': 1000000,
      'acc-ewallet': 2500,
    });
  });

  it('handles debt lend, borrow, and repayments on the right accounts', () => {
    const transactions: Transaction[] = [
      makeTx({
        id: 'lend',
        type: 'debt',
        debtAction: 'lend',
        amountMinor: 10000,
        accountId: 'acc-cash',
        debtId: 'd-lent',
      }),
      makeTx({
        id: 'repay-in',
        type: 'debt',
        debtAction: 'repayment-in',
        amountMinor: 4000,
        accountId: 'acc-cash',
        debtId: 'd-lent',
      }),
      makeTx({
        id: 'borrow',
        type: 'debt',
        debtAction: 'borrow',
        amountMinor: 5000,
        accountId: 'acc-bank',
        debtId: 'd-borrowed',
      }),
      makeTx({
        id: 'repay-out',
        type: 'debt',
        debtAction: 'repayment-out',
        amountMinor: 2000,
        accountId: 'acc-bank',
        debtId: 'd-borrowed',
      }),
    ];

    expect(getAccountBalances(accounts, transactions)).toEqual({
      'acc-cash': 44000, // 50000 - 10000 + 4000
      'acc-bank': 1003000, // 1000000 + 5000 - 2000
      'acc-ewallet': 2500,
    });
  });

  it('ignores a debt transaction that has no valid action', () => {
    const transactions = [
      makeTx({ type: 'debt', amountMinor: 10000, accountId: 'acc-cash', debtId: 'd-1' }),
      makeTx({ type: 'debt', amountMinor: 10000, accountId: 'acc-cash', debtAction: 'lend', debtId: 'd-2' }),
    ];
    expect(getAccountBalances(accounts, transactions)['acc-cash']).toBe(40000);
  });
});

describe('getDebtSummary', () => {
  const debts: Debt[] = [
    { id: 'd1', direction: 'lent', counterparty: 'Mia', amountMinor: 10000, paidMinor: 4000, createdAt: '' },
    { id: 'd2', direction: 'lent', counterparty: 'Jun', amountMinor: 5000, paidMinor: 5000, createdAt: '' },
    { id: 'd3', direction: 'borrowed', counterparty: 'Ana', amountMinor: 8000, paidMinor: 2000, createdAt: '' },
    { id: 'd4', direction: 'borrowed', counterparty: 'Ben', amountMinor: 3000, paidMinor: 5000, createdAt: '' },
  ];

  it('lists only open debts with remaining amounts and totals', () => {
    const summary = getDebtSummary(debts);
    expect(summary.openCount).toBe(2);
    expect(summary.openDebts).toEqual([
      { ...debts[0], remainingMinor: 6000 },
      { ...debts[2], remainingMinor: 6000 },
    ]);
    expect(summary.owedToYouMinor).toBe(6000);
    expect(summary.youOweMinor).toBe(6000);
  });

  it('returns zeros when there are no debts', () => {
    expect(getDebtSummary([])).toEqual({
      openDebts: [],
      openCount: 0,
      owedToYouMinor: 0,
      youOweMinor: 0,
    });
  });

  it('treats a debt with overpaid amount as settled and never negative', () => {
    const summary = getDebtSummary([
      { id: 'd5', direction: 'lent', counterparty: 'Lee', amountMinor: 1000, paidMinor: 5000, createdAt: '' },
    ]);
    expect(summary.openDebts).toEqual([]);
    expect(summary.owedToYouMinor).toBe(0);
  });
});

describe('getNextAllowanceDate', () => {
  const accounts: Account[] = [
    { id: 'acc-cash', name: 'Cash', type: 'cash', initialBalanceMinor: 0, createdAt: '' },
    { id: 'acc-ewallet', name: 'E-Wallet', type: 'ewallet', initialBalanceMinor: 0, createdAt: '' },
  ];
  const settings = createDefaultSettings('2026-12-01T04:00:00.000Z', accounts);

  it('skips the Christmas break and finds the first Sunday of term 2', () => {
    expect(getNextAllowanceDate(new Date(2026, 11, 16), settings.rules, settings)).toBe('2027-01-17');
  });

  it('returns today when today is an allowance Sunday inside the term', () => {
    expect(getNextAllowanceDate(new Date(2027, 0, 17), settings.rules, settings)).toBe('2027-01-17');
  });

  it('does not pay allowance on a Sunday before term 2 starts', () => {
    expect(getNextAllowanceDate(new Date(2027, 0, 10), settings.rules, settings)).toBe('2027-01-17');
  });

  it('returns null when no term is known in the next year (summer)', () => {
    expect(getNextAllowanceDate(new Date(2027, 5, 15), settings.rules, settings)).toBeNull();
  });

  it('returns null when the allowance rule is disabled', () => {
    const rules = settings.rules.map((rule) =>
      rule.id === 'rule-allowance' ? { ...rule, enabled: false } : rule,
    );
    expect(getNextAllowanceDate(new Date(2026, 11, 16), rules, settings)).toBeNull();
  });
});

describe('getForecast and getPurchaseImpact', () => {
  it('projects December 2026 from pending items with no school days left after Dec 18', () => {
    const accounts: Account[] = [
      { id: 'acc-cash', name: 'Cash', type: 'cash', initialBalanceMinor: 0, createdAt: '' },
      { id: 'acc-bank', name: 'Bank', type: 'bank', initialBalanceMinor: 50000, createdAt: '' },
      { id: 'acc-ewallet', name: 'E-Wallet', type: 'ewallet', initialBalanceMinor: 10000, createdAt: '' },
    ];
    const settings = createDefaultSettings('2026-12-01T04:00:00.000Z', accounts);
    const today = new Date(2026, 11, 16);
    const transactions: Transaction[] = [
      makeTx({
        id: 'allow',
        type: 'income',
        amountMinor: 100000,
        accountId: 'acc-cash',
        occurredAt: localIso(2026, 12, 13, 12),
      }),
      makeTx({
        id: 'transp',
        type: 'expense',
        amountMinor: 10000,
        accountId: 'acc-cash',
        occurredAt: localIso(2026, 12, 15, 8),
      }),
    ];
    const plannedItems = generatePlannedItems(
      settings.rules,
      today,
      addDays(today, 7),
      settings,
    );
    // Dec 16, 17, 18: transport + food. Dec 20: load. No allowance after Dec 18.
    expect(plannedItems.map((item) => item.id)).toEqual([
      'rule-school-food:2026-12-16',
      'rule-transport:2026-12-16',
      'rule-school-food:2026-12-17',
      'rule-transport:2026-12-17',
      'rule-school-food:2026-12-18',
      'rule-transport:2026-12-18',
      'rule-load:2026-12-20',
    ]);

    const forecast = getForecast({
      accounts,
      transactions,
      monthBudgetMinor: 200000,
      settings,
      plannedItems,
      today,
    });

    expect(forecast.todayKey).toBe('2026-12-16');
    expect(forecast.monthKey).toBe('2026-12');
    expect(forecast.monthEndKey).toBe('2026-12-31');
    expect(forecast.currentBalances).toEqual({
      'acc-cash': 90000,
      'acc-bank': 50000,
      'acc-ewallet': 10000,
    });
    expect(forecast.projectedBalances).toEqual({
      'acc-cash': 45000, // 90000 - 3 x 15000
      'acc-bank': 50000,
      'acc-ewallet': -1000, // 10000 - 11000 load
    });
    expect(forecast.currentMixedBalanceMinor).toBe(150000);
    expect(forecast.projectedMixedBalanceMinor).toBe(94000);
    expect(forecast.actualIncomeMinor).toBe(100000);
    expect(forecast.actualExpenseMinor).toBe(10000);
    expect(forecast.expectedIncomeMinor).toBe(0);
    expect(forecast.expectedExpenseMinor).toBe(56000); // 45000 school + 11000 load
    expect(forecast.projectedIncomeMinor).toBe(100000);
    expect(forecast.projectedSpendMinor).toBe(66000);
    expect(forecast.budgetMinor).toBe(200000);
    expect(forecast.remainingBudgetMinor).toBe(134000);
    expect(forecast.nextAllowanceDate).toBe('2027-01-17');
  });

  describe('January 2027 (week horizon plus remaining school days)', () => {
    const accounts: Account[] = [
      { id: 'acc-cash', name: 'Cash', type: 'cash', initialBalanceMinor: 100000, createdAt: '' },
      { id: 'acc-bank', name: 'Bank', type: 'bank', initialBalanceMinor: 0, createdAt: '' },
      { id: 'acc-ewallet', name: 'E-Wallet', type: 'ewallet', initialBalanceMinor: 50000, createdAt: '' },
    ];
    const settings = createDefaultSettings('2027-01-01T04:00:00.000Z', accounts);
    const today = new Date(2027, 0, 12); // Tuesday in term 2
    const plannedItems = generatePlannedItems(
      settings.rules,
      parseDateKey('2027-01-11'),
      parseDateKey('2027-01-18'),
      settings,
    );
    const baseInput = {
      accounts,
      transactions: [] as Transaction[],
      monthBudgetMinor: 150000,
      settings,
      plannedItems,
      today,
    };
    const forecast = getForecast(baseInput);

    it('counts pending items from today and estimates uncovered school days', () => {
      // Jan 11 (yesterday) is overdue → not counted.
      // Pending from today: Jan 12-15 + Jan 18 = 5 school days = 75000.
      // Jan 17 (Sunday): allowance +100000, load -11000.
      // Uncovered school days: Jan 19-22 and Jan 25-29 = 9 days = 135000.
      expect(forecast.expectedIncomeMinor).toBe(100000);
      expect(forecast.expectedExpenseMinor).toBe(75000 + 11000 + 135000);
      expect(forecast.projectedSpendMinor).toBe(221000);
      expect(forecast.projectedIncomeMinor).toBe(100000);
      expect(forecast.remainingBudgetMinor).toBe(150000 - 221000);
      expect(forecast.projectedBalances).toEqual({
        'acc-cash': -10000, // 100000 + 100000 - 210000
        'acc-bank': 0,
        'acc-ewallet': 39000, // 50000 - 11000
      });
      expect(forecast.currentMixedBalanceMinor).toBe(150000);
      expect(forecast.projectedMixedBalanceMinor).toBe(29000);
      expect(forecast.nextAllowanceDate).toBe('2027-01-17');
    });

    it('does not double count a confirmed planned item', () => {
      const item = plannedItems.find((entry) => entry.id === 'rule-transport:2027-01-12');
      if (!item) throw new Error('Missing transport item');
      const rule = settings.rules.find((entry) => entry.id === 'rule-transport');
      if (!rule) throw new Error('Missing transport rule');

      const confirmed = confirmPlannedItem(item, rule, 'tx-1', '2027-01-12T04:00:00.000Z');
      const after: Forecast = getForecast({
        ...baseInput,
        transactions: [confirmed.transaction],
        plannedItems: plannedItems.map((entry) =>
          entry.id === confirmed.item.id ? confirmed.item : entry,
        ),
      });

      expect(after.actualExpenseMinor).toBe(10000);
      expect(after.expectedExpenseMinor).toBe(forecast.expectedExpenseMinor - 10000);
      expect(after.projectedSpendMinor).toBe(forecast.projectedSpendMinor);
      expect(after.projectedBalances).toEqual(forecast.projectedBalances);
      expect(after.projectedMixedBalanceMinor).toBe(forecast.projectedMixedBalanceMinor);
      expect(after.remainingBudgetMinor).toBe(forecast.remainingBudgetMinor);
    });

    it('removes a skipped item from the forecast and does not estimate it again', () => {
      const item = plannedItems.find((entry) => entry.id === 'rule-school-food:2027-01-12');
      if (!item) throw new Error('Missing school food item');
      const skipped = skipPlannedItem(item);

      const after = getForecast({
        ...baseInput,
        plannedItems: plannedItems.map((entry) => (entry.id === skipped.id ? skipped : entry)),
      });

      expect(after.expectedExpenseMinor).toBe(forecast.expectedExpenseMinor - 5000);
      expect(after.projectedSpendMinor).toBe(forecast.projectedSpendMinor - 5000);
      expect(after.projectedBalances['acc-cash']).toBe(forecast.projectedBalances['acc-cash'] + 5000);
    });

    it('estimates every remaining school day when no planned items exist yet', () => {
      const after = getForecast({ ...baseInput, plannedItems: [] });

      // 14 school days Jan 12-31 x 15000 = 210000. Weekly and allowance items
      // are only counted when they exist as pending planned items.
      expect(after.expectedIncomeMinor).toBe(0);
      expect(after.expectedExpenseMinor).toBe(210000);
      expect(after.projectedSpendMinor).toBe(210000);
      expect(after.projectedBalances).toEqual({
        'acc-cash': -110000,
        'acc-bank': 0,
        'acc-ewallet': 50000,
      });
    });

    it('ignores pending items dated next month', () => {
      const nextMonth = generatePlannedItems(
        settings.rules,
        parseDateKey('2027-02-01'),
        parseDateKey('2027-02-01'),
        settings,
      );
      // Feb 1 is the AI subscription day. It is next month, so the January forecast is unchanged.
      expect(nextMonth.map((item) => item.id)).toContain('rule-ai:2027-02-01');
      const after = getForecast({
        ...baseInput,
        plannedItems: [...plannedItems, ...nextMonth],
      });
      expect(after.projectedBalances).toEqual(forecast.projectedBalances);
      expect(after.projectedSpendMinor).toBe(forecast.projectedSpendMinor);
    });

    it('shows the impact of one extra purchase today', () => {
      const small = getPurchaseImpact(forecast, 'acc-cash', 50000);
      expect(small).toEqual({
        amountMinor: 50000,
        accountId: 'acc-cash',
        accountBalanceAfterMinor: -60000, // -10000 - 50000
        mixedBalanceAfterMinor: -21000, // 29000 - 50000
        projectedSpendAfterMinor: 271000, // 221000 + 50000
        remainingBudgetAfterMinor: -121000, // 150000 - 271000
        overBudget: true,
      });

      const ok = getPurchaseImpact(
        { ...forecast, projectedSpendMinor: 100000, budgetMinor: 150000 },
        'acc-bank',
        20000,
      );
      expect(ok.accountBalanceAfterMinor).toBe(-20000);
      expect(ok.remainingBudgetAfterMinor).toBe(30000);
      expect(ok.overBudget).toBe(false);

      expect(getPurchaseImpact(forecast, 'acc-missing', 1000).accountBalanceAfterMinor).toBeNull();
    });

    it('projects a month-end balance of zero spend when there are no rules and no items', () => {
      const after = getForecast({
        ...baseInput,
        settings: { ...settings, rules: [] },
        plannedItems: [],
      });
      expect(after.expectedExpenseMinor).toBe(0);
      expect(after.expectedIncomeMinor).toBe(0);
      expect(after.projectedBalances).toEqual(forecast.currentBalances);
      expect(after.nextAllowanceDate).toBeNull();
    });
  });
});

describe('getSafeToSpend', () => {
  it('returns safe on Dec 15 when 10% of budget is spent', () => {
    // 31 days, day 15 -> 17 days left. Remaining 90000 / 17 = 5294.11 -> 5294.
    expect(getSafeToSpend(100000, 10000, dec15)).toEqual({
      remainingBudgetMinor: 90000,
      daysLeftInMonth: 17,
      dailySafeMinor: 5294,
      percentSpent: 10,
      status: 'safe',
    });
  });

  it('treats exactly 75% spent as safe and just above as caution', () => {
    expect(getSafeToSpend(100000, 75000, dec15).status).toBe('safe');
    const caution = getSafeToSpend(100000, 75001, dec15);
    expect(caution.status).toBe('caution');
    expect(caution.dailySafeMinor).toBe(1470); // 24999 / 17 = 1470.53
  });

  it('treats exactly 95% spent as caution and above as danger', () => {
    expect(getSafeToSpend(100000, 95000, dec15).status).toBe('caution');
    const danger = getSafeToSpend(100000, 95001, dec15);
    expect(danger.status).toBe('danger');
    expect(danger.dailySafeMinor).toBe(294);
  });

  it('returns danger with zero daily safe when over budget', () => {
    expect(getSafeToSpend(100000, 120000, dec15)).toEqual({
      remainingBudgetMinor: -20000,
      daysLeftInMonth: 17,
      dailySafeMinor: 0,
      percentSpent: 120,
      status: 'danger',
    });
  });

  it('uses one day left on the last day of the month', () => {
    const result = getSafeToSpend(100000, 10000, dec31);
    expect(result.daysLeftInMonth).toBe(1);
    expect(result.dailySafeMinor).toBe(90000);
    expect(result.status).toBe('safe');
  });

  it('handles a zero budget: safe with no spending, danger with spending', () => {
    expect(getSafeToSpend(0, 0, dec15)).toEqual({
      remainingBudgetMinor: 0,
      daysLeftInMonth: 17,
      dailySafeMinor: 0,
      percentSpent: 0,
      status: 'safe',
    });
    expect(getSafeToSpend(0, 500, dec15).status).toBe('danger');
  });
});

describe('getPaceIndicator', () => {
  // Dec 15: 15 / 31 = 48.39% elapsed.
  it('reports on-track when spending is behind the elapsed pace', () => {
    const pace = getPaceIndicator(100000, 40000, dec15); // 40% spent vs 48.39% elapsed
    expect(pace.status).toBe('on-track');
    expect(pace.percentElapsed).toBeCloseTo((15 / 31) * 100);
    expect(pace.percentSpent).toBe(40);
    expect(pace.message).toContain('On track');
  });

  it('reports close when slightly ahead of pace', () => {
    const pace = getPaceIndicator(100000, 50000, dec15); // 50% spent vs 48.39% elapsed
    expect(pace.status).toBe('close');
    expect(pace.message).toContain('Slightly ahead of pace');
  });

  it('reports fast when more than 8 points ahead of pace', () => {
    const pace = getPaceIndicator(100000, 60000, dec15); // 60% spent vs 48.39% elapsed
    expect(pace.status).toBe('fast');
    expect(pace.message).toContain('Burning too fast');
  });

  it('reports over when spending exceeds the budget', () => {
    const pace = getPaceIndicator(100000, 120000, dec15);
    expect(pace.status).toBe('over');
    expect(pace.message).toContain('Over budget by ₱200.00');
  });

  it('reports over when there is no budget and money was spent', () => {
    const pace = getPaceIndicator(0, 5000, dec15);
    expect(pace.status).toBe('over');
    expect(pace.message).toContain('No budget set');
  });

  it('reports on-track when there is no budget and no spending', () => {
    const pace = getPaceIndicator(0, 0, dec15);
    expect(pace.status).toBe('on-track');
    expect(pace.message).toContain('No budget set yet');
  });
});
