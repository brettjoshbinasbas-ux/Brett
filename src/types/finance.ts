/**
 * Shared finance types for BRETT.
 * Money rule: every field ending in `Minor` is an integer in minor units (centavos).
 * Never pass a float or a major-unit value to a `*Minor` field.
 */

export type AccountType = 'cash' | 'bank' | 'ewallet';

export type TransactionType = 'income' | 'expense' | 'transfer' | 'debt' | 'lost';

/**
 * Which way money moves on a debt transaction.
 * `lend` and `repayment-out` take money out. `borrow` and `repayment-in` bring money in.
 */
export type DebtAction = 'lend' | 'borrow' | 'repayment-in' | 'repayment-out';

/** Categories group only income and expense transactions. */
export type CategoryType = 'income' | 'expense';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  /** Integer minor units (centavos). Starting balance before any transactions. */
  initialBalanceMinor: number;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  /** Emoji or icon key shown on the category chip. */
  icon?: string;
  /** Tailwind-safe hex color for the category chip. */
  color?: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Integer minor units (centavos). Always positive; `type` gives the sign. */
  amountMinor: number;
  /** Source account, or the only account for income/expense/lost. */
  accountId: string;
  categoryId: string;
  /** Transfer target account. Only used when `type === 'transfer'`. */
  toAccountId?: string;
  /** Debt record this transaction belongs to. Only used when `type === 'debt'`. */
  debtId?: string;
  /** Cash direction of a debt transaction. Only used when `type === 'debt'`. */
  debtAction?: DebtAction;
  note?: string;
  /** ISO date string. */
  occurredAt: string;
  createdAt: string;
}

/** Fields the UI sends when the user saves a new transaction. */
export interface NewTransactionInput {
  type: TransactionType;
  /** Integer minor units (centavos). Must be a positive integer. */
  amountMinor: number;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  debtId?: string;
  debtAction?: DebtAction;
  note?: string;
}

export interface MonthlyBudget {
  id: string;
  /** 1–12. */
  month: number;
  year: number;
  /** Integer minor units (centavos). Monthly spending limit. */
  limitMinor: number;
  createdAt: string;
}

/* ---------- Debt (simple lend / borrow, no interest) ---------- */

export type DebtDirection = 'lent' | 'borrowed';

export interface Debt {
  id: string;
  /** `lent` = you gave money and should get it back. `borrowed` = you owe it. */
  direction: DebtDirection;
  counterparty: string;
  /** Integer minor units (centavos). Total original amount. */
  amountMinor: number;
  /** Integer minor units (centavos). Total already repaid. */
  paidMinor: number;
  note?: string;
  createdAt: string;
}

/** Fields the UI sends when the user records a new lend or borrow. */
export interface NewDebtInput {
  direction: DebtDirection;
  counterparty: string;
  amountMinor: number;
  accountId: string;
  note?: string;
}

/** Fields the UI sends when the user records a repayment on an open debt. */
export interface RepayDebtInput {
  debtId: string;
  amountMinor: number;
  accountId: string;
  note?: string;
}

/* ---------- Recurring rules, planned items, settings ---------- */

export type RuleFrequency = 'weekly' | 'monthly' | 'every-months' | 'yearly' | 'school-day';

export interface RecurringRule {
  id: string;
  name: string;
  type: CategoryType;
  /** Integer minor units (centavos). Expected amount each time. */
  amountMinor: number;
  accountId: string;
  categoryId: string;
  frequency: RuleFrequency;
  /** 0 = Sunday … 6 = Saturday. For `weekly`. */
  weekday?: number;
  /** 1–31, clamped to the last day of short months. For `monthly`, `every-months`, `yearly`. */
  dayOfMonth?: number;
  /** 1–12. For `yearly`. */
  month?: number;
  /** 1 = every month, 3 = every 3 months. For `every-months`. */
  everyMonths?: number;
  /** How many times per year. For `yearly` estimates. Defaults to 1. */
  timesPerYear?: number;
  /** If true, a weekly rule only lands inside a school term (e.g. allowance). */
  schoolOnly?: boolean;
  /** Optional rules count in estimates but are not auto-generated as daily items. */
  optional?: boolean;
  enabled: boolean;
  createdAt: string;
}

export type PlannedItemStatus = 'pending' | 'confirmed' | 'skipped';

/** One expected occurrence of a rule on a specific local date. */
export interface PlannedItem {
  /** `${ruleId}:${YYYY-MM-DD}` — deterministic, so duplicates never appear. */
  id: string;
  ruleId: string;
  /** Local date key `YYYY-MM-DD`. */
  date: string;
  status: PlannedItemStatus;
  /** Set when the item is confirmed and a real transaction is created. */
  transactionId?: string;
}

/** A school term with inclusive local date keys `YYYY-MM-DD`. */
export interface SchoolTerm {
  id: string;
  name: string;
  start: string;
  end: string;
}

/** A single non-school day (local date key `YYYY-MM-DD`). */
export interface Holiday {
  id: string;
  date: string;
  name: string;
}

export interface NotificationSettings {
  enabled: boolean;
  /** Local 24-hour time, e.g. "12:00". */
  middayTime: string;
  /** Local 24-hour time, e.g. "21:00". */
  eveningTime: string;
}

export interface AppSettings {
  terms: SchoolTerm[];
  holidays: Holiday[];
  notifications: NotificationSettings;
  rules: RecurringRule[];
}
