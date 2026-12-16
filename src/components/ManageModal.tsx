import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { Account, Category, CategoryType, Transaction } from '../types/finance';
import { CURRENCY_SYMBOL } from '../config/currency';
import { fromMinorUnits, toMinorUnits } from '../lib/money';

interface ManageModalProps {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  onUpdateAccount: (account: Account) => void;
  onAddAccount: (name: string, initialBalanceMinor: number) => void;
  onDeleteAccount: (id: string) => void;
  onAddCategory: (name: string, type: CategoryType) => void;
  onDeleteCategory: (id: string) => void;
  onClose: () => void;
}

type Tab = 'accounts' | 'categories';

function parseAmount(text: string): number | null {
  const value = Number.parseFloat(text);
  if (!Number.isFinite(value)) return null;
  return toMinorUnits(value);
}

function AccountRow({
  account,
  inUseCount,
  isLastAccount,
  onSave,
  onDelete,
}: {
  account: Account;
  inUseCount: number;
  isLastAccount: boolean;
  onSave: (account: Account) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState(account.name);
  const [balanceText, setBalanceText] = useState(
    String(fromMinorUnits(account.initialBalanceMinor)),
  );
  const [message, setMessage] = useState('');

  function handleSave() {
    const trimmed = name.trim();
    if (!trimmed) {
      setMessage('Enter an account name.');
      return;
    }
    const minor = parseAmount(balanceText);
    if (minor === null) {
      setMessage('Enter a valid starting balance.');
      return;
    }
    onSave({ ...account, name: trimmed, initialBalanceMinor: minor });
    setMessage('Saved.');
  }

  function handleDelete() {
    if (isLastAccount) {
      setMessage('Keep at least one account.');
      return;
    }
    if (inUseCount > 0) {
      setMessage(
        `In use by ${inUseCount} transaction${inUseCount === 1 ? '' : 's'}. Delete or edit those first.`,
      );
      return;
    }
    onDelete(account.id);
  }

  return (
    <li className="flex flex-col gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
      <div className="flex items-center gap-2">
        <input
          type="text"
          aria-label="Account name"
          maxLength={40}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setMessage('');
          }}
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-500"
        />
        <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2 focus-within:border-emerald-500">
          <span className="text-sm text-slate-400">{CURRENCY_SYMBOL}</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            aria-label="Starting balance"
            value={balanceText}
            onChange={(event) => {
              setBalanceText(event.target.value);
              setMessage('');
            }}
            className="w-28 min-w-0 bg-transparent py-2 text-right text-sm font-semibold text-slate-50 outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleSave}
          className="rounded-xl bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
        >
          Save
        </button>
        <button
          type="button"
          onClick={handleDelete}
          aria-label={`Delete ${account.name}`}
          className="rounded-xl p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {message && <p className="text-xs font-medium text-amber-300">{message}</p>}
    </li>
  );
}

export function ManageModal({
  accounts,
  categories,
  transactions,
  onUpdateAccount,
  onAddAccount,
  onDeleteAccount,
  onAddCategory,
  onDeleteCategory,
  onClose,
}: ManageModalProps) {
  const [tab, setTab] = useState<Tab>('accounts');
  const [categoryType, setCategoryType] = useState<CategoryType>('expense');

  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountBalance, setNewAccountBalance] = useState('');
  const [accountError, setAccountError] = useState('');

  const [newCategoryName, setNewCategoryName] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [categoryMessage, setCategoryMessage] = useState<Record<string, string>>({});

  const accountUseCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tx of transactions) {
      counts[tx.accountId] = (counts[tx.accountId] ?? 0) + 1;
      if (tx.toAccountId) {
        counts[tx.toAccountId] = (counts[tx.toAccountId] ?? 0) + 1;
      }
    }
    return counts;
  }, [transactions]);

  const categoryUseCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tx of transactions) {
      counts[tx.categoryId] = (counts[tx.categoryId] ?? 0) + 1;
    }
    return counts;
  }, [transactions]);

  const visibleCategories = useMemo(
    () => categories.filter((category) => category.type === categoryType),
    [categories, categoryType],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  function submitNewAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newAccountName.trim();
    if (!trimmed) {
      setAccountError('Enter an account name.');
      return;
    }
    const balanceMinor = newAccountBalance.trim() === '' ? 0 : parseAmount(newAccountBalance);
    if (balanceMinor === null) {
      setAccountError('Enter a valid starting balance.');
      return;
    }
    onAddAccount(trimmed, balanceMinor);
    setNewAccountName('');
    setNewAccountBalance('');
    setAccountError('');
  }

  function submitNewCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryError('Enter a category name.');
      return;
    }
    const duplicate = categories.some(
      (category) =>
        category.type === categoryType && category.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      setCategoryError('That category already exists.');
      return;
    }
    onAddCategory(trimmed, categoryType);
    setNewCategoryName('');
    setCategoryError('');
  }

  function handleDeleteCategory(category: Category) {
    const count = categoryUseCounts[category.id] ?? 0;
    if (count > 0) {
      setCategoryMessage((previous) => ({
        ...previous,
        [category.id]: `In use by ${count} transaction${count === 1 ? '' : 's'}. Delete or edit those first.`,
      }));
      return;
    }
    onDeleteCategory(category.id);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default"
        tabIndex={-1}
      />

      <div className="relative z-10 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-950 p-5 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="manage-title" className="text-lg font-bold text-slate-50">
            Manage
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Manage"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-slate-900 p-1">
          {(['accounts', 'categories'] as const).map((option) => {
            const active = tab === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setTab(option)}
                aria-pressed={active}
                className={`rounded-xl py-2.5 text-sm font-semibold capitalize transition ${
                  active ? 'bg-slate-700 text-slate-50' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>

        {tab === 'accounts' ? (
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-2">
              {accounts.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  inUseCount={accountUseCounts[account.id] ?? 0}
                  isLastAccount={accounts.length <= 1}
                  onSave={onUpdateAccount}
                  onDelete={onDeleteAccount}
                />
              ))}
            </ul>

            <form onSubmit={submitNewAccount} className="flex flex-col gap-2">
              <p className="text-xs font-medium text-slate-400">Add account</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="New account name"
                  maxLength={40}
                  placeholder="Name, e.g. Savings"
                  value={newAccountName}
                  onChange={(event) => {
                    setNewAccountName(event.target.value);
                    setAccountError('');
                  }}
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-500"
                />
                <div className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2 focus-within:border-emerald-500">
                  <span className="text-sm text-slate-400">{CURRENCY_SYMBOL}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    aria-label="New account starting balance"
                    placeholder="0.00"
                    value={newAccountBalance}
                    onChange={(event) => {
                      setNewAccountBalance(event.target.value);
                      setAccountError('');
                    }}
                    className="w-24 min-w-0 bg-transparent py-2 text-right text-sm font-semibold text-slate-50 outline-none placeholder:text-slate-700"
                  />
                </div>
                <button
                  type="submit"
                  aria-label="Add account"
                  className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </button>
              </div>
              {accountError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {accountError}
                </p>
              )}
            </form>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-900 p-1">
              {(['expense', 'income'] as const).map((option) => {
                const active = categoryType === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setCategoryType(option);
                      setCategoryError('');
                    }}
                    aria-pressed={active}
                    className={`rounded-xl py-2 text-sm font-semibold capitalize transition ${
                      active
                        ? option === 'expense'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            <ul className="flex flex-col gap-2">
              {visibleCategories.map((category) => (
                <li
                  key={category.id}
                  className="flex flex-col gap-1 rounded-2xl border border-slate-800 bg-slate-900/70 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg" aria-hidden="true">
                      {category.icon ?? '🏷️'}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-100">
                      {category.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(category)}
                      aria-label={`Delete ${category.name}`}
                      className="rounded-xl p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  {categoryMessage[category.id] && (
                    <p className="text-xs font-medium text-amber-300">
                      {categoryMessage[category.id]}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <form onSubmit={submitNewCategory} className="flex flex-col gap-2">
              <p className="text-xs font-medium text-slate-400">
                Add {categoryType} category
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="New category name"
                  maxLength={40}
                  placeholder={categoryType === 'expense' ? 'e.g. Coffee' : 'e.g. Bonus'}
                  value={newCategoryName}
                  onChange={(event) => {
                    setNewCategoryName(event.target.value);
                    setCategoryError('');
                  }}
                  className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-600 focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </button>
              </div>
              {categoryError && (
                <p role="alert" className="text-xs font-medium text-rose-400">
                  {categoryError}
                </p>
              )}
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
