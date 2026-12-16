import type {
  Account,
  AppSettings,
  Debt,
  PlannedItem,
  RecurringRule,
  Transaction,
} from '../types/finance';
import { makePlannedItemId, ruleMatchesDate } from './automation';
import { addDays, eachDay, isSchoolDay, toDateKey } from './calendar';
import { formatMoney } from './money';

export type SafeToSpendStatus = 'safe' | 'caution' | 'danger';

export type PaceStatus = 'on-track' | 'close' | 'fast' | 'over';

export interface MonthlyTotals {
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
  /** Total moved between own accounts. Not spending. */
  transfersMinor: number;
  /** Money lost. Kept apart so it does not look like normal spending. */
  lostMinor: number;
  /** Signed net cash change from debt transactions (negative = money out). */
  debtNetMinor: number;
}

export interface SafeToSpend {
  remainingBudgetMinor: number;
  daysLeftInMonth: number;
  dailySafeMinor: number;
  percentSpent: number;
  status: SafeToSpendStatus;
}

export interface PaceIndicator {
  status: PaceStatus;
  message: string;
  percentElapsed: number;
  percentSpent: number;
}

export interface DebtWithRemaining extends Debt {
  remainingMinor: number;
}

export interface DebtSummary {
  /** Debts with money still unpaid. */
  openDebts: DebtWithRemaining[];
  openCount: number;
  /** Total still owed to you on debts you lent. */
  owedToYouMinor: number;
  /** Total you still owe on debts you borrowed. */
  youOweMinor: number;
}

export interface ForecastInput {
  accounts: Account[];
  transactions: Transaction[];
  monthBudgetMinor: number;
  settings: Pick<AppSettings, 'terms' | 'holidays' | 'rules'>;
  plannedItems: PlannedItem[];
  today: Date;
}

export interface Forecast {
  monthKey: string;
  todayKey: string;
  monthEndKey: string;
  currentBalances: Record<string, number>;
  projectedBalances: Record<string, number>;
  currentMixedBalanceMinor: number;
  projectedMixedBalanceMinor: number;
  actualIncomeMinor: number;
  actualExpenseMinor: number;
  /** Expected income from today to month end. */
  expectedIncomeMinor: number;
  /** Expected spending from today to month end. */
  expectedExpenseMinor: number;
  projectedIncomeMinor: number;
  projectedSpendMinor: number;
  budgetMinor: number;
  /** Budget minus projected spending. Negative means over budget. */
  remainingBudgetMinor: number;
  /** Local date key of the next allowance day, or null if none is known. */
  nextAllowanceDate: string | null;
}

export interface PurchaseImpact {
  amountMinor: number;
  accountId: string;
  /** null when the account does not exist. */
  accountBalanceAfterMinor: number | null;
  mixedBalanceAfterMinor: number;
  projectedSpendAfterMinor: number;
  remainingBudgetAfterMinor: number;
  overBudget: boolean;
}

/** Local month key, e.g. 2026-12. Built from the local date key. */
export function getMonthKey(date: Date): string {
  return toDateKey(date).slice(0, 7);
}

/**
 * Signed cash change for a debt transaction.
 * Negative = money leaves the account. Positive = money comes in.
 */
export function getDebtCashDelta(tx: Transaction): number {
  if (tx.type !== 'debt') return 0;
  switch (tx.debtAction) {
    case 'lend':
    case 'repayment-out':
      return -tx.amountMinor;
    case 'borrow':
    case 'repayment-in':
      return tx.amountMinor;
    default:
      return 0;
  }
}

/**
 * Totals for one month (all integer minor units).
 * `netMinor` stays income minus expense. Transfers, lost money, and debt
 * have their own buckets so they do not count as normal spending.
 */
export function getMonthlyTotals(transactions: Transaction[], monthKey: string): MonthlyTotals {
  let incomeMinor = 0;
  let expenseMinor = 0;
  let transfersMinor = 0;
  let lostMinor = 0;
  let debtNetMinor = 0;

  for (const tx of transactions) {
    // Use the local date key so late-night entries land in the right local month.
    if (toDateKey(new Date(tx.occurredAt)).slice(0, 7) !== monthKey) continue;
    switch (tx.type) {
      case 'income':
        incomeMinor += tx.amountMinor;
        break;
      case 'expense':
        expenseMinor += tx.amountMinor;
        break;
      case 'transfer':
        transfersMinor += tx.amountMinor;
        break;
      case 'lost':
        lostMinor += tx.amountMinor;
        break;
      case 'debt':
        debtNetMinor += getDebtCashDelta(tx);
        break;
    }
  }

  return {
    incomeMinor,
    expenseMinor,
    netMinor: incomeMinor - expenseMinor,
    transfersMinor,
    lostMinor,
    debtNetMinor,
  };
}

/**
 * Live balance per account.
 * - income: + to the account
 * - expense and lost: - from the account
 * - transfer: - from `accountId`, + to `toAccountId`
 * - debt: signed by `debtAction` (lend and repayment-out leave, borrow and repayment-in arrive)
 */
export function getAccountBalances(
  accounts: Account[],
  transactions: Transaction[],
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const account of accounts) {
    balances[account.id] = account.initialBalanceMinor;
  }

  for (const tx of transactions) {
    if (!(tx.accountId in balances)) continue;
    switch (tx.type) {
      case 'income':
        balances[tx.accountId] += tx.amountMinor;
        break;
      case 'expense':
      case 'lost':
        balances[tx.accountId] -= tx.amountMinor;
        break;
      case 'transfer':
        balances[tx.accountId] -= tx.amountMinor;
        if (tx.toAccountId && tx.toAccountId in balances) {
          balances[tx.toAccountId] += tx.amountMinor;
        }
        break;
      case 'debt':
        balances[tx.accountId] += getDebtCashDelta(tx);
        break;
    }
  }

  return balances;
}

/** Open debts with remaining amounts, plus totals owed to you and owed by you. */
export function getDebtSummary(debts: Debt[]): DebtSummary {
  const openDebts: DebtWithRemaining[] = [];
  let owedToYouMinor = 0;
  let youOweMinor = 0;

  for (const debt of debts) {
    const remainingMinor = Math.max(0, debt.amountMinor - debt.paidMinor);
    if (remainingMinor <= 0) continue;
    openDebts.push({ ...debt, remainingMinor });
    if (debt.direction === 'lent') {
      owedToYouMinor += remainingMinor;
    } else {
      youOweMinor += remainingMinor;
    }
  }

  return {
    openDebts,
    openCount: openDebts.length,
    owedToYouMinor,
    youOweMinor,
  };
}

/**
 * Next allowance day on or after `today`.
 * Allowance rules are enabled, non-optional income rules that are weekly
 * and school-only. Looks up to 366 days ahead.
 */
export function getNextAllowanceDate(
  today: Date,
  rules: RecurringRule[],
  settings: Pick<AppSettings, 'terms' | 'holidays'>,
): string | null {
  const allowanceRules = rules.filter(
    (rule) =>
      rule.enabled &&
      !rule.optional &&
      rule.type === 'income' &&
      rule.frequency === 'weekly' &&
      rule.schoolOnly === true,
  );
  if (allowanceRules.length === 0) return null;

  let day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (let offset = 0; offset < 366; offset++) {
    if (allowanceRules.some((rule) => ruleMatchesDate(rule, day, settings))) {
      return toDateKey(day);
    }
    day = addDays(day, 1);
  }
  return null;
}

function sumBalances(balances: Record<string, number>): number {
  return Object.values(balances).reduce((total, value) => total + value, 0);
}

/**
 * Month-end forecast from today.
 *
 * Projected balance = current balance
 *   + pending planned items dated today through month end
 *   + enabled school-day rules for remaining school days that have no planned
 *     item yet (no pending, confirmed, or skipped item for that rule and day).
 *
 * Confirmed items are already real transactions in the current balance, so
 * they are never counted twice. Overdue pending items (before today) are not
 * counted. Only spending and income feed the budget projection.
 */
export function getForecast(input: ForecastInput): Forecast {
  const { accounts, transactions, monthBudgetMinor, settings, plannedItems, today } = input;
  const todayKey = toDateKey(today);
  const monthKey = getMonthKey(today);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0);
  const monthEndKey = toDateKey(monthEnd);

  const currentBalances = getAccountBalances(accounts, transactions);
  const projectedBalances: Record<string, number> = { ...currentBalances };
  const actual = getMonthlyTotals(transactions, monthKey);

  let expectedIncomeMinor = 0;
  let expectedExpenseMinor = 0;
  const rulesById = new Map(settings.rules.map((rule) => [rule.id, rule]));
  const plannedIds = new Set(plannedItems.map((item) => item.id));

  function applyExpected(rule: RecurringRule): void {
    if (rule.accountId in projectedBalances) {
      projectedBalances[rule.accountId] +=
        rule.type === 'income' ? rule.amountMinor : -rule.amountMinor;
    }
    if (rule.type === 'income') {
      expectedIncomeMinor += rule.amountMinor;
    } else {
      expectedExpenseMinor += rule.amountMinor;
    }
  }

  // 1. Pending planned items from today through month end.
  for (const item of plannedItems) {
    if (item.status !== 'pending') continue;
    if (item.date < todayKey || item.date > monthEndKey) continue;
    const rule = rulesById.get(item.ruleId);
    if (!rule) continue;
    applyExpected(rule);
  }

  // 2. Remaining school days with no planned item for that rule yet.
  const schoolDayRules = settings.rules.filter(
    (rule) => rule.enabled && !rule.optional && rule.frequency === 'school-day',
  );
  const daysLeft = eachDay(today, monthEnd);
  for (const rule of schoolDayRules) {
    for (const day of daysLeft) {
      if (!isSchoolDay(day, settings.terms, settings.holidays)) continue;
      if (plannedIds.has(makePlannedItemId(rule.id, toDateKey(day)))) continue;
      applyExpected(rule);
    }
  }

  const projectedIncomeMinor = actual.incomeMinor + expectedIncomeMinor;
  const projectedSpendMinor = actual.expenseMinor + expectedExpenseMinor;

  return {
    monthKey,
    todayKey,
    monthEndKey,
    currentBalances,
    projectedBalances,
    currentMixedBalanceMinor: sumBalances(currentBalances),
    projectedMixedBalanceMinor: sumBalances(projectedBalances),
    actualIncomeMinor: actual.incomeMinor,
    actualExpenseMinor: actual.expenseMinor,
    expectedIncomeMinor,
    expectedExpenseMinor,
    projectedIncomeMinor,
    projectedSpendMinor,
    budgetMinor: monthBudgetMinor,
    remainingBudgetMinor: monthBudgetMinor - projectedSpendMinor,
    nextAllowanceDate: getNextAllowanceDate(today, settings.rules, settings),
  };
}

/** What happens if you make one extra purchase today. */
export function getPurchaseImpact(
  forecast: Forecast,
  accountId: string,
  purchaseMinor: number,
): PurchaseImpact {
  const before = forecast.projectedBalances[accountId];
  const projectedSpendAfterMinor = forecast.projectedSpendMinor + purchaseMinor;
  const remainingBudgetAfterMinor = forecast.budgetMinor - projectedSpendAfterMinor;

  return {
    amountMinor: purchaseMinor,
    accountId,
    accountBalanceAfterMinor: before === undefined ? null : before - purchaseMinor,
    mixedBalanceAfterMinor: forecast.projectedMixedBalanceMinor - purchaseMinor,
    projectedSpendAfterMinor,
    remainingBudgetAfterMinor,
    overBudget: remainingBudgetAfterMinor < 0,
  };
}

/** Daily safe-to-spend amount and color status for the current month. */
export function getSafeToSpend(
  budgetMinor: number,
  expenseMinor: number,
  today: Date,
): SafeToSpend {
  const year = today.getFullYear();
  const monthIndex = today.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const dayOfMonth = today.getDate();
  const daysLeftInMonth = Math.max(1, daysInMonth - dayOfMonth + 1);

  const remainingBudgetMinor = budgetMinor - expenseMinor;
  const dailySafeMinor = Math.max(0, Math.floor(remainingBudgetMinor / daysLeftInMonth));

  let percentSpent: number;
  let status: SafeToSpendStatus;
  if (budgetMinor <= 0) {
    percentSpent = expenseMinor > 0 ? 100 : 0;
    status = expenseMinor > 0 ? 'danger' : 'safe';
  } else {
    percentSpent = (expenseMinor / budgetMinor) * 100;
    if (percentSpent <= 75) {
      status = 'safe';
    } else if (percentSpent <= 95) {
      status = 'caution';
    } else {
      status = 'danger';
    }
  }

  return {
    remainingBudgetMinor,
    daysLeftInMonth,
    dailySafeMinor,
    percentSpent,
    status,
  };
}

/** Blunt pace banner: compares month elapsed % with budget spent %. */
export function getPaceIndicator(
  budgetMinor: number,
  expenseMinor: number,
  today: Date,
): PaceIndicator {
  const year = today.getFullYear();
  const monthIndex = today.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const dayOfMonth = today.getDate();

  const percentElapsed = (dayOfMonth / daysInMonth) * 100;
  const percentSpent = budgetMinor > 0 ? (expenseMinor / budgetMinor) * 100 : expenseMinor > 0 ? 100 : 0;

  const elapsedText = Math.round(percentElapsed);
  const spentText = Math.round(percentSpent);

  if (budgetMinor <= 0) {
    if (expenseMinor > 0) {
      return {
        status: 'over',
        message: `No budget set and ${formatMoney(expenseMinor)} already spent. Set a monthly budget.`,
        percentElapsed,
        percentSpent,
      };
    }
    return {
      status: 'on-track',
      message: 'No budget set yet. Tap Edit Budget to set a monthly limit.',
      percentElapsed,
      percentSpent,
    };
  }

  if (expenseMinor > budgetMinor) {
    return {
      status: 'over',
      message: `Over budget by ${formatMoney(expenseMinor - budgetMinor)}. You spent ${spentText}% of your ${formatMoney(budgetMinor)} budget. Stop spending.`,
      percentElapsed,
      percentSpent,
    };
  }

  const delta = percentSpent - percentElapsed;

  if (delta > 8) {
    return {
      status: 'fast',
      message: `Burning too fast. ${spentText}% of your budget is gone and only ${elapsedText}% of the month has passed. Slow down.`,
      percentElapsed,
      percentSpent,
    };
  }

  if (delta > 0) {
    return {
      status: 'close',
      message: `Slightly ahead of pace: ${spentText}% spent, ${elapsedText}% of the month gone. Keep an eye on it.`,
      percentElapsed,
      percentSpent,
    };
  }

  return {
    status: 'on-track',
    message: `On track. You spent ${spentText}% of your budget with ${elapsedText}% of the month gone. Keep it up.`,
    percentElapsed,
    percentSpent,
  };
}
