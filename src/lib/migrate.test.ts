import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  Account,
  Category,
  MonthlyBudget,
  Transaction,
} from '../types/finance';
import {
  LEGACY_STORAGE_KEY,
  createDefaultRules,
  createDefaultSettings,
  createDefaultTerms,
  migrateV1ToV2,
  type LegacyAppData,
} from './migrate';
import {
  STORAGE_KEY,
  createInitialData,
  isValidData,
  loadData,
  saveData,
  type AppData,
} from './storage';

const NOW = '2026-12-16T04:00:00.000Z';

function makeAccount(id: string, name = 'Wallet'): Account {
  return { id, name, type: 'cash', initialBalanceMinor: 12345, createdAt: NOW };
}

function makeCategory(id: string, name = 'Snacks', type: 'expense' | 'income' = 'expense'): Category {
  return { id, name, type, icon: '🍜', createdAt: NOW };
}

function makeTx(id: string): Transaction {
  return {
    id,
    type: 'expense',
    amountMinor: 2500,
    accountId: 'acc-main',
    categoryId: 'cat-snacks',
    note: 'Chips',
    occurredAt: NOW,
    createdAt: NOW,
  };
}

function makeLegacy(): LegacyAppData {
  const budget: MonthlyBudget = {
    id: 'budget-2026-12',
    year: 2026,
    month: 12,
    limitMinor: 2_000_000,
    createdAt: NOW,
  };
  return {
    version: 1,
    accounts: [makeAccount('acc-main', 'Main Wallet')],
    categories: [makeCategory('cat-snacks'), makeCategory('cat-load', 'My Load', 'expense')],
    transactions: [makeTx('tx-1')],
    budgets: { '2026-12': budget },
  };
}

describe('migrateV1ToV2', () => {
  it('keeps every old account, category, transaction, and budget', () => {
    const old = makeLegacy();
    const migrated = migrateV1ToV2(old, NOW);

    expect(migrated.version).toBe(2);
    expect(migrated.accounts).toEqual(old.accounts);
    expect(migrated.transactions).toEqual(old.transactions);
    expect(migrated.budgets).toEqual(old.budgets);
    // Old categories are still first, in the same order.
    expect(migrated.categories.slice(0, old.categories.length)).toEqual(old.categories);
  });

  it('does not mutate the old data', () => {
    const old = makeLegacy();
    const snapshot = JSON.stringify(old);
    migrateV1ToV2(old, NOW);
    expect(JSON.stringify(old)).toBe(snapshot);
  });

  it('adds the new v2 collections as empty', () => {
    const migrated = migrateV1ToV2(makeLegacy(), NOW);
    expect(migrated.debts).toEqual([]);
    expect(migrated.plannedItems).toEqual([]);
  });

  it('adds default settings, terms, and rules', () => {
    const migrated = migrateV1ToV2(makeLegacy(), NOW);
    expect(migrated.settings.terms).toEqual(createDefaultTerms());
    expect(migrated.settings.terms).toHaveLength(2);
    expect(migrated.settings.holidays).toEqual([]);
    expect(migrated.settings.notifications).toEqual({
      enabled: false,
      middayTime: '12:00',
      eveningTime: '21:00',
    });
    expect(migrated.settings.rules).toHaveLength(12);
    expect(migrated.settings.rules.filter((rule) => !rule.optional)).toHaveLength(5);
    expect(migrated.settings.rules.filter((rule) => rule.optional)).toHaveLength(7);
  });

  it('adds new v2 categories but never duplicates an existing category id', () => {
    const migrated = migrateV1ToV2(makeLegacy(), NOW);
    const ids = migrated.categories.map((category) => category.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Old 'cat-snacks' and old 'cat-load' ("My Load") are kept, not replaced.
    expect(migrated.categories.find((category) => category.id === 'cat-load')?.name).toBe('My Load');
    // 2 old categories (cat-snacks, cat-load) + 5 new v2 categories.
    // cat-load and cat-snacks already existed, so they are not added again.
    expect(migrated.categories).toHaveLength(7);
    expect(ids).toContain('cat-subscriptions');
    expect(ids).toContain('cat-lost');
  });

  it('points rules at the first account when the starter account ids are gone', () => {
    const migrated = migrateV1ToV2(makeLegacy(), NOW);
    for (const rule of migrated.settings.rules) {
      expect(rule.accountId).toBe('acc-main');
    }
  });

  it('keeps starter account ids when they exist', () => {
    const old: LegacyAppData = {
      ...makeLegacy(),
      accounts: [
        makeAccount('acc-cash', 'Cash'),
        makeAccount('acc-ewallet', 'E-Wallet'),
      ],
    };
    const rules = createDefaultRules(NOW, old.accounts);
    expect(rules.find((rule) => rule.id === 'rule-allowance')?.accountId).toBe('acc-cash');
    expect(rules.find((rule) => rule.id === 'rule-load')?.accountId).toBe('acc-ewallet');
  });

  it('produces data that passes isValidData', () => {
    expect(isValidData(migrateV1ToV2(makeLegacy(), NOW))).toBe(true);
  });

  it('matches a fresh default setup when old data was the default v1 seed', () => {
    const initial = createInitialData(new Date(2026, 11, 16));
    const migrated = migrateV1ToV2(
      {
        version: 1,
        accounts: initial.accounts,
        categories: initial.categories.filter((c) => c.createdAt === initial.accounts[0].createdAt && !c.id.startsWith('cat-load') && !c.id.startsWith('cat-subscriptions') && !c.id.startsWith('cat-hangout') && !c.id.startsWith('cat-snacks') && !c.id.startsWith('cat-games') && !c.id.startsWith('cat-holiday') && !c.id.startsWith('cat-lost')),
        transactions: [],
        budgets: initial.budgets,
      },
      initial.accounts[0].createdAt,
    );
    expect(migrated.categories).toHaveLength(initial.categories.length);
    expect(migrated.settings.rules.map((rule) => rule.id)).toEqual(
      initial.settings.rules.map((rule) => rule.id),
    );
  });
});

describe('isValidData', () => {
  it('accepts fresh initial data', () => {
    const data = createInitialData(new Date(2026, 11, 16));
    expect(isValidData(data)).toBe(true);
  });

  it('rejects v1 data and unknown versions', () => {
    expect(isValidData(makeLegacy())).toBe(false);
    const data = createInitialData(new Date(2026, 11, 16));
    expect(isValidData({ ...data, version: 3 })).toBe(false);
  });

  it('rejects missing new collections or broken settings', () => {
    const data: AppData = createInitialData(new Date(2026, 11, 16));
    expect(isValidData({ ...data, debts: undefined })).toBe(false);
    expect(isValidData({ ...data, plannedItems: undefined })).toBe(false);
    expect(isValidData({ ...data, settings: undefined })).toBe(false);
    expect(isValidData({ ...data, settings: { ...data.settings, rules: undefined } })).toBe(false);
    expect(
      isValidData({
        ...data,
        settings: { ...data.settings, notifications: { enabled: 'yes' } },
      }),
    ).toBe(false);
    expect(isValidData(null)).toBe(false);
    expect(isValidData('hello')).toBe(false);
  });
});

class FakeStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
}

describe('loadData migration path', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('migrates v1 data, saves it under the v2 key, and removes the v1 key', () => {
    const storage = new FakeStorage();
    storage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(makeLegacy()));
    vi.stubGlobal('window', { localStorage: storage });

    const loaded = loadData(new Date(2026, 11, 16));

    expect(loaded.version).toBe(2);
    expect(loaded.transactions).toHaveLength(1);
    expect(loaded.accounts[0].name).toBe('Main Wallet');
    expect(loaded.budgets['2026-12'].limitMinor).toBe(2_000_000);
    expect(storage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
    const savedV2 = JSON.parse(storage.getItem(STORAGE_KEY) as string) as AppData;
    expect(isValidData(savedV2)).toBe(true);
    expect(savedV2.settings.rules).toHaveLength(12);
  });

  it('returns fresh seed data when there is no saved data', () => {
    const storage = new FakeStorage();
    vi.stubGlobal('window', { localStorage: storage });

    const loaded = loadData(new Date(2026, 11, 16));
    expect(loaded.version).toBe(2);
    expect(loaded.accounts.map((account) => account.id)).toEqual(['acc-cash', 'acc-bank', 'acc-ewallet']);
    expect(loaded.settings.rules).toHaveLength(12);
  });

  it('saves and loads v2 data unchanged apart from adding the current month budget', () => {
    const storage = new FakeStorage();
    vi.stubGlobal('window', { localStorage: storage });

    const data = createInitialData(new Date(2026, 11, 16));
    const edited: AppData = {
      ...data,
      debts: [
        {
          id: 'debt-1',
          direction: 'lent',
          counterparty: 'Mia',
          amountMinor: 5000,
          paidMinor: 0,
          createdAt: NOW,
        },
      ],
    };
    saveData(edited);

    const loaded = loadData(new Date(2027, 0, 5));
    expect(loaded.debts).toEqual(edited.debts);
    expect(loaded.budgets['2027-01']).toBeDefined();
    expect(loaded.budgets['2026-12']).toEqual(edited.budgets['2026-12']);
  });

  it('falls back to seed data when saved v2 data is corrupt', () => {
    const storage = new FakeStorage();
    storage.setItem(STORAGE_KEY, '{not json');
    vi.stubGlobal('window', { localStorage: storage });

    const loaded = loadData(new Date(2026, 11, 16));
    expect(loaded.version).toBe(2);
    expect(loaded.transactions).toEqual([]);
  });

  it('falls back to seed data when saved v1 data is corrupt', () => {
    const storage = new FakeStorage();
    storage.setItem(LEGACY_STORAGE_KEY, '{not json');
    vi.stubGlobal('window', { localStorage: storage });

    const loaded = loadData(new Date(2026, 11, 16));
    expect(loaded.version).toBe(2);
    expect(loaded.transactions).toEqual([]);
  });

  it('createDefaultSettings builds settings that pass the shape check', () => {
    const accounts = [makeAccount('acc-main')];
    const settings = createDefaultSettings(NOW, accounts);
    expect(settings.rules).toHaveLength(12);
    expect(settings.rules.every((rule) => rule.accountId === 'acc-main')).toBe(true);
  });
});
