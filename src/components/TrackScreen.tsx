import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Account, Category, Debt, Transaction, TransactionType } from '../types/finance';
import { TransactionList } from './TransactionList';

type FilterType = 'all' | TransactionType;

const FILTERS: Array<{ id: FilterType; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'expense', label: 'Spent' },
  { id: 'income', label: 'Income' },
  { id: 'transfer', label: 'Transfers' },
  { id: 'debt', label: 'Debt' },
  { id: 'lost', label: 'Lost' },
];

interface TrackScreenProps {
  transactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  debts: Debt[];
  onDelete: (id: string) => void;
}

export function TrackScreen({
  transactions,
  accounts,
  categories,
  debts,
  onDelete,
}: TrackScreenProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const accountNames = new Map(accounts.map((account) => [account.id, account.name]));
    const debtNames = new Map(debts.map((debt) => [debt.id, debt.counterparty]));
    const text = query.trim().toLowerCase();

    return transactions.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false;
      if (!text) return true;
      const fields = [
        tx.note ?? '',
        categoryNames.get(tx.categoryId) ?? '',
        accountNames.get(tx.accountId) ?? '',
        tx.toAccountId ? (accountNames.get(tx.toAccountId) ?? '') : '',
        tx.debtId ? (debtNames.get(tx.debtId) ?? '') : '',
      ];
      return fields.some((field) => field.toLowerCase().includes(text));
    });
  }, [transactions, accounts, categories, debts, filter, query]);

  return (
    <section aria-label="Transactions" className="flex flex-col gap-3">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-3 sm:p-4">
        <div className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950/60 px-3 py-2 focus-within:border-emerald-500">
          <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search transactions"
            placeholder="Search note, category, account, name"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full min-w-0 bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-600"
          />
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {FILTERS.map((option) => {
            const active = filter === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilter(option.id)}
                aria-pressed={active}
                className={`inline-flex min-h-9 items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Showing {filtered.length} of {transactions.length} transactions.
        </p>
      </div>

      <TransactionList
        transactions={filtered}
        accounts={accounts}
        categories={categories}
        debts={debts}
        onDelete={onDelete}
      />
    </section>
  );
}
