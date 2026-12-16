import type {
  Account,
  AppSettings,
  Category,
  Debt,
  MonthlyBudget,
  PlannedItem,
  Transaction,
} from '../types/finance';
import { getMonthKey } from './calculations';
import {
  LEGACY_STORAGE_KEY,
  createDefaultSettings,
  createV2Categories,
  migrateV1ToV2,
  type LegacyAppData,
} from './migrate';

/**
 * Local-first persistence layer.
 * The UI only calls loadData() and saveData(). Swap these two functions for
 * Supabase/Postgres calls later; the rest of the app does not need to change.
 */

export const STORAGE_KEY = 'brett_data_v2';
export const STORAGE_VERSION = 2;
export const DEFAULT_MONTHLY_BUDGET_MINOR = 1_500_000; // ₱15,000.00

export interface AppData {
  version: number;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  /** Keyed by month key, e.g. "2026-12". */
  budgets: Record<string, MonthlyBudget>;
  debts: Debt[];
  plannedItems: PlannedItem[];
  settings: AppSettings;
}

export function createDefaultAccounts(now: string): Account[] {
  return [
    { id: 'acc-cash', name: 'Cash', type: 'cash', initialBalanceMinor: 0, createdAt: now },
    { id: 'acc-bank', name: 'Bank', type: 'bank', initialBalanceMinor: 0, createdAt: now },
    { id: 'acc-ewallet', name: 'E-Wallet', type: 'ewallet', initialBalanceMinor: 0, createdAt: now },
  ];
}

export function createDefaultCategories(now: string): Category[] {
  const expense: Array<[string, string, string]> = [
    ['food', 'Food', '🍜'],
    ['transport', 'Transport', '🚌'],
    ['bills', 'Bills', '🧾'],
    ['shopping', 'Shopping', '🛍️'],
    ['entertainment', 'Entertainment', '🎬'],
    ['other-expense', 'Other', '📦'],
  ];
  const income: Array<[string, string, string]> = [
    ['salary', 'Salary', '💼'],
    ['allowance', 'Allowance', '🎁'],
    ['freelance', 'Freelance', '💻'],
    ['other-income', 'Other', '➕'],
  ];

  return [
    ...expense.map(([id, name, icon]) => ({
      id: `cat-${id}`,
      name,
      type: 'expense' as const,
      icon,
      createdAt: now,
    })),
    ...income.map(([id, name, icon]) => ({
      id: `cat-${id}`,
      name,
      type: 'income' as const,
      icon,
      createdAt: now,
    })),
  ];
}

export function createDefaultBudget(monthKey: string, now: string): MonthlyBudget {
  const [year, month] = monthKey.split('-').map(Number);
  return {
    id: `budget-${monthKey}`,
    year,
    month,
    limitMinor: DEFAULT_MONTHLY_BUDGET_MINOR,
    createdAt: now,
  };
}

/** Fresh seed data for a new user. */
export function createInitialData(today: Date = new Date()): AppData {
  const now = today.toISOString();
  const monthKey = getMonthKey(today);
  const accounts = createDefaultAccounts(now);
  return {
    version: STORAGE_VERSION,
    accounts,
    categories: [...createDefaultCategories(now), ...createV2Categories(now)],
    transactions: [],
    budgets: { [monthKey]: createDefaultBudget(monthKey, now) },
    debts: [],
    plannedItems: [],
    settings: createDefaultSettings(now, accounts),
  };
}

/** True when a value has the full v2 shape. */
export function isValidData(value: unknown): value is AppData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<AppData>;
  if (data.version !== STORAGE_VERSION) return false;
  if (!Array.isArray(data.accounts)) return false;
  if (!Array.isArray(data.categories)) return false;
  if (!Array.isArray(data.transactions)) return false;
  if (typeof data.budgets !== 'object' || data.budgets === null || Array.isArray(data.budgets)) {
    return false;
  }
  if (!Array.isArray(data.debts)) return false;
  if (!Array.isArray(data.plannedItems)) return false;

  const settings = data.settings as Partial<AppSettings> | undefined;
  if (typeof settings !== 'object' || settings === null) return false;
  if (!Array.isArray(settings.terms)) return false;
  if (!Array.isArray(settings.holidays)) return false;
  if (!Array.isArray(settings.rules)) return false;

  const notifications = settings.notifications;
  if (typeof notifications !== 'object' || notifications === null) return false;
  if (typeof notifications.enabled !== 'boolean') return false;
  if (typeof notifications.middayTime !== 'string') return false;
  if (typeof notifications.eveningTime !== 'string') return false;

  return true;
}

function isLegacyData(value: unknown): value is LegacyAppData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<LegacyAppData>;
  return (
    data.version === 1 &&
    Array.isArray(data.accounts) &&
    Array.isArray(data.categories) &&
    Array.isArray(data.transactions) &&
    typeof data.budgets === 'object' &&
    data.budgets !== null &&
    !Array.isArray(data.budgets)
  );
}

/**
 * Load state from localStorage.
 * - Valid v2 data is returned as-is.
 * - Old v1 data is migrated to v2, saved under the v2 key, and the v1 key is removed.
 * - Missing or invalid data returns fresh seed data.
 */
export function loadData(today: Date = new Date()): AppData {
  try {
    const storage = window.localStorage;

    const rawV2 = storage.getItem(STORAGE_KEY);
    let data: AppData | null = null;
    if (rawV2) {
      const parsed: unknown = JSON.parse(rawV2);
      if (isValidData(parsed)) data = parsed;
    }

    if (!data) {
      const rawV1 = storage.getItem(LEGACY_STORAGE_KEY);
      if (rawV1) {
        const legacy: unknown = JSON.parse(rawV1);
        if (isLegacyData(legacy)) {
          data = migrateV1ToV2(legacy);
          saveData(data);
          storage.removeItem(LEGACY_STORAGE_KEY);
        }
      }
    }

    if (!data) return createInitialData(today);

    // Ensure the current month always has a budget entry.
    const monthKey = getMonthKey(today);
    if (!data.budgets[monthKey]) {
      data.budgets[monthKey] = createDefaultBudget(monthKey, today.toISOString());
    }
    return data;
  } catch {
    return createInitialData(today);
  }
}

/** Persist state to localStorage. */
export function saveData(data: AppData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage may be full or blocked. The app keeps working in memory.
  }
}
