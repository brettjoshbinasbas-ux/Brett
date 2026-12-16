import { useEffect, useMemo, useState } from 'react';
import { Bell, Plus, X } from 'lucide-react';
import type {
  Account,
  CategoryType,
  Debt,
  Holiday,
  NewDebtInput,
  NewTransactionInput,
  NotificationSettings,
  RecurringRule,
  RepayDebtInput,
  SchoolTerm,
  Transaction,
} from './types/finance';
import {
  DEFAULT_MONTHLY_BUDGET_MINOR,
  loadData,
  saveData,
  type AppData,
} from './lib/storage';
import {
  getAccountBalances,
  getMonthKey,
  getMonthlyTotals,
  getPaceIndicator,
  getSafeToSpend,
} from './lib/calculations';
import { loadPreferences, savePreferences } from './lib/preferences';
import { addDays, toDateKey } from './lib/calendar';
import {
  confirmPlannedItem,
  getItemsForDate,
  getOverdueItems,
  refreshPendingItems,
  skipPlannedItem,
} from './lib/automation';
import {
  getDueNotification,
  loadSentNotifications,
  markNotificationSent,
  saveSentNotifications,
  type DueNotification,
} from './lib/notifications';
import { getCheckStreak, getOnPlanDaysInMonth } from './lib/streak';
import { Header } from './components/Header';
import { SafeToSpendCard } from './components/SafeToSpendCard';
import { PaceBanner } from './components/PaceBanner';
import { QuickActions } from './components/QuickActions';
import { QuickAddSheet, type QuickAddMode } from './components/QuickAddSheet';
import { CashflowSummary } from './components/CashflowSummary';
import { ManageModal } from './components/ManageModal';
import { TodayChecklist } from './components/TodayChecklist';
import { SettingsModal } from './components/SettingsModal';
import { BottomNav, type AppTab } from './components/BottomNav';
import { PlanScreen } from './components/PlanScreen';
import { TrackScreen } from './components/TrackScreen';
import { MoreScreen } from './components/MoreScreen';

function parseLocalDay(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function App() {
  const [data, setData] = useState<AppData>(() => {
    const initial = loadData();
    const start = new Date();
    const plannedItems = refreshPendingItems(
      initial.plannedItems,
      initial.settings.rules,
      start,
      addDays(start, 7),
      initial.settings,
    );
    return { ...initial, plannedItems };
  });
  const [quickAddMode, setQuickAddMode] = useState<QuickAddMode | null>(null);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [reminder, setReminder] = useState<DueNotification | null>(null);
  const [tab, setTab] = useState<AppTab>('today');

  const [now, setNow] = useState(() => new Date());
  const todayKey = toDateKey(now);
  const monthKey = getMonthKey(now);
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  useEffect(() => {
    saveData(data);
  }, [data]);

  // Tick often enough for the 12:00 and 21:00 reminders, and to roll over at midnight.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  // Expected items for today and the next 7 days. Refresh again when the day changes.
  useEffect(() => {
    const start = parseLocalDay(todayKey);
    setData((previous) => {
      const plannedItems = refreshPendingItems(
        previous.plannedItems,
        previous.settings.rules,
        start,
        addDays(start, 7),
        previous.settings,
      );
      const isSame =
        plannedItems.length === previous.plannedItems.length &&
        plannedItems.every(
          (item, index) =>
            item.id === previous.plannedItems[index]?.id &&
            item.status === previous.plannedItems[index]?.status,
        );
      return isSame ? previous : { ...previous, plannedItems };
    });
  }, [todayKey]);

  const todayItems = useMemo(
    () => getItemsForDate(data.plannedItems, todayKey),
    [data.plannedItems, todayKey],
  );
  const overdueItems = useMemo(
    () => getOverdueItems(data.plannedItems, todayKey),
    [data.plannedItems, todayKey],
  );
  const pendingCount =
    todayItems.filter((item) => item.status === 'pending').length + overdueItems.length;

  // Fire at most one reminder per slot per day, only while the app is running.
  useEffect(() => {
    const due = getDueNotification(
      now,
      data.settings.notifications,
      pendingCount,
      loadSentNotifications(),
    );
    if (!due) return;
    saveSentNotifications(
      markNotificationSent(loadSentNotifications(), due.slot, due.dateKey),
    );
    setReminder(due);
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(due.title, { body: due.body });
      } catch {
        // Some browsers block the Notification constructor. The in-app banner still shows.
      }
    }
  }, [now, data.settings.notifications, pendingCount]);

  const monthBudgetMinor = data.budgets[monthKey]?.limitMinor ?? DEFAULT_MONTHLY_BUDGET_MINOR;
  const totals = useMemo(
    () => getMonthlyTotals(data.transactions, monthKey),
    [data.transactions, monthKey],
  );
  const balances = useMemo(
    () => getAccountBalances(data.accounts, data.transactions),
    [data.accounts, data.transactions],
  );
  const safeToSpend = getSafeToSpend(monthBudgetMinor, totals.expenseMinor, now);
  const pace = getPaceIndicator(monthBudgetMinor, totals.expenseMinor, now);
  const streakDays = useMemo(
    () => getCheckStreak(data.plannedItems, todayKey),
    [data.plannedItems, todayKey],
  );
  const onPlanDays = useMemo(
    () =>
      getOnPlanDaysInMonth(data.plannedItems, data.settings.rules, data.transactions, monthKey),
    [data.plannedItems, data.settings.rules, data.transactions, monthKey],
  );

  function updateNotifications(notifications: NotificationSettings) {
    setData((previous) => ({
      ...previous,
      settings: { ...previous.settings, notifications },
    }));
  }

  function updateTerms(terms: SchoolTerm[]) {
    setData((previous) => {
      const nextSettings = { ...previous.settings, terms };
      const start = parseLocalDay(todayKey);
      const plannedItems = refreshPendingItems(
        previous.plannedItems,
        nextSettings.rules,
        start,
        addDays(start, 7),
        nextSettings,
      );
      return { ...previous, settings: nextSettings, plannedItems };
    });
  }

  function updateHolidays(holidays: Holiday[]) {
    setData((previous) => {
      const nextSettings = { ...previous.settings, holidays };
      const start = parseLocalDay(todayKey);
      const plannedItems = refreshPendingItems(
        previous.plannedItems,
        nextSettings.rules,
        start,
        addDays(start, 7),
        nextSettings,
      );
      return { ...previous, settings: nextSettings, plannedItems };
    });
  }

  function updateRules(rules: RecurringRule[]) {
    setData((previous) => {
      const nextSettings = { ...previous.settings, rules };
      const start = parseLocalDay(todayKey);
      const plannedItems = refreshPendingItems(
        previous.plannedItems,
        nextSettings.rules,
        start,
        addDays(start, 7),
        nextSettings,
      );
      return { ...previous, settings: nextSettings, plannedItems };
    });
  }

  function addTransaction(input: NewTransactionInput) {
    const nowIso = new Date().toISOString();
    const transaction: Transaction = {
      id: createId(),
      type: input.type,
      amountMinor: input.amountMinor,
      accountId: input.accountId,
      categoryId: input.categoryId,
      ...(input.toAccountId ? { toAccountId: input.toAccountId } : {}),
      ...(input.debtId ? { debtId: input.debtId } : {}),
      ...(input.debtAction ? { debtAction: input.debtAction } : {}),
      ...(input.note ? { note: input.note } : {}),
      occurredAt: nowIso,
      createdAt: nowIso,
    };
    setData((previous) => ({
      ...previous,
      transactions: [...previous.transactions, transaction],
    }));

    // Remember the last-used account and category for faster next time.
    const prefs = loadPreferences();
    if (input.type === 'expense' || input.type === 'income') {
      savePreferences({
        ...prefs,
        lastAccountId: input.accountId,
        ...(input.type === 'expense'
          ? { lastExpenseCategoryId: input.categoryId }
          : { lastIncomeCategoryId: input.categoryId }),
      });
    } else if (input.type === 'transfer') {
      savePreferences({
        ...prefs,
        lastTransferFromId: input.accountId,
        ...(input.toAccountId ? { lastTransferToId: input.toAccountId } : {}),
      });
    } else if (input.type === 'lost') {
      savePreferences({ ...prefs, lastLostAccountId: input.accountId });
    }
  }

  function addDebt(input: NewDebtInput) {
    const nowIso = new Date().toISOString();
    const debtId = createId();
    const debt: Debt = {
      id: debtId,
      direction: input.direction,
      counterparty: input.counterparty,
      amountMinor: input.amountMinor,
      paidMinor: 0,
      ...(input.note ? { note: input.note } : {}),
      createdAt: nowIso,
    };
    const transaction: Transaction = {
      id: createId(),
      type: 'debt',
      amountMinor: input.amountMinor,
      accountId: input.accountId,
      categoryId: '',
      debtId,
      debtAction: input.direction === 'lent' ? 'lend' : 'borrow',
      ...(input.note ? { note: input.note } : {}),
      occurredAt: nowIso,
      createdAt: nowIso,
    };
    setData((previous) => ({
      ...previous,
      debts: [...previous.debts, debt],
      transactions: [...previous.transactions, transaction],
    }));
    savePreferences({ ...loadPreferences(), lastDebtAccountId: input.accountId });
  }

  function repayDebt(input: RepayDebtInput) {
    setData((previous) => {
      const debt = previous.debts.find((item) => item.id === input.debtId);
      if (!debt) return previous;
      const remainingMinor = Math.max(0, debt.amountMinor - debt.paidMinor);
      if (input.amountMinor <= 0 || input.amountMinor > remainingMinor) return previous;

      const nowIso = new Date().toISOString();
      const transaction: Transaction = {
        id: createId(),
        type: 'debt',
        amountMinor: input.amountMinor,
        accountId: input.accountId,
        categoryId: '',
        debtId: debt.id,
        debtAction: debt.direction === 'lent' ? 'repayment-in' : 'repayment-out',
        ...(input.note ? { note: input.note } : {}),
        occurredAt: nowIso,
        createdAt: nowIso,
      };
      return {
        ...previous,
        debts: previous.debts.map((item) =>
          item.id === debt.id ? { ...item, paidMinor: item.paidMinor + input.amountMinor } : item,
        ),
        transactions: [...previous.transactions, transaction],
      };
    });
    savePreferences({ ...loadPreferences(), lastDebtAccountId: input.accountId });
  }

  function deleteTransaction(id: string) {
    setData((previous) => {
      const tx = previous.transactions.find((item) => item.id === id);
      if (!tx) return previous;

      if (tx.type === 'debt' && tx.debtId) {
        const debt = previous.debts.find((item) => item.id === tx.debtId);
        const isRepayment = tx.debtAction === 'repayment-in' || tx.debtAction === 'repayment-out';
        if (debt && isRepayment) {
          return {
            ...previous,
            transactions: previous.transactions.filter((item) => item.id !== id),
            debts: previous.debts.map((item) =>
              item.id === debt.id
                ? { ...item, paidMinor: Math.max(0, item.paidMinor - tx.amountMinor) }
                : item,
            ),
          };
        }
        if (debt) {
          // Deleting the opening lend/borrow removes that debt and its linked records.
          return {
            ...previous,
            debts: previous.debts.filter((item) => item.id !== debt.id),
            transactions: previous.transactions.filter((item) => item.debtId !== debt.id),
          };
        }
      }

      return {
        ...previous,
        transactions: previous.transactions.filter((item) => item.id !== id),
      };
    });
  }

  function updateAccount(account: Account) {
    setData((previous) => ({
      ...previous,
      accounts: previous.accounts.map((item) => (item.id === account.id ? account : item)),
    }));
  }

  function addAccount(name: string, initialBalanceMinor: number) {
    const nowIso = new Date().toISOString();
    const account: Account = {
      id: createId(),
      name,
      type: 'cash',
      initialBalanceMinor,
      createdAt: nowIso,
    };
    setData((previous) => ({
      ...previous,
      accounts: [...previous.accounts, account],
    }));
  }

  function deleteAccount(id: string) {
    setData((previous) => ({
      ...previous,
      accounts: previous.accounts.filter((account) => account.id !== id),
    }));
  }

  function addCategory(name: string, type: CategoryType) {
    const nowIso = new Date().toISOString();
    setData((previous) => ({
      ...previous,
      categories: [
        ...previous.categories,
        { id: createId(), name, type, icon: '🏷️', createdAt: nowIso },
      ],
    }));
  }

  function deleteCategory(id: string) {
    setData((previous) => ({
      ...previous,
      categories: previous.categories.filter((category) => category.id !== id),
    }));
  }

  function saveBudget(limitMinor: number) {
    setData((previous) => {
      const existing = previous.budgets[monthKey];
      const [year, month] = monthKey.split('-').map(Number);
      return {
        ...previous,
        budgets: {
          ...previous.budgets,
          [monthKey]: {
            id: existing?.id ?? `budget-${monthKey}`,
            year,
            month,
            limitMinor,
            createdAt: existing?.createdAt ?? new Date().toISOString(),
          },
        },
      };
    });
  }

  function confirmItem(itemId: string) {
    setData((previous) => {
      const item = previous.plannedItems.find((entry) => entry.id === itemId);
      if (!item || item.status !== 'pending') return previous;
      const rule = previous.settings.rules.find((entry) => entry.id === item.ruleId);
      if (!rule) return previous;
      const { item: nextItem, transaction } = confirmPlannedItem(item, rule, createId());
      return {
        ...previous,
        plannedItems: previous.plannedItems.map((entry) =>
          entry.id === itemId ? nextItem : entry,
        ),
        transactions: [...previous.transactions, transaction],
      };
    });
  }

  function skipItem(itemId: string) {
    setData((previous) => {
      const item = previous.plannedItems.find((entry) => entry.id === itemId);
      if (!item || item.status !== 'pending') return previous;
      return {
        ...previous,
        plannedItems: previous.plannedItems.map((entry) =>
          entry.id === itemId ? skipPlannedItem(entry) : entry,
        ),
      };
    });
  }

  return (
    <div className="app-shell min-h-screen text-slate-100 antialiased">
      {reminder && (
        <div
          role="status"
          className="fixed left-1/2 top-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-start gap-3 rounded-2xl border border-emerald-500/40 bg-slate-900 p-4 shadow-2xl"
        >
          <Bell className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-100">{reminder.title}</p>
            <p className="mt-0.5 text-sm text-slate-400">{reminder.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setReminder(null)}
            aria-label="Dismiss reminder"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pb-32 pt-6 sm:px-6 sm:pt-10">
        <Header
          monthLabel={monthLabel}
          budgetMinor={monthBudgetMinor}
          onSaveBudget={saveBudget}
        />

        {tab === 'today' && (
          <>
            <SafeToSpendCard safeToSpend={safeToSpend} />
            <PaceBanner pace={pace} />
            <TodayChecklist
              todayKey={todayKey}
              todayItems={todayItems}
              overdueItems={overdueItems}
              rules={data.settings.rules}
              accounts={data.accounts}
              streakDays={streakDays}
              onPlanDays={onPlanDays}
              onConfirm={confirmItem}
              onSkip={skipItem}
            />
            <QuickActions onSelect={(mode) => setQuickAddMode(mode)} />
          </>
        )}

        {tab === 'plan' && (
          <PlanScreen
            accounts={data.accounts}
            transactions={data.transactions}
            monthBudgetMinor={monthBudgetMinor}
            settings={data.settings}
            plannedItems={data.plannedItems}
            now={now}
            onRulesChange={updateRules}
          />
        )}

        {tab === 'track' && (
          <>
            <CashflowSummary totals={totals} accounts={data.accounts} balances={balances} />
            <TrackScreen
              transactions={data.transactions}
              accounts={data.accounts}
              categories={data.categories}
              debts={data.debts}
              onDelete={deleteTransaction}
            />
          </>
        )}

        {tab === 'more' && (
          <MoreScreen
            accounts={data.accounts}
            debts={data.debts}
            onManage={() => setIsManageOpen(true)}
            onSettings={() => setIsSettingsOpen(true)}
            onOpenDebt={() => setQuickAddMode('debt')}
          />
        )}
      </main>

      <BottomNav active={tab} onChange={setTab} />

      {tab !== 'more' && (
        <button
          type="button"
          onClick={() => setQuickAddMode('expense')}
          aria-label="Add transaction"
          className="fixed bottom-24 right-5 z-40 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 active:scale-95 sm:bottom-8 sm:right-8"
        >
          <Plus className="h-8 w-8" strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}

      {quickAddMode && (
        <QuickAddSheet
          key={quickAddMode}
          initialMode={quickAddMode}
          categories={data.categories}
          accounts={data.accounts}
          debts={data.debts}
          onAddTransaction={addTransaction}
          onAddDebt={addDebt}
          onRepayDebt={repayDebt}
          onClose={() => setQuickAddMode(null)}
        />
      )}

      {isSettingsOpen && (
        <SettingsModal
          settings={data.settings}
          accounts={data.accounts}
          todayKey={todayKey}
          onNotificationsChange={updateNotifications}
          onTermsChange={updateTerms}
          onHolidaysChange={updateHolidays}
          onRulesChange={updateRules}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {isManageOpen && (
        <ManageModal
          accounts={data.accounts}
          categories={data.categories}
          transactions={data.transactions}
          onUpdateAccount={updateAccount}
          onAddAccount={addAccount}
          onDeleteAccount={deleteAccount}
          onAddCategory={addCategory}
          onDeleteCategory={deleteCategory}
          onClose={() => setIsManageOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
