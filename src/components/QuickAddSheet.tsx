import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import type {
  Account,
  Category,
  Debt,
  DebtDirection,
  NewDebtInput,
  NewTransactionInput,
  RepayDebtInput,
} from '../types/finance';
import { CURRENCY_SYMBOL } from '../config/currency';
import { getDebtSummary, type DebtWithRemaining } from '../lib/calculations';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../lib/money';
import { loadPreferences } from '../lib/preferences';

export type QuickAddMode = 'expense' | 'income' | 'transfer' | 'debt' | 'lost';

interface QuickAddSheetProps {
  initialMode: QuickAddMode;
  categories: Category[];
  accounts: Account[];
  debts: Debt[];
  onAddTransaction: (input: NewTransactionInput) => void;
  onAddDebt: (input: NewDebtInput) => void;
  onRepayDebt: (input: RepayDebtInput) => void;
  onClose: () => void;
}

const MODE_OPTIONS: Array<{ mode: QuickAddMode; label: string }> = [
  { mode: 'expense', label: 'Spend' },
  { mode: 'income', label: 'Income' },
  { mode: 'transfer', label: 'Transfer' },
  { mode: 'debt', label: 'Debt' },
  { mode: 'lost', label: 'Lost' },
];

const MODE_TITLES: Record<QuickAddMode, string> = {
  expense: 'Add spending',
  income: 'Add income',
  transfer: 'Move money',
  debt: 'Debt',
  lost: 'Lost money',
};

function pickAccountId(accounts: Account[], preferred?: string): string {
  if (preferred && accounts.some((account) => account.id === preferred)) return preferred;
  return accounts[0]?.id ?? '';
}

function pickCategoryId(
  categories: Category[],
  type: 'expense' | 'income',
  preferred?: string,
): string {
  const visible = categories.filter((category) => category.type === type);
  if (preferred && visible.some((category) => category.id === preferred)) return preferred;
  return visible[0]?.id ?? '';
}

function OptionPill({
  active,
  onClick,
  children,
  tone = 'emerald',
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: 'emerald' | 'sky';
}) {
  const activeClass =
    tone === 'sky'
      ? 'border-sky-400 bg-sky-500/15 text-sky-200'
      : 'border-emerald-400 bg-emerald-500/15 text-emerald-200';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium transition ${
        active ? activeClass : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
      }`}
    >
      {children}
    </button>
  );
}

function AccountPicker({
  label,
  accounts,
  value,
  onChange,
}: {
  label: string;
  accounts: Account[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-slate-400">{label}</p>
      <div className="flex flex-wrap gap-2">
        {accounts.map((account) => (
          <OptionPill
            key={account.id}
            tone="sky"
            active={account.id === value}
            onClick={() => onChange(account.id)}
          >
            {account.name}
          </OptionPill>
        ))}
      </div>
    </div>
  );
}

export function QuickAddSheet({
  initialMode,
  categories,
  accounts,
  debts,
  onAddTransaction,
  onAddDebt,
  onRepayDebt,
  onClose,
}: QuickAddSheetProps) {
  const [mode, setMode] = useState<QuickAddMode>(initialMode);
  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [debtDirection, setDebtDirection] = useState<DebtDirection>('lent');
  const [repayDebtId, setRepayDebtId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const openDebts = useMemo(() => getDebtSummary(debts).openDebts, [debts]);
  const repayDebt = repayDebtId
    ? (openDebts.find((debt) => debt.id === repayDebtId) ?? null)
    : null;

  const visibleCategories = useMemo(
    () =>
      categories.filter((category) =>
        mode === 'income' ? category.type === 'income' : category.type === 'expense',
      ),
    [categories, mode],
  );

  // Pre-select the first category so logging takes fewer taps.
  const activeCategoryId =
    (mode === 'expense' || mode === 'income') &&
    visibleCategories.some((category) => category.id === categoryId)
      ? categoryId
      : mode === 'expense' || mode === 'income'
        ? (visibleCategories[0]?.id ?? '')
        : '';

  function applyDefaults(nextMode: QuickAddMode, clearAmount = true) {
    const prefs = loadPreferences();
    setMode(nextMode);
    setError('');
    if (clearAmount) setAmountText('');
    setRepayDebtId(null);

    if (nextMode === 'expense' || nextMode === 'income') {
      setAccountId(pickAccountId(accounts, prefs.lastAccountId));
      setCategoryId(
        pickCategoryId(
          categories,
          nextMode,
          nextMode === 'expense' ? prefs.lastExpenseCategoryId : prefs.lastIncomeCategoryId,
        ),
      );
    } else if (nextMode === 'transfer') {
      const from = pickAccountId(accounts, prefs.lastTransferFromId ?? prefs.lastAccountId);
      const to =
        pickAccountId(
          accounts.filter((account) => account.id !== from),
          prefs.lastTransferToId,
        ) || from;
      setAccountId(from);
      setToAccountId(to);
    } else if (nextMode === 'lost') {
      setAccountId(pickAccountId(accounts, prefs.lastLostAccountId ?? prefs.lastAccountId));
    } else {
      setAccountId(pickAccountId(accounts, prefs.lastDebtAccountId ?? prefs.lastAccountId));
    }
  }

  useEffect(() => {
    applyDefaults(initialMode);
    // Run once when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function switchMode(nextMode: QuickAddMode) {
    if (nextMode === mode && !repayDebtId) return;
    setCounterparty('');
    setNote('');
    applyDefaults(nextMode);
  }

  function startRepayment(debt: DebtWithRemaining) {
    const prefs = loadPreferences();
    setRepayDebtId(debt.id);
    setAmountText(String(fromMinorUnits(debt.remainingMinor)));
    setAccountId(pickAccountId(accounts, prefs.lastDebtAccountId ?? prefs.lastAccountId));
    setNote('');
    setError('');
  }

  function cancelRepayment() {
    setRepayDebtId(null);
    setAmountText('');
    setError('');
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    const amount = Number.parseFloat(amountText);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }
    const amountMinor = toMinorUnits(amount);
    if (amountMinor <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }
    const trimmedNote = note.trim();

    if (mode === 'expense' || mode === 'income') {
      if (!activeCategoryId || !accountId) {
        setError('Pick a category and an account.');
        return;
      }
      onAddTransaction({
        type: mode,
        amountMinor,
        categoryId: activeCategoryId,
        accountId,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      onClose();
      return;
    }

    if (mode === 'transfer') {
      if (!accountId || !toAccountId) {
        setError('Pick a source and a destination account.');
        return;
      }
      if (accountId === toAccountId) {
        setError('Pick two different accounts.');
        return;
      }
      onAddTransaction({
        type: 'transfer',
        amountMinor,
        accountId,
        toAccountId,
        categoryId: '',
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      onClose();
      return;
    }

    if (mode === 'lost') {
      if (!accountId) {
        setError('Pick an account.');
        return;
      }
      onAddTransaction({
        type: 'lost',
        amountMinor,
        accountId,
        categoryId: '',
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      onClose();
      return;
    }

    // Debt mode.
    if (!accountId) {
      setError('Pick an account.');
      return;
    }

    if (repayDebt) {
      if (amountMinor > repayDebt.remainingMinor) {
        setError(`Amount is more than the remaining ${formatMoney(repayDebt.remainingMinor)}.`);
        return;
      }
      onRepayDebt({
        debtId: repayDebt.id,
        amountMinor,
        accountId,
        ...(trimmedNote ? { note: trimmedNote } : {}),
      });
      onClose();
      return;
    }

    const name = counterparty.trim();
    if (!name) {
      setError('Enter a name.');
      return;
    }
    onAddDebt({
      direction: debtDirection,
      counterparty: name,
      amountMinor,
      accountId,
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });
    onClose();
  }

  const submitLabel =
    mode === 'expense'
      ? 'Save expense'
      : mode === 'income'
        ? 'Save income'
        : mode === 'transfer'
          ? 'Save transfer'
          : mode === 'lost'
            ? 'Save lost money'
            : repayDebt
              ? 'Record repayment'
              : 'Save debt';

  const notePlaceholder =
    mode === 'transfer'
      ? 'e.g. To savings'
      : mode === 'lost'
        ? 'e.g. Dropped wallet'
        : mode === 'debt'
          ? 'e.g. Lunch money'
          : 'e.g. Lunch';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-add-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
        tabIndex={-1}
      />

      <div className="relative z-10 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-950 p-5 pb-6 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="quick-add-title" className="text-lg font-bold text-slate-50">
            {MODE_TITLES[mode]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick add"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-5 gap-1 rounded-2xl bg-slate-900 p-1">
          {MODE_OPTIONS.map((option) => {
            const active = mode === option.mode;
            return (
              <button
                key={option.mode}
                type="button"
                onClick={() => switchMode(option.mode)}
                aria-pressed={active}
                className={`min-h-9 rounded-xl px-1 py-2 text-xs font-semibold transition ${
                  active ? 'bg-slate-700 text-slate-50' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="quick-add-amount"
              className="mb-1.5 block text-xs font-medium text-slate-400"
            >
              {mode === 'debt' && repayDebt ? 'Repayment amount' : 'Amount'}
            </label>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 focus-within:border-emerald-500">
              <span className="text-2xl font-bold text-slate-400">{CURRENCY_SYMBOL}</span>
              <input
                id="quick-add-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                autoFocus
                placeholder="0.00"
                value={amountText}
                onChange={(event) => {
                  setAmountText(event.target.value.replace(/[^0-9.]/g, ''));
                  setError('');
                }}
                className="w-full min-w-0 bg-transparent text-3xl font-bold text-slate-50 outline-none placeholder:text-slate-700"
              />
            </div>
          </div>

          {(mode === 'expense' || mode === 'income') && (
            <>
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-400">Category</p>
                <div className="flex flex-wrap gap-2">
                  {visibleCategories.map((category) => {
                    const active = category.id === activeCategoryId;
                    return (
                      <OptionPill
                        key={category.id}
                        active={active}
                        onClick={() => setCategoryId(category.id)}
                      >
                        {category.icon && <span aria-hidden="true">{category.icon}</span>}
                        {category.name}
                      </OptionPill>
                    );
                  })}
                </div>
              </div>

              <AccountPicker
                label="Account"
                accounts={accounts}
                value={accountId}
                onChange={setAccountId}
              />
            </>
          )}

          {mode === 'transfer' && (
            <>
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-400">From</p>
                <div className="flex flex-wrap gap-2">
                  {accounts.map((account) => (
                    <OptionPill
                      key={account.id}
                      tone="sky"
                      active={account.id === accountId}
                      onClick={() => {
                        setAccountId(account.id);
                        if (account.id === toAccountId) {
                          const other = accounts.find((item) => item.id !== account.id);
                          if (other) setToAccountId(other.id);
                        }
                        setError('');
                      }}
                    >
                      {account.name}
                    </OptionPill>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-400">To</p>
                <div className="flex flex-wrap gap-2">
                  {accounts.map((account) => (
                    <OptionPill
                      key={account.id}
                      tone="sky"
                      active={account.id === toAccountId}
                      onClick={() => {
                        setToAccountId(account.id);
                        if (account.id === accountId) {
                          const other = accounts.find((item) => item.id !== account.id);
                          if (other) setAccountId(other.id);
                        }
                        setError('');
                      }}
                    >
                      {account.name}
                    </OptionPill>
                  ))}
                </div>
              </div>

              <p className="text-xs text-slate-500">
                Moving your own money is not spending. It does not use up your budget.
                {' '}Use this for savings too: move money to your savings account.
              </p>
            </>
          )}

          {mode === 'lost' && (
            <>
              <AccountPicker
                label="Account it was lost from"
                accounts={accounts}
                value={accountId}
                onChange={setAccountId}
              />
              <p className="text-xs text-slate-500">
                Lost money is tracked on its own. It does not count as normal spending.
              </p>
            </>
          )}

          {mode === 'debt' && !repayDebt && (
            <>
              <div>
                <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-900 p-1">
                  {(['lent', 'borrowed'] as const).map((option) => {
                    const active = debtDirection === option;
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => {
                          setDebtDirection(option);
                          setError('');
                        }}
                        aria-pressed={active}
                        className={`rounded-xl py-2.5 text-sm font-semibold transition ${
                          active
                            ? 'bg-violet-500/20 text-violet-200'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {option === 'lent' ? 'Lend' : 'Borrow'}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {debtDirection === 'lent'
                    ? 'You gave money. They pay you back.'
                    : 'You took money. You pay it back.'}
                </p>
              </div>

              <div>
                <label
                  htmlFor="quick-add-counterparty"
                  className="mb-1.5 block text-xs font-medium text-slate-400"
                >
                  Name
                </label>
                <input
                  id="quick-add-counterparty"
                  type="text"
                  maxLength={40}
                  autoComplete="off"
                  placeholder="e.g. Mia"
                  value={counterparty}
                  onChange={(event) => {
                    setCounterparty(event.target.value);
                    setError('');
                  }}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-500"
                />
              </div>

              <AccountPicker
                label={debtDirection === 'lent' ? 'From account' : 'To account'}
                accounts={accounts}
                value={accountId}
                onChange={setAccountId}
              />

              {openDebts.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-400">Open debts</p>
                  <ul className="flex flex-col gap-2">
                    {openDebts.map((debt) => (
                      <li
                        key={debt.id}
                        className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-3 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-100">
                            {debt.counterparty}
                          </p>
                          <p className="text-xs text-slate-500">
                            {debt.direction === 'lent' ? 'Owes you' : 'You owe'} ·{' '}
                            {formatMoney(debt.remainingMinor)} left
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => startRepayment(debt)}
                          className="min-h-9 rounded-xl border border-violet-400/50 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25"
                        >
                          Repay
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          {mode === 'debt' && repayDebt && (
            <>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-100">
                      {repayDebt.counterparty}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {repayDebt.direction === 'lent' ? 'They owe you' : 'You owe them'} ·{' '}
                      {formatMoney(repayDebt.remainingMinor)} left
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={cancelRepayment}
                    className="flex shrink-0 items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-medium text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Back
                  </button>
                </div>
              </div>

              <AccountPicker
                label={repayDebt.direction === 'lent' ? 'Money goes to' : 'Pay from'}
                accounts={accounts}
                value={accountId}
                onChange={setAccountId}
              />
            </>
          )}

          <div>
            <label
              htmlFor="quick-add-note"
              className="mb-1.5 block text-xs font-medium text-slate-400"
            >
              Note (optional)
            </label>
            <input
              id="quick-add-note"
              type="text"
              maxLength={80}
              placeholder={notePlaceholder}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-500"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-rose-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="min-h-12 w-full rounded-2xl bg-emerald-500 py-3.5 text-base font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99]"
          >
            {submitLabel}
          </button>
        </form>
      </div>
    </div>
  );
}
