import type { Account, AppSettings, RecurringRule } from '../types/finance';
import { eachDay, isInSchoolTerm, isSchoolDay } from './calendar';

/**
 * Stingy estimates.
 * Every amount is integer minor units (centavos).
 *
 * How the four views are defined for each rule:
 * - yearlyMinor: exact count for the calendar year (52 weeks, 12 months, actual
 *   school days inside terms, timesPerYear for yearly rules).
 * - monthlyMinor = yearly / 12, weeklyMinor = yearly / 52, dailyMinor = yearly / 365.
 *   Each rule's average is rounded to the nearest centavo first, then summed.
 *   So an account's daily total can differ from (account yearly / 365) by a few centavos.
 * - Per-account totals are sums of rule buckets; mixed totals are sums of accounts.
 */

export interface EstimateAmounts {
  dailyMinor: number;
  weeklyMinor: number;
  monthlyMinor: number;
  yearlyMinor: number;
}

export interface EstimateSummary {
  income: EstimateAmounts;
  expense: EstimateAmounts;
}

export interface Estimates {
  mixed: EstimateSummary;
  byAccount: Record<string, EstimateSummary>;
}

function emptyAmounts(): EstimateAmounts {
  return { dailyMinor: 0, weeklyMinor: 0, monthlyMinor: 0, yearlyMinor: 0 };
}

function emptySummary(): EstimateSummary {
  return { income: emptyAmounts(), expense: emptyAmounts() };
}

/** Enabled rules that count in estimates. */
export function getEstimateRules(settings: AppSettings): RecurringRule[] {
  return settings.rules.filter((rule) => rule.enabled);
}

/** Convert a yearly amount to daily, weekly, monthly, and yearly averages. */
export function toEstimateAmounts(yearlyMinor: number): EstimateAmounts {
  return {
    dailyMinor: Math.round(yearlyMinor / 365),
    weeklyMinor: Math.round(yearlyMinor / 52),
    monthlyMinor: Math.round(yearlyMinor / 12),
    yearlyMinor,
  };
}

/** Exact yearly amount for one rule in a given calendar year. */
export function getRuleYearlyMinor(
  rule: RecurringRule,
  year: number,
  settings: Pick<AppSettings, 'terms' | 'holidays'>,
): number {
  const amount = rule.amountMinor;
  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year, 11, 31);

  switch (rule.frequency) {
    case 'weekly': {
      if (!rule.schoolOnly) return amount * 52;
      const weekday = rule.weekday ?? 0;
      const count = eachDay(yearStart, yearEnd).filter(
        (day) => day.getDay() === weekday && isInSchoolTerm(day, settings.terms),
      ).length;
      return amount * count;
    }
    case 'monthly':
      return amount * 12;
    case 'every-months': {
      const every = rule.everyMonths ?? 1;
      if (every <= 0) return 0;
      return amount * Math.round(12 / every);
    }
    case 'yearly':
      return amount * (rule.timesPerYear ?? 1);
    case 'school-day': {
      const count = eachDay(yearStart, yearEnd).filter((day) =>
        isSchoolDay(day, settings.terms, settings.holidays),
      ).length;
      return amount * count;
    }
    default:
      return 0;
  }
}

/**
 * Per-account and mixed estimates for the calendar year of `year`.
 * Rules pointing to an unknown account are ignored so mixed always equals
 * the sum of the per-account totals.
 */
export function getEstimates(
  rules: RecurringRule[],
  accounts: Account[],
  settings: Pick<AppSettings, 'terms' | 'holidays'>,
  year: number,
): Estimates {
  const byAccount: Record<string, EstimateSummary> = {};
  for (const account of accounts) byAccount[account.id] = emptySummary();

  for (const rule of rules) {
    if (!rule.enabled) continue;
    const summary = byAccount[rule.accountId];
    if (!summary) continue;

    const amounts = toEstimateAmounts(getRuleYearlyMinor(rule, year, settings));
    const bucket = rule.type === 'income' ? summary.income : summary.expense;
    bucket.dailyMinor += amounts.dailyMinor;
    bucket.weeklyMinor += amounts.weeklyMinor;
    bucket.monthlyMinor += amounts.monthlyMinor;
    bucket.yearlyMinor += amounts.yearlyMinor;
  }

  const mixed = emptySummary();
  for (const summary of Object.values(byAccount)) {
    for (const kind of ['income', 'expense'] as const) {
      mixed[kind].dailyMinor += summary[kind].dailyMinor;
      mixed[kind].weeklyMinor += summary[kind].weeklyMinor;
      mixed[kind].monthlyMinor += summary[kind].monthlyMinor;
      mixed[kind].yearlyMinor += summary[kind].yearlyMinor;
    }
  }

  return { mixed, byAccount };
}
