import type {
  Account,
  AppSettings,
  Category,
  MonthlyBudget,
  RecurringRule,
  SchoolTerm,
  Transaction,
} from '../types/finance';
import type { AppData } from './storage';

export const LEGACY_STORAGE_KEY = 'brett_data_v1';

/** Shape of the old v1 localStorage data. */
export interface LegacyAppData {
  version: 1;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Record<string, MonthlyBudget>;
}

/** Expense categories added in v2. Added on migration only if the id is missing. */
const NEW_V2_CATEGORIES: Array<[string, string, string]> = [
  ['load', 'Load', '📱'],
  ['subscriptions', 'Subscriptions', '🤖'],
  ['hangout', 'Hangouts', '🧋'],
  ['snacks', 'Snacks', '🍿'],
  ['games', 'Games', '🎮'],
  ['holiday', 'Holiday', '🎄'],
  ['lost', 'Lost money', '💸'],
];

export function createV2Categories(now: string): Category[] {
  return NEW_V2_CATEGORIES.map(([id, name, icon]) => ({
    id: `cat-${id}`,
    name,
    type: 'expense' as const,
    icon,
    createdAt: now,
  }));
}

export function createDefaultTerms(): SchoolTerm[] {
  return [
    { id: 'term-2026-sem1', name: 'Sem 1 2026', start: '2026-08-03', end: '2026-12-18' },
    { id: 'term-2027-sem2', name: 'Sem 2 2026-2027', start: '2027-01-11', end: '2027-05-29' },
  ];
}

function resolveAccountId(accounts: Account[], preferredId: string): string {
  if (accounts.length === 0) return preferredId;
  if (accounts.some((account) => account.id === preferredId)) return preferredId;
  return accounts[0].id;
}

/** Stingy default rules, in minor units. */
export function createDefaultRules(now: string, accounts: Account[] = []): RecurringRule[] {
  const cashId = resolveAccountId(accounts, 'acc-cash');
  const ewalletId = resolveAccountId(accounts, 'acc-ewallet');

  return [
    // Auto-generated daily rules.
    {
      id: 'rule-allowance',
      name: 'Allowance',
      type: 'income',
      amountMinor: 100_000,
      accountId: cashId,
      categoryId: 'cat-allowance',
      frequency: 'weekly',
      weekday: 0,
      schoolOnly: true,
      optional: false,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-load',
      name: 'Load',
      type: 'expense',
      amountMinor: 11_000,
      accountId: ewalletId,
      categoryId: 'cat-load',
      frequency: 'weekly',
      weekday: 0,
      optional: false,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-transport',
      name: 'Transport',
      type: 'expense',
      amountMinor: 10_000,
      accountId: cashId,
      categoryId: 'cat-transport',
      frequency: 'school-day',
      optional: false,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-school-food',
      name: 'School food',
      type: 'expense',
      amountMinor: 5_000,
      accountId: cashId,
      categoryId: 'cat-food',
      frequency: 'school-day',
      optional: false,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-ai',
      name: 'AI subscription',
      type: 'expense',
      amountMinor: 30_000,
      accountId: ewalletId,
      categoryId: 'cat-subscriptions',
      frequency: 'monthly',
      dayOfMonth: 1,
      optional: false,
      enabled: true,
      createdAt: now,
    },

    // Optional plan rules: counted in estimates, logged with one tap.
    {
      id: 'rule-online-shopping',
      name: 'Online shopping',
      type: 'expense',
      amountMinor: 30_000,
      accountId: ewalletId,
      categoryId: 'cat-shopping',
      frequency: 'monthly',
      dayOfMonth: 15,
      optional: true,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-hangout',
      name: 'Friend hangout',
      type: 'expense',
      amountMinor: 10_000,
      accountId: cashId,
      categoryId: 'cat-hangout',
      frequency: 'monthly',
      dayOfMonth: 20,
      optional: true,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-study-snacks',
      name: 'Study snacks',
      type: 'expense',
      amountMinor: 10_000,
      accountId: cashId,
      categoryId: 'cat-snacks',
      frequency: 'monthly',
      dayOfMonth: 10,
      optional: true,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-malls',
      name: 'Malls',
      type: 'expense',
      amountMinor: 50_000,
      accountId: cashId,
      categoryId: 'cat-shopping',
      frequency: 'every-months',
      everyMonths: 3,
      dayOfMonth: 15,
      optional: true,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-finals-hangout',
      name: 'Finals hangout',
      type: 'expense',
      amountMinor: 30_000,
      accountId: cashId,
      categoryId: 'cat-hangout',
      frequency: 'yearly',
      month: 12,
      dayOfMonth: 15,
      timesPerYear: 2,
      optional: true,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-games',
      name: 'Games',
      type: 'expense',
      amountMinor: 10_000,
      accountId: ewalletId,
      categoryId: 'cat-games',
      frequency: 'yearly',
      month: 6,
      dayOfMonth: 15,
      timesPerYear: 3,
      optional: true,
      enabled: true,
      createdAt: now,
    },
    {
      id: 'rule-holiday',
      name: 'December holiday',
      type: 'expense',
      amountMinor: 100_000,
      accountId: cashId,
      categoryId: 'cat-holiday',
      frequency: 'yearly',
      month: 12,
      dayOfMonth: 1,
      timesPerYear: 1,
      optional: true,
      enabled: true,
      createdAt: now,
    },
  ];
}

export function createDefaultSettings(now: string, accounts: Account[] = []): AppSettings {
  return {
    terms: createDefaultTerms(),
    holidays: [],
    notifications: {
      enabled: false,
      middayTime: '12:00',
      eveningTime: '21:00',
    },
    rules: createDefaultRules(now, accounts),
  };
}

/**
 * Pure migration from v1 saved data to v2.
 * Keeps every old account, category, transaction, and budget unchanged.
 * Adds empty new collections, default settings/rules, and new v2 categories.
 */
export function migrateV1ToV2(
  old: LegacyAppData,
  now: string = new Date().toISOString(),
): AppData {
  const existingCategoryIds = new Set(old.categories.map((category) => category.id));
  const addedCategories = createV2Categories(now).filter(
    (category) => !existingCategoryIds.has(category.id),
  );

  return {
    version: 2,
    accounts: old.accounts.map((account) => ({ ...account })),
    categories: [...old.categories.map((category) => ({ ...category })), ...addedCategories],
    transactions: old.transactions.map((transaction) => ({ ...transaction })),
    budgets: { ...old.budgets },
    debts: [],
    plannedItems: [],
    settings: createDefaultSettings(now, old.accounts),
  };
}
